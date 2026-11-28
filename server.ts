import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, 'dist');
const app = express();
app.use(express.json({ limit: '16kb' }));

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

type SpeakerKey = 'goat' | 'ronaldo' | 'messi' | 'speed' | 'cop' | 'girl';

const SPEAKER_PROFILES: Record<SpeakerKey, { voiceName: string; style: string }> = {
  girl: {
    voiceName: 'Kore',
    style: 'Warm, natural, playfully sarcastic young adult woman talking casually at a sunny beach',
  },
  cop: {
    voiceName: 'Fenrir',
    style: 'Gruff, out-of-breath comedic police inspector shouting dramatically mid-chase',
  },
  ronaldo: {
    voiceName: 'Charon',
    style: 'Deep, confident, charismatic football superstar full of dramatic flair',
  },
  messi: {
    voiceName: 'Zephyr',
    style: 'Calm, smooth, understated football legend speaking casually',
  },
  speed: {
    voiceName: 'Puck',
    style: 'Hyperactive, loud, super energetic comedy streamer reacting wildly',
  },
  goat: {
    voiceName: 'Puck',
    style: 'Goofy, cheeky, expressive animated character with playful comedic energy',
  },
};

const MAX_CACHE_ENTRIES = 120;
const ttsCache = new Map<string, Buffer>();
const inFlightTts = new Map<string, Promise<Buffer>>();

function setCache(key: string, wav: Buffer): void {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = ttsCache.keys().next().value;
    if (oldest) ttsCache.delete(oldest);
  }
  ttsCache.set(key, wav);
}

app.get('/api/tts/status', (_req, res) => {
  res.json({
    available: Boolean(ai),
    model: 'gemini-3.8-flash-lite-tts',
  });
});

app.post('/api/tts', async (req, res) => {
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Secrets.' });
    return;
  }

  const rawSpeaker = String(req.body?.speaker ?? '');
  const rawText = String(req.body?.text ?? '').trim();

  if (!rawText || rawText.length > 240) {
    res.status(400).json({ error: 'Text must be between 1 and 240 characters.' });
    return;
  }

  const speaker: SpeakerKey =
    rawSpeaker in SPEAKER_PROFILES ? (rawSpeaker as SpeakerKey) : 'cop';
  const cacheKey = `${speaker}:${rawText}`;

  const cached = ttsCache.get(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(cached);
    return;
  }

  const profile = SPEAKER_PROFILES[speaker];

  try {
    let pending = inFlightTts.get(cacheKey);
    if (!pending) {
      pending = (async () => {
        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: rawText,
                  speechMetadata: {
                    style: profile.style,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: profile.voiceName,
                },
              },
            },
          },
        });

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          throw new Error('TTS model returned no audio data.');
        }

        const wavBuffer = Buffer.from(base64Audio, 'base64');
        setCache(cacheKey, wavBuffer);
        return wavBuffer;
      })().finally(() => {
        inFlightTts.delete(cacheKey);
      });
      inFlightTts.set(cacheKey, pending);
    }

    const wavBuffer = await pending;
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(wavBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS generation failed';
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      const retryMatch = message.match(/retry in ([\d.]+)s/i);
      const retryAfterSec = retryMatch ? Math.ceil(Number(retryMatch[1])) : 20;
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'TTS rate limit reached; using fallback voice temporarily.',
        retryAfterSec,
      });
      return;
    }
    console.error('Gemini TTS error:', message);
    res.status(500).json({ error: message });
  }
});

interface GiveawayRecord {
  ticketId: string;
  name: string;
  email: string;
  edition: 'PS5 Disc + GTA 6' | 'PS5 Digital + GTA 6';
  socialHandle?: string;
  characterId?: string;
  distance?: number;
  score?: number;
  submittedAt: string;
}

const GIVEAWAY_FILE = '/tmp/goat_surfers_giveaway.json';
const giveawayEntries: GiveawayRecord[] = [];

try {
  if (fs.existsSync(GIVEAWAY_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(GIVEAWAY_FILE, 'utf8'));
    if (Array.isArray(parsed)) {
      giveawayEntries.push(...parsed.slice(0, 500));
    }
  }
} catch {
  // Ignore unreadable temp file
}

app.get('/api/giveaway', (_req, res) => {
  res.json({ count: giveawayEntries.length });
});

app.post('/api/giveaway', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const rawEdition = String(req.body?.edition ?? '').trim();
  const socialHandle = String(req.body?.socialHandle ?? '').trim().slice(0, 40);
  const characterId = String(req.body?.characterId ?? '').trim().slice(0, 20);
  const distance = Number(req.body?.distance) || 10000;
  const score = Number(req.body?.score) || 0;

  if (name.length < 2 || name.length > 60) {
    res.status(400).json({ error: 'Please enter a name or gamer tag (2 to 60 characters).' });
    return;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email) || email.length > 120) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const edition: 'PS5 Disc + GTA 6' | 'PS5 Digital + GTA 6' =
    rawEdition === 'PS5 Digital + GTA 6' ? 'PS5 Digital + GTA 6' : 'PS5 Disc + GTA 6';

  const randomCode = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X');
  const ticketId = `GOAT-10K-${randomCode}`;

  const entry: GiveawayRecord = {
    ticketId,
    name,
    email,
    edition,
    ...(socialHandle ? { socialHandle } : {}),
    characterId,
    distance,
    score,
    submittedAt: new Date().toISOString(),
  };

  giveawayEntries.unshift(entry);
  if (giveawayEntries.length > 500) giveawayEntries.length = 500;

  try {
    fs.writeFileSync(GIVEAWAY_FILE, JSON.stringify(giveawayEntries, null, 2), 'utf8');
  } catch {
    // Non-fatal if /tmp write fails
  }

  res.status(201).json({
    ok: true,
    entry: {
      ticketId: entry.ticketId,
      name: entry.name,
      email: entry.email,
      edition: entry.edition,
      ...(entry.socialHandle ? { socialHandle: entry.socialHandle } : {}),
      submittedAt: entry.submittedAt,
    },
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

async function startServer() {
  const hasDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.RENDER === 'true' && hasDist);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GOAT SURFERS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
