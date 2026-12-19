import express from 'express';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const execFileAsync = promisify(execFile);
const app = express();
const PORT = Number(process.env.PORT) || 3000;

let hasFfmpeg = false;
async function checkFfmpeg() {
  try {
    await execFileAsync('ffmpeg', ['-version']);
    hasFfmpeg = true;
  } catch {
    hasFfmpeg = false;
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    ffmpeg: hasFfmpeg,
    aiAvailable: Boolean(getGeminiClient()),
  });
});

app.post('/api/ai/plan-video', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets. Template creation and timeline editing remain fully functional offline.',
    });
    return;
  }

  const { prompt, mediaCount = 0, mediaSummary = [], templateCatalog = [] } = req.body ?? {};
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'Please describe your video idea.' });
    return;
  }

  try {
    const catalogContext = Array.isArray(templateCatalog)
      ? templateCatalog.slice(0, 60).map((t: { id: string; name: string; category: string }) => `${t.id} (${t.name} - ${t.category})`).join('; ')
      : '';

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction:
        'You are the VIDEO MASTER AI Director. Given a user video brief and available templates, output a structured, production-ready video project plan in valid JSON. Pick an exact templateId from the provided template catalog when available.',
      input: `User Request: "${prompt.trim()}"\nImported Media Count: ${Number(mediaCount)}\nImported Media Names: ${JSON.stringify(mediaSummary)}\nAvailable Templates: ${catalogContext}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            templateId: { type: 'string', description: 'Matching template id from catalog' },
            category: { type: 'string' },
            title: { type: 'string' },
            subtitle: { type: 'string' },
            outroText: { type: 'string' },
            aspectRatio: { type: 'string', description: 'One of 16:9, 9:16, 1:1, 4:5, 4:3' },
            durationSeconds: { type: 'number' },
            transitionStyle: { type: 'string', description: 'crossfade, slide_left, zoom_in, wipe_right, glitch, film_burn, ken_burns' },
            musicMood: { type: 'string', description: 'cinematic_ambient, upbeat_pop, corporate_minimal, romantic_piano, energetic_beat, documentary_pulse' },
            colorPreset: { type: 'string', description: 'natural, teal_orange, warm_vintage, monochrome, vibrant_social, moody_dark' },
            hashtags: { type: 'array', items: { type: 'string' } },
            caption: { type: 'string' },
            description: { type: 'string' },
            script: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sceneNumber: { type: 'integer' },
                  durationSec: { type: 'number' },
                  headline: { type: 'string' },
                  visualNote: { type: 'string' },
                  motion: { type: 'string' },
                },
                required: ['sceneNumber', 'durationSec', 'headline', 'visualNote', 'motion'],
              },
            },
          },
          required: [
            'templateId',
            'category',
            'title',
            'subtitle',
            'outroText',
            'aspectRatio',
            'durationSeconds',
            'transitionStyle',
            'musicMood',
            'colorPreset',
            'hashtags',
            'caption',
            'description',
            'script',
            'scenes',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
      return;
    }
    res.json(JSON.parse(raw));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI video plan.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/generate-copy', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
    return;
  }

  const { topic, language = 'English', platform = 'YouTube', tone = 'Professional' } = req.body ?? {};
  if (!topic || typeof topic !== 'string' || !topic.trim()) {
    res.status(400).json({ error: 'Topic is required.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: `You are an expert video copywriter and social media strategist. Generate content in ${language === 'Bengali' ? 'Bengali (বাংলা script)' : language} tailored for ${platform} with a ${tone} tone.`,
      input: `Create video titles, a narration script, social caption, video description, and hashtags for: ${topic.trim()}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            titles: { type: 'array', items: { type: 'string' } },
            script: { type: 'string' },
            caption: { type: 'string' },
            description: { type: 'string' },
            hashtags: { type: 'array', items: { type: 'string' } },
            subtitles: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  startSec: { type: 'number' },
                  endSec: { type: 'number' },
                  text: { type: 'string' },
                },
                required: ['startSec', 'endSec', 'text'],
              },
            },
          },
          required: ['titles', 'script', 'caption', 'description', 'hashtags', 'subtitles'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Empty response from AI.' });
      return;
    }
    res.json(JSON.parse(raw));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI copy.';
    res.status(500).json({ error: message });
  }
});

