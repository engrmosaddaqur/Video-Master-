import express from 'express';
import dotenv from 'dotenv';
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

app.use(express.json({ limit: '4mb' }));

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

    const allowedFormat = formatParam === 'mov' ? 'mov' : 'mp4';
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

      const args = [
        '-y',
        '-i', inputPath,
        '-vf', `scale=${evenW}:${evenH}:force_original_aspect_ratio=decrease,pad=${evenW}:${evenH}:(ow-iw)/2:(oh-ih)/2`,
        '-r', String(fpsParam),
        '-c:v', vCodec,
        '-preset', 'veryfast',
        '-crf', crfParam,
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', audioBitrateParam,
        '-movflags', '+faststart',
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
      res.setHeader('Content-Type', allowedFormat === 'mov' ? 'video/quicktime' : 'video/mp4');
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

async function startServer() {
  await checkFfmpeg();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VIDEO MASTER studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
