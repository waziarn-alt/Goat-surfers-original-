import { OFFICER_LINES, PRIZE_10K_SCRIPTS } from '../data/gameData';
import { CharacterId } from '../types/game';
import { soundEngine } from './soundEngine';

export type VoiceSpeaker = 'goat' | 'ronaldo' | 'messi' | 'speed' | 'cop' | 'girl';

export interface VoiceAssetSlot {
  key: string;
  speaker: VoiceSpeaker;
  line: string;
  optionalFilePath: string;
}

// Optional studio-recorded audio file slots. Live voice acting uses Gemini 3.8 Neural TTS
// (/api/tts) with Web Audio lip-sync and natural browser speech fallback.
export const OPTIONAL_STUDIO_VOICE_SLOTS: VoiceAssetSlot[] = [
  { key: 'ronaldo_suiii', speaker: 'ronaldo', line: 'SUIIIII!', optionalFilePath: '/audio/voices/ronaldo_suiii.mp3' },
  { key: 'goat_maaa', speaker: 'goat', line: 'Maaaa!', optionalFilePath: '/audio/voices/goat_bleat.mp3' },
  { key: 'speed_what', speaker: 'speed', line: 'WHAT?!', optionalFilePath: '/audio/voices/speed_what.mp3' },
  { key: 'cop_stop', speaker: 'cop', line: 'STOP THAT GOAT!', optionalFilePath: '/audio/voices/cop_stop.mp3' },
];

class VoiceEngine {
  private enabled = true;
  private volume = 0.95;
  private activeSpeaker: VoiceSpeaker | null = null;
  private speakingUntil = 0;
  private lastSpokenAt: Record<string, number> = {};
  private voicesLoaded = false;
  private cachedVoices: SpeechSynthesisVoice[] = [];

