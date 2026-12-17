import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATE_LIBRARY } from '../src/data/templates';
import {
  buildAutoTimelineFromTemplate,
  createDefaultAutoConfig,
  getAspectDimensions,
  splitClipAtTime,
} from '../src/engine/compositor';
import { snapVisualClipsToBeats } from '../src/engine/beatSync';
import { estimateFileSizeMB } from '../src/engine/exporter';
import { formatSRTTime, formatVTTTime, generateSRT, generateVTT } from '../src/engine/subtitles';
import { computeDuckingIntervals, parseCubeLUT } from '../src/engine/lut';
import { MediaItem, TimelineClip } from '../src/types/studio';

function makeMockPhotos(count: number): MediaItem[] {
  return Array.from({ length: count }).map((_, idx) => ({
    id: `media_test_${idx}`,
    name: `Photo_${idx + 1}.jpg`,
    type: 'image',
    mimeType: 'image/jpeg',
    url: `https://example.com/photo_${idx}.jpg`,
    sizeBytes: 120000,
    createdAt: Date.now(),
    isFavorite: false,
  }));
}

test('getAspectDimensions always returns even width and height for yuv420p encoding', () => {
  const ratios = ['16:9', '9:16', '1:1', '4:5', '4:3', 'custom'] as const;
  for (const r of ratios) {
    const dims = getAspectDimensions(r, 1080, 1081, 721);
    assert.equal(dims.width % 2, 0, `width for ${r} must be even`);
    assert.equal(dims.height % 2, 0, `height for ${r} must be even`);
    assert.ok(dims.width >= 320);
    assert.ok(dims.height >= 240);
  }
});

test('TEMPLATE_LIBRARY meets category minimums (120+ built-in templates)', () => {
  const counts = TEMPLATE_LIBRARY.reduce<Record<string, number>>((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + 1;
    return acc;
  }, {});

  assert.ok(TEMPLATE_LIBRARY.length >= 120);
  assert.ok((counts.slideshow || 0) >= 20);
  assert.ok((counts.cinematic || 0) >= 15);
  assert.ok((counts.social || 0) >= 30);
  assert.ok((counts.business || 0) >= 18);
  assert.ok((counts.montage || 0) >= 15);
  assert.ok((counts.fx || 0) >= 15);
});

test('buildAutoTimelineFromTemplate constructs sequential visual clips, titles, and music', () => {
  const tpl = TEMPLATE_LIBRARY[0];
  const cfg = createDefaultAutoConfig(tpl);
  const media = makeMockPhotos(5);
  const project = buildAutoTimelineFromTemplate(tpl, cfg, media, 'proj_test', 'Unit Test Video');

  const visualClips = project.clips.filter((c) => c.trackId === 'track_video_main');
  const musicClips = project.clips.filter((c) => c.trackId === 'track_audio_music');
  const textClips = project.clips.filter((c) => c.trackId === 'track_text');

  assert.equal(visualClips.length, 5);
  assert.equal(musicClips.length, 1);
  assert.ok(textClips.length >= 1);
  assert.ok(project.durationSec >= 6);
});

test('splitClipAtTime splits a clip cleanly and preserves speed-adjusted trimStartSec', () => {
  const tpl = TEMPLATE_LIBRARY[0];
  const cfg = createDefaultAutoConfig(tpl);
  const project = buildAutoTimelineFromTemplate(tpl, cfg, makeMockPhotos(2));
  const target = project.clips.find((c) => c.trackId === 'track_video_main');
  assert.ok(target);

  target.speed = 2;
  const splitAt = target.startSec + target.durationSec / 2;
  const res = splitClipAtTime(project.clips, target.id, splitAt);

  assert.ok(res.newClipId);
  const first = res.clips.find((c) => c.id === target.id);
  const second = res.clips.find((c) => c.id === res.newClipId);
  assert.ok(first && second);
  assert.equal(Number((first.durationSec + second.durationSec).toFixed(1)), Number(target.durationSec.toFixed(1)));
  assert.ok(second.trimStartSec > first.trimStartSec);

  // Edge split near clip start (< 0.25s) should be ignored
  const edgeRes = splitClipAtTime(project.clips, target.id, target.startSec + 0.1);
  assert.equal(edgeRes.newClipId, null);
});

test('snapVisualClipsToBeats aligns visual clip cuts monotonically to beat grid', () => {
  const tpl = TEMPLATE_LIBRARY[0];
  const cfg = createDefaultAutoConfig(tpl);
  const project = buildAutoTimelineFromTemplate(tpl, cfg, makeMockPhotos(4));

  const beats = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0];
  const synced = snapVisualClipsToBeats(project, beats, 2);

  const visuals = synced.clips
    .filter((c) => c.trackId === 'track_video_main')
    .sort((a, b) => a.startSec - b.startSec);

  assert.equal(visuals.length, 4);
  for (let i = 1; i < visuals.length; i++) {
    assert.ok(
      visuals[i].startSec >= visuals[i - 1].startSec + visuals[i - 1].durationSec - 0.02,
      'snapped clips must not overlap'
    );
  }
});

test('estimateFileSizeMB returns positive deterministic file size', () => {
  const mb = estimateFileSizeMB(30, 8, 192);
  assert.ok(mb > 29 && mb < 32);
});

test('generateSRT and generateVTT format timed text cues cleanly', () => {
  const tpl = TEMPLATE_LIBRARY[0];
  const cfg = createDefaultAutoConfig(tpl);
  const project = buildAutoTimelineFromTemplate(tpl, cfg, makeMockPhotos(2));
  const srt = generateSRT(project.clips);
  const vtt = generateVTT(project.clips);

  assert.equal(formatSRTTime(0), '00:00:00,000');
  assert.equal(formatVTTTime(65.5), '00:01:05.500');
  assert.ok(srt.includes(' --> '));
  assert.ok(srt.includes(cfg.title));
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.ok(vtt.includes(' --> '));
});

test('parseCubeLUT parses 2x2x2 .cube 3D LUT table accurately', () => {
  const sampleCube = [
    'TITLE "Teal Gold Test"',
    'LUT_3D_SIZE 2',
    '0.0 0.0 0.0',
    '1.0 0.0 0.0',
    '0.0 1.0 0.0',
    '1.0 1.0 0.0',
    '0.0 0.0 1.0',
    '1.0 0.0 1.0',
    '0.0 1.0 1.0',
    '1.0 1.0 1.0',
  ].join('\n');

  const parsed = parseCubeLUT(sampleCube);
  assert.equal(parsed.title, 'Teal Gold Test');
  assert.equal(parsed.size, 2);
  assert.equal(parsed.data.length, 24);
  assert.equal(parsed.data[23], 1);
});

test('computeDuckingIntervals merges overlapping voiceover windows', () => {
  const tpl = TEMPLATE_LIBRARY[0];
  const cfg = createDefaultAutoConfig(tpl);
  const project = buildAutoTimelineFromTemplate(tpl, cfg, makeMockPhotos(2));
  const baseClip = project.clips.find((c) => c.type === 'audio')!;
  const vo1: TimelineClip = { ...baseClip, id: 'vo1', trackId: 'track_audio_sfx', startSec: 2, durationSec: 3 };
  const vo2: TimelineClip = { ...baseClip, id: 'vo2', trackId: 'track_audio_sfx', startSec: 4.8, durationSec: 2 };

  const windows = computeDuckingIntervals([vo1, vo2]);
  assert.equal(windows.length, 1);
  assert.ok(windows[0].startSec <= 2);
  assert.ok(windows[0].endSec >= 6.8);
});