// Speech-to-Text Auto-Subtitles (gemini-3.5-transcribe on v1beta)
app.post('/api/ai/transcribe', async (req, res) => {
  const audioAi = getAudioGeminiClient();
  const ai = getGeminiClient();
  if (!audioAi || !ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
    return;
  }

  const { audioBase64, mimeType = 'audio/webm', durationSec = 15, language = 'auto' } = req.body ?? {};
  if (!audioBase64 || typeof audioBase64 !== 'string') {
    res.status(400).json({ error: 'Audio payload is required for transcription.' });
    return;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text:
            language === 'Bengali'
              ? 'Transcribe this audio accurately in Bengali (বাংলা script).'
              : 'Transcribe this audio accurately.',
        },
      ],
      store: false,
    });

    const transcript = interaction.output_text?.trim() || '';
    if (!transcript) {
      res.json({ transcript: '', subtitles: [] });
      return;
    }

    // Segment transcript into timed subtitle cues
    const segInteraction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction:
        'Split the given transcript into short, readable video subtitle segments distributed evenly across the total audio duration.',
      input: `Duration: ${Number(durationSec)} seconds.\nTranscript: "${transcript}"`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            subtitles: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  startSec: { type: 'number' },
                  endSec: { type: 'number' },
                  text: { type: 'string' },
                },
                required: ['startSec', 'endSec', 'text'],
              },
            },
          },
          required: ['subtitles'],
        },
      },
    });

    const parsed = JSON.parse(segInteraction.output_text?.trim() || '{"subtitles":[]}');
    res.json({
      transcript,
      subtitles: Array.isArray(parsed.subtitles) ? parsed.subtitles : [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to transcribe audio.';
    res.status(500).json({ error: message });
  }
});

// AI Voice-Over Text-to-Speech (gemini-3.8-flash-lite-tts on v1beta)
app.post('/api/ai/tts', async (req, res) => {
  const audioAi = getAudioGeminiClient();
  if (!audioAi) {
    res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets.',
    });
    return;
  }

  const {
    text,
    voice = 'Kore',
    style = 'Clear, warm, professional video narrator',
    language = 'en-US',
  } = req.body ?? {};

  if (!text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Narration text is required.' });
    return;
  }

  const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  const safeVoice = allowedVoices.includes(voice) ? voice : 'Kore';

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: text.trim(),
          annotations: [
            {
              type: 'speech_metadata',
              style: String(style),
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: language === 'bn-BD' ? 'bn-BD' : 'en-US',
            voice: safeVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'TTS model returned no audio output.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI voice-over.';
    res.status(500).json({ error: message });
  }
});