  // Neural TTS Audio Engine (Web Audio API + real AnalyserNode lip-sync)
  private audioCtx: AudioContext | null = null;
  private voiceGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private isPlayingNeuralAudio = false;
  private neuralTtsAvailable: boolean | null = null;
  private neuralCooldownUntil = 0;
  private bufferCache = new Map<string, AudioBuffer>();
  private pendingFetches = new Map<string, Promise<AudioBuffer | null>>();

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const load = () => {
        this.cachedVoices = window.speechSynthesis.getVoices() || [];
        this.voicesLoaded = true;
      };
      load();
      window.speechSynthesis.addEventListener?.('voiceschanged', load);
    }
  }

  private ensureAudioGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.audioCtx = new AudioCtx();
      this.voiceGain = this.audioCtx.createGain();
      this.voiceGain.gain.value = this.enabled ? this.volume : 0;

      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

      this.voiceGain.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public unlock(): void {
    this.ensureAudioGraph();
  }

  public setSettings(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.voiceGain && this.audioCtx) {
      this.voiceGain.gain.setTargetAtTime(
        this.enabled ? this.volume : 0,
        this.audioCtx.currentTime,
        0.03
      );
    }
    if (!enabled) {
      this.stopAll();
    }
  }

  public getMouthActivity(speaker: VoiceSpeaker, t: number): number {
    if (this.activeSpeaker !== speaker || performance.now() > this.speakingUntil) {
      return 0;
    }
    // Live vocal amplitude tracking when neural WAV audio is playing
    if (this.isPlayingNeuralAudio && this.analyser && this.analyserData) {
      this.analyser.getByteTimeDomainData(this.analyserData);
      let sum = 0;
      for (let i = 0; i < this.analyserData.length; i++) {
        const sample = (this.analyserData[i] - 128) / 128;
        sum += sample * sample;
      }
      const rms = Math.sqrt(sum / this.analyserData.length);
      return Math.min(1, Math.max(0.1, rms * 5.2));
    }
    return 0.38 + Math.abs(Math.sin(t * 20)) * 0.55;
  }

  public isSpeakerTalking(speaker: VoiceSpeaker): boolean {
    return this.activeSpeaker === speaker && performance.now() <= this.speakingUntil;
  }

  private async fetchNeuralBuffer(speaker: VoiceSpeaker, text: string): Promise<AudioBuffer | null> {
    if (typeof window === 'undefined' || this.neuralTtsAvailable === false) return null;
    if (performance.now() < this.neuralCooldownUntil) return null;

    const key = `${speaker}:${text}`;

    const cached = this.bufferCache.get(key);
    if (cached) return cached;

    const existing = this.pendingFetches.get(key);
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ speaker, text }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || res.status === 405 || res.status === 503) {
          this.neuralTtsAvailable = false;
          return null;
        }
        if (res.status === 429) {
          const retryHeader = Number(res.headers.get('Retry-After') || '20');
          const cooldownMs = Math.max(10_000, (Number.isFinite(retryHeader) ? retryHeader : 20) * 1000);
          this.neuralCooldownUntil = performance.now() + cooldownMs;
          return null;
        }
        if (!res.ok || !contentType.includes('audio/')) {
          if (res.ok && contentType.includes('text/html')) {
            this.neuralTtsAvailable = false;
          }
          return null;
        }

        this.neuralTtsAvailable = true;
        const arrBuf = await res.arrayBuffer();
        const ctx = this.ensureAudioGraph();
        if (!ctx) return null;

        const audioBuf = await ctx.decodeAudioData(arrBuf.slice(0));
        if (this.bufferCache.size >= 80) {
          const oldest = this.bufferCache.keys().next().value;
          if (oldest) this.bufferCache.delete(oldest);
        }
        this.bufferCache.set(key, audioBuf);
        return audioBuf;
      } catch {
        return null;
      } finally {
        this.pendingFetches.delete(key);
      }
    })();

    this.pendingFetches.set(key, promise);
    return promise;
  }

  public prefetchLine(speaker: VoiceSpeaker, text: string): void {
    if (!this.enabled || performance.now() < this.neuralCooldownUntil) return;
    void this.fetchNeuralBuffer(speaker, text);
  }

  public warmUpRunLines(charId: CharacterId): void {
    if (!this.enabled) return;
    // Prefetch 2 key signature lines cleanly without flooding rate limits
    this.prefetchLine('cop', OFFICER_LINES[0] || 'STOP! THAT SANDWICH HAD EXTRA CHEESE!');
    if (charId === 'ronaldo') this.prefetchLine('ronaldo', 'SUIIIII!');
    else if (charId === 'speed') this.prefetchLine('speed', 'WHAT?! NO WAY!');
    else if (charId === 'messi') this.prefetchLine('messi', 'Ankara Messi!');
    else this.prefetchLine('goat', 'Maaaa! Flying goat!');
  }

  public warmUp10kEvent(charId: CharacterId): void {
    if (!this.enabled) return;
    const script = PRIZE_10K_SCRIPTS[charId];
    this.prefetchLine(charId, script.revealLine);
    this.prefetchLine('cop', script.copLine);
  }

  private playNeuralBuffer(speaker: VoiceSpeaker, buffer: AudioBuffer): void {
    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.voiceGain) return;

    this.stopCurrentSource();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.voiceGain);

    this.currentSource = src;
    this.isPlayingNeuralAudio = true;
    this.activeSpeaker = speaker;
    this.speakingUntil = performance.now() + buffer.duration * 1000 + 120;

    src.onended = () => {
      if (this.currentSource === src) {
        this.currentSource = null;
        this.isPlayingNeuralAudio = false;
      }
      if (this.activeSpeaker === speaker) {
        this.activeSpeaker = null;
        this.speakingUntil = 0;
      }
    };
    src.start(0);
  }

  private stopCurrentSource(): void {
    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
      } catch {
        // already stopped
      }
      this.currentSource = null;
    }
    this.isPlayingNeuralAudio = false;
  }

  private pickBestNaturalVoice(speaker: VoiceSpeaker): SpeechSynthesisVoice | null {
    if (!this.voicesLoaded && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.cachedVoices = window.speechSynthesis.getVoices() || [];
    }
    const enVoices = this.cachedVoices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    if (enVoices.length === 0) return this.cachedVoices[0] || null;

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      let score = 0;
      const n = v.name.toLowerCase();
      if (/natural|neural|online|enhanced|premium/.test(n)) score += 6;
      if (/google/.test(n)) score += 4;
      if (/aria|jenny|sonia|samantha|ava|daniel|ryan|guy|karen|victoria/.test(n)) score += 3;
      if (/compact|espeak/.test(n)) score -= 5;

      const looksFemale = /female|samantha|victoria|karen|zira|aria|jenny|sonia|ava|libby/.test(n);
      const looksMale = /male|daniel|david|alex|mark|guy|ryan|george/.test(n);
      if (speaker === 'girl' && looksFemale) score += 5;
      if (speaker !== 'girl' && looksMale) score += 4;
      return score;
    };

    return [...enVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || enVoices[0];
  }

  private speakFallbackBrowser(speaker: VoiceSpeaker, text: string, priority: 'high' | 'normal'): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      if (priority === 'high') {
        window.speechSynthesis.cancel();
      } else if (window.speechSynthesis.speaking) {
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickBestNaturalVoice(speaker);
      if (voice) utter.voice = voice;

      utter.volume = this.volume;

      // Natural human pitch & cadence bands (avoiding robotic pitch warping)
      if (speaker === 'girl') {
        utter.pitch = 1.09;
        utter.rate = 0.99;
      } else if (speaker === 'goat') {
        utter.pitch = 1.14;
        utter.rate = 1.05;
      } else if (speaker === 'ronaldo') {
        utter.pitch = 0.92;
        utter.rate = 1.03;
      } else if (speaker === 'messi') {
        utter.pitch = 0.98;
        utter.rate = 0.96;
      } else if (speaker === 'speed') {
        utter.pitch = 1.06;
        utter.rate = 1.14;
      } else {
        utter.pitch = 0.89;
        utter.rate = 1.04;
      }

      utter.onend = () => {
        if (!this.isPlayingNeuralAudio && this.activeSpeaker === speaker) {
          this.activeSpeaker = null;
          this.speakingUntil = 0;
        }
      };
      utter.onerror = () => {
        if (!this.isPlayingNeuralAudio && this.activeSpeaker === speaker) {
          this.activeSpeaker = null;
          this.speakingUntil = 0;
        }
      };

      window.speechSynthesis.speak(utter);
    } catch {
      // Safe no-op if speechSynthesis is blocked prior to gesture
    }
  }

  public speak(
    speaker: VoiceSpeaker,
    text: string,
    options?: {
      priority?: 'high' | 'normal';
      cooldownMs?: number;
      tag?: string;
    }
  ): void {
    if (!this.enabled || this.volume <= 0.02) return;

    const now = performance.now();
    const tag = options?.tag || speaker;
    const cooldown = options?.cooldownMs ?? 900;
    const priority = options?.priority ?? 'normal';

    if (priority === 'normal') {
      if (now < this.speakingUntil - 150) return;
      if (now - (this.lastSpokenAt[tag] || 0) < cooldown) return;
    }
    this.lastSpokenAt[tag] = now;

    if (speaker === 'goat') {
      soundEngine.playGoatScream();
    } else if (speaker === 'speed' && /bark|woof/i.test(text)) {
      soundEngine.playBark();
    }

    const cacheKey = `${speaker}:${text}`;
    const cachedAudio = this.bufferCache.get(cacheKey);
    if (cachedAudio) {
      this.playNeuralBuffer(speaker, cachedAudio);
      return;
    }

    const estDurationMs = Math.max(950, Math.min(4200, text.length * 68));
    this.activeSpeaker = speaker;
    this.speakingUntil = now + estDurationMs;

    // Warm neural TTS audio in background for crisp natural voice playback
    if (this.neuralTtsAvailable !== false) {
      void this.fetchNeuralBuffer(speaker, text).then((buf) => {
        // If priority line is still right at its start and neural audio arrived fast, play it!
        if (buf && priority === 'high' && performance.now() - now < 650 && this.enabled) {
          this.playNeuralBuffer(speaker, buf);
        }
      });
    }

    // Immediate zero-latency natural browser voice while neural buffer caches
    this.speakFallbackBrowser(speaker, text, priority);
  }

  public speakJump(charId: CharacterId): void {
    if (charId === 'ronaldo') {
      soundEngine.playSuiii();
      this.speak('ronaldo', 'SUIIIII!', { priority: 'normal', cooldownMs: 1400, tag: 'jump_ronaldo' });
    } else if (charId === 'speed') {
      soundEngine.playBark();
      const lines = ['WOOF WOOF! WHAT?!', "LET'S GOOOO! WOOF!", 'WHOA! BUS INCOMING!'];
      this.speak('speed', lines[Math.floor(Math.random() * lines.length)], {
        priority: 'normal',
        cooldownMs: 1600,
        tag: 'jump_speed',
      });
    } else if (charId === 'messi') {
      const lines = ['Ankara Messi!', 'Smooth over the bus!'];
      this.speak('messi', lines[Math.floor(Math.random() * lines.length)], {
        priority: 'normal',
        cooldownMs: 2400,
        tag: 'jump_messi',
      });
    } else {
      const lines = ['Maaaa! Flying goat!', 'Outta the way, bus!'];
      this.speak('goat', lines[Math.floor(Math.random() * lines.length)], {
        priority: 'normal',
        cooldownMs: 2200,
        tag: 'jump_goat',
      });
    }
  }

  public speakCoin(charId: CharacterId, isCash = false): void {
    if (isCash) {
      if (charId === 'ronaldo') {
        this.speak('ronaldo', 'SUIIIII! Rent money!', { priority: 'normal', cooldownMs: 2600, tag: 'cash_char' });
      } else if (charId === 'speed') {
        this.speak('speed', 'CASH MONEY BABY! LET US GOOO!', { priority: 'normal', cooldownMs: 2400, tag: 'cash_char' });
      } else if (charId === 'messi') {
        this.speak('messi', 'Ooh, bonus salary!', { priority: 'normal', cooldownMs: 2800, tag: 'cash_char' });
      } else {
        this.speak('goat', 'Maaaa! Free lunch money!', { priority: 'normal', cooldownMs: 2600, tag: 'cash_char' });
      }
      return;
    }

    if (charId === 'ronaldo') {
      this.speak('ronaldo', 'Easy money!', { priority: 'normal', cooldownMs: 4200, tag: 'coin_char' });
    } else if (charId === 'speed') {
      this.speak('speed', 'MONEY! NO WAY!', { priority: 'normal', cooldownMs: 3800, tag: 'coin_char' });
    } else if (charId === 'messi') {
      this.speak('messi', 'Clean!', { priority: 'normal', cooldownMs: 4500, tag: 'coin_char' });
    } else {
      this.speak('goat', 'Ooh, shiny!', { priority: 'normal', cooldownMs: 4500, tag: 'coin_char' });
    }
  }

  public speakPowerup(charId: CharacterId): void {
    if (charId === 'speed') {
      soundEngine.playBark();
      this.speak('speed', 'WOOF WOOF! TURBO GOAT MODE!', { priority: 'high', tag: 'powerup' });
    } else if (charId === 'ronaldo') {
      soundEngine.playSuiii();
      this.speak('ronaldo', 'SUIIIII! Even buses fear me!', { priority: 'high', tag: 'powerup' });
    } else if (charId === 'messi') {
      this.speak('messi', 'Pure magic! Catch me now!', { priority: 'high', tag: 'powerup' });
    } else {
      this.speak('goat', 'Baaaa! Unlimited Masala Power!', { priority: 'high', tag: 'powerup' });
    }
  }

  public speakCrash(charId: CharacterId): void {
    if (charId === 'ronaldo') {
      this.speak('ronaldo', 'NOOOOO! My haircut is completely ruined!', { priority: 'high', tag: 'crash' });
    } else if (charId === 'speed') {
      this.speak('speed', 'BRO THAT BUS CAME OUT OF NOWHERE! NO WAY!', { priority: 'high', tag: 'crash' });
    } else if (charId === 'messi') {
      this.speak('messi', 'Aw man... bad first touch.', { priority: 'high', tag: 'crash' });
    } else {
      this.speak('goat', 'Baaaa! Protect the cheese sandwich!', { priority: 'high', tag: 'crash' });
    }
  }

  public stopAll(): void {
    this.stopCurrentSource();
    this.activeSpeaker = null;
    this.speakingUntil = 0;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export const voiceEngine = new VoiceEngine();