// Real FFmpeg Transcoding Endpoint (converts WebM canvas capture to true MP4 H.264 / H.265 / MOV)
app.post(
  '/api/export/transcode',
  express.raw({ type: ['video/webm', 'application/octet-stream'], limit: '250mb' }),
  async (req, res) => {
    if (!hasFfmpeg) {
      res.status(503).json({ error: 'FFmpeg binary is not available on this host.' });
      return;
    }

    const bodyBuffer = req.body;
    if (!Buffer.isBuffer(bodyBuffer) || bodyBuffer.length === 0) {
      res.status(400).json({ error: 'Empty video payload received for transcoding.' });
      return;
    }

    const formatParam = String(req.query.format || 'mp4').toLowerCase();
    const codecParam = String(req.query.codec || 'h264').toLowerCase();
    const fpsParam = Math.min(60, Math.max(15, Number(req.query.fps) || 30));
    const widthParam = Math.min(3840, Math.max(320, Number(req.query.width) || 1280));
    const heightParam = Math.min(2160, Math.max(240, Number(req.query.height) || 720));
    const audioBitrateParam = ['128k', '192k', '320k'].includes(String(req.query.audioBitrate))
      ? String(req.query.audioBitrate)
      : '192k';
    const crfParam = ['18', '21', '24', '28'].includes(String(req.query.crf))
      ? String(req.query.crf)
      : '21';

    const allowedFormat =
      formatParam === 'mov' ? 'mov' : formatParam === 'gif' ? 'gif' : 'mp4';
    const vCodec = codecParam === 'h265' ? 'libx265' : 'libx264';

    // Ensure even dimensions required by yuv420p
    const evenW = widthParam % 2 === 0 ? widthParam : widthParam + 1;
    const evenH = heightParam % 2 === 0 ? heightParam : heightParam + 1;

    const jobId = crypto.randomUUID();
    const tmpDir = os.tmpdir();
    const inputPath = path.join(tmpDir, `vm_in_${jobId}.webm`);
    const outputPath = path.join(tmpDir, `vm_out_${jobId}.${allowedFormat}`);

    const cleanup = () => {
      fs.promises.unlink(inputPath).catch(() => {});
      fs.promises.unlink(outputPath).catch(() => {});
    };

    try {
      await fs.promises.writeFile(inputPath, bodyBuffer);

      const args =
        allowedFormat === 'gif'
          ? [
              '-y',
              '-i',
              inputPath,
              '-vf',
              `fps=${Math.min(20, fpsParam)},scale=${Math.min(720, evenW)}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
              '-loop',
              '0',
              outputPath,
            ]
          : [
              '-y',
              '-i',
              inputPath,
              '-vf',
              `scale=${evenW}:${evenH}:force_original_aspect_ratio=decrease,pad=${evenW}:${evenH}:(ow-iw)/2:(oh-ih)/2`,
              '-r',
              String(fpsParam),
              '-c:v',
              vCodec,
              '-preset',
              'veryfast',
              '-crf',
              crfParam,
              '-pix_fmt',
              'yuv420p',
              '-c:a',
              'aac',
              '-b:a',
              audioBitrateParam,
              '-movflags',
              '+faststart',
              outputPath,
            ];

      await new Promise<void>((resolve, reject) => {
        const proc = spawn('ffmpeg', args);
        let stderr = '';
        proc.stderr.on('data', (chunk) => {
          stderr += String(chunk);
        });
        proc.on('error', reject);
        proc.on('close', (code) => {
          if (code === 0) {
            resolve();
          } else {
            reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-400)}`));
          }
        });
      });

      const stat = await fs.promises.stat(outputPath);
      const mimeType =
        allowedFormat === 'gif'
          ? 'image/gif'
          : allowedFormat === 'mov'
            ? 'video/quicktime'
            : 'video/mp4';
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="VIDEO_MASTER_export.${allowedFormat}"`);

      const readStream = fs.createReadStream(outputPath);
      readStream.on('close', cleanup);
      readStream.on('error', cleanup);
      readStream.pipe(res);
    } catch (err: unknown) {
      cleanup();
      const message = err instanceof Error ? err.message : 'Transcode failed.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  }
);

// Faster-Than-Real-Time Turbo Render Endpoint (MJPEG image2pipe + Offline WAV -> MP4/MOV)
app.post(
  '/api/export/turbo-render',
  express.raw({ type: 'application/octet-stream', limit: '350mb' }),
  async (req, res) => {
    if (!hasFfmpeg) {
      res.status(503).json({ error: 'FFmpeg binary is not available on this host.' });
      return;
    }

    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length < 8) {
      res.status(400).json({ error: 'Invalid turbo-render binary payload.' });
      return;
    }

    const jobId = crypto.randomUUID();
    const tmpDir = os.tmpdir();
    const audioPath = path.join(tmpDir, `vm_turbo_aud_${jobId}.wav`);
    const outputPath = path.join(tmpDir, `vm_turbo_out_${jobId}.mp4`);

    const cleanup = () => {
      fs.promises.unlink(audioPath).catch(() => {});
      fs.promises.unlink(outputPath).catch(() => {});
    };

    try {
      const headerLen = body.readUInt32LE(0);
      if (headerLen <= 0 || headerLen > 8192 || 4 + headerLen > body.length) {
        res.status(400).json({ error: 'Corrupt turbo-render header.' });
        return;
      }

      const meta = JSON.parse(body.subarray(4, 4 + headerLen).toString('utf-8')) as {
        fps?: number;
        width?: number;
        height?: number;
        format?: string;
        codec?: string;
        crf?: string;
        audioBitrate?: string;
        audioBytesLen?: number;
      };

      const fpsParam = Math.min(60, Math.max(15, Number(meta.fps) || 30));
      const widthParam = Math.min(3840, Math.max(320, Number(meta.width) || 1280));
      const heightParam = Math.min(2160, Math.max(240, Number(meta.height) || 720));
      const evenW = widthParam % 2 === 0 ? widthParam : widthParam + 1;
      const evenH = heightParam % 2 === 0 ? heightParam : heightParam + 1;
      const allowedFormat =
        meta.format === 'mov' ? 'mov' : meta.format === 'gif' ? 'gif' : 'mp4';
      const vCodec = meta.codec === 'h265' ? 'libx265' : 'libx264';
      const crfParam = ['18', '21', '24', '28'].includes(String(meta.crf)) ? String(meta.crf) : '21';
      const audioBitrateParam = ['128k', '192k', '320k'].includes(String(meta.audioBitrate))
        ? String(meta.audioBitrate)
        : '192k';

      const audioLen = Math.max(0, Number(meta.audioBytesLen) || 0);
      const audioStart = 4 + headerLen;
      const framesStart = audioStart + audioLen;
      if (framesStart >= body.length) {
        res.status(400).json({ error: 'No video frames found in turbo-render payload.' });
        return;
      }

      const hasAudio = audioLen > 44 && allowedFormat !== 'gif';
      if (hasAudio) {
        await fs.promises.writeFile(audioPath, body.subarray(audioStart, framesStart));
      }

      const finalOutPath =
        allowedFormat === 'mov'
          ? outputPath.replace(/\.mp4$/, '.mov')
          : allowedFormat === 'gif'
            ? outputPath.replace(/\.mp4$/, '.gif')
            : outputPath;

      const args =
        allowedFormat === 'gif'
          ? [
              '-y',
              '-f',
              'image2pipe',
              '-vcodec',
              'mjpeg',
              '-framerate',
              String(fpsParam),
              '-i',
              'pipe:0',
              '-vf',
              `fps=${Math.min(20, fpsParam)},scale=${Math.min(720, evenW)}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
              '-loop',
              '0',
              finalOutPath,
            ]
          : [
              '-y',
              '-f',
              'image2pipe',
              '-vcodec',
              'mjpeg',
              '-framerate',
              String(fpsParam),
              '-i',
              'pipe:0',
              ...(hasAudio ? ['-i', audioPath] : []),
              '-vf',
              `scale=${evenW}:${evenH}:force_original_aspect_ratio=decrease,pad=${evenW}:${evenH}:(ow-iw)/2:(oh-ih)/2`,
              '-c:v',
              vCodec,
              '-preset',
              'veryfast',
              '-crf',
              crfParam,
              '-pix_fmt',
              'yuv420p',
              ...(hasAudio ? ['-c:a', 'aac', '-b:a', audioBitrateParam, '-shortest'] : ['-an']),
              '-movflags',
              '+faststart',
              finalOutPath,
            ];

      await new Promise<void>((resolve, reject) => {
        const proc = spawn('ffmpeg', args);
        let stderr = '';
        proc.stderr.on('data', (chunk) => {
          stderr += String(chunk);
        });
        proc.on('error', reject);
        proc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg turbo exited with code ${code}: ${stderr.slice(-400)}`));
        });

        proc.stdin.on('error', () => {
          // handled by close event
        });
        proc.stdin.end(body.subarray(framesStart));
      });

      const stat = await fs.promises.stat(finalOutPath);
      const mimeType =
        allowedFormat === 'gif'
          ? 'image/gif'
          : allowedFormat === 'mov'
            ? 'video/quicktime'
            : 'video/mp4';
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="VIDEO_MASTER_export.${allowedFormat}"`);

      const stream = fs.createReadStream(finalOutPath);
      stream.on('close', () => {
        cleanup();
        fs.promises.unlink(finalOutPath).catch(() => {});
      });
      stream.on('error', () => {
        cleanup();
        fs.promises.unlink(finalOutPath).catch(() => {});
      });
      stream.pipe(res);
    } catch (err: unknown) {
      cleanup();
      const message = err instanceof Error ? err.message : 'Turbo render failed.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  }
);

// Lightweight 480p H.264 proxy transcoding endpoint for large user video clips
app.post(
  '/api/media/proxy',
  express.raw({ type: ['video/*', 'application/octet-stream'], limit: '120mb' }),
  async (req, res) => {
    if (!hasFfmpeg) {
      res.status(503).json({ error: 'FFmpeg is not available on the server.' });
      return;
    }
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Empty video payload.' });
      return;
    }
    const rawExtHeader = String(req.headers['x-file-ext'] || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
    const safeExt = ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'].includes(rawExtHeader) ? rawExtHeader : 'mp4';
    const id = crypto.randomUUID();
    const tmpDir = os.tmpdir();
    const inPath = path.join(tmpDir, `vm_proxy_in_${id}.${safeExt}`);
    const outPath = path.join(tmpDir, `vm_proxy_out_${id}.mp4`);

    const cleanup = () => {
      fs.promises.unlink(inPath).catch(() => {});
      fs.promises.unlink(outPath).catch(() => {});
    };

    try {
      await fs.promises.writeFile(inPath, body);
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        inPath,
        '-vf',
        'scale=-2:480',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '28',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
        outPath,
      ]);

      const stat = await fs.promises.stat(outPath);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', 'inline; filename="proxy_480p.mp4"');
      const stream = fs.createReadStream(outPath);
      stream.on('close', cleanup);
      stream.on('error', cleanup);
      stream.pipe(res);
    } catch (err: unknown) {
      cleanup();
      const message = err instanceof Error ? err.message : 'Proxy generation failed.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  }
);

async function startServer() {
  await checkFfmpeg();
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.K_SERVICE) ||
      Boolean(process.env.APP_URL?.includes('.run.app'));
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
      },
      appType: 'custom',
    });
    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.status(200).set({ 'Content-Type': 'application/javascript; charset=utf-8' }).end(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const search = url.includes('?') ? url.slice(url.indexOf('?')).replace(/#.*$/, '') : '';
  const hash = url.includes('#') ? url.slice(url.indexOf('#')) : '';
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + hash;
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(vite.middlewares);
    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let html = await fs.promises.readFile(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VIDEO MASTER studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
