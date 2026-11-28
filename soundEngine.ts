import { CharacterId } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicMode: 'none' | 'intro' | 'menu' | 'run' | 'beach' = 'none';
  private step = 0;

  private sfxEnabled = true;
  private musicEnabled = true;
  private sfxVolume = 0.85;
  private musicVolume = 0.7;

  private coinCombo = 0;
  private lastCoinTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume * 0.75 : 0;
      this.sfxGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? this.musicVolume * 0.55 : 0;
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setSettings(
    sfx: boolean,
    music: boolean,
    sfxVol = 0.85,
    musicVol = 0.7
  ): void {
    this.sfxEnabled = sfx;
    this.musicEnabled = music;
    this.sfxVolume = sfxVol;
    this.musicVolume = musicVol;

    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(sfx ? sfxVol * 0.75 : 0, this.ctx.currentTime, 0.03);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(music ? musicVol * 0.55 : 0, this.ctx.currentTime, 0.05);
    }

    if (!music) {
      this.stopMusicLoop();
    } else if (this.musicMode !== 'none') {
      this.startMusicLoop(this.musicMode);
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.25,
    delay = 0
  ): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, volume = 0.2, filterFreq = 800, delay = 0): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(start);
  }

  public playClick(): void {
    this.tone(520, 760, 0.07, 'sine', 0.16);
  }

  public playLaneSwap(): void {
    this.tone(240, 380, 0.06, 'triangle', 0.14);
  }

  public playJump(charId: CharacterId = 'goat'): void {
    if (charId === 'goat') {
      this.tone(310, 640, 0.16, 'triangle', 0.22);
      this.tone(540, 480, 0.12, 'sawtooth', 0.08, 0.05);
    } else if (charId === 'ronaldo') {
      this.tone(260, 740, 0.2, 'sawtooth', 0.15);
    } else if (charId === 'speed') {
      this.tone(460, 960, 0.14, 'square', 0.12);
    } else {
      this.tone(330, 680, 0.16, 'sine', 0.22);
    }
  }

  public playSlide(): void {
    this.noiseBurst(0.18, 0.16, 1200);
    this.tone(280, 120, 0.14, 'sine', 0.15);
  }

  public playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinTime < 450) {
      this.coinCombo = Math.min(this.coinCombo + 1, 10);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinTime = now;
    const base = 780 + this.coinCombo * 48;
    this.tone(base, base * 1.35, 0.09, 'sine', 0.17);
    this.tone(base * 1.5, base * 2, 0.11, 'triangle', 0.1, 0.04);
  }

  public playPowerup(): void {
    this.tone(440, 660, 0.12, 'triangle', 0.22, 0);
    this.tone(660, 880, 0.12, 'triangle', 0.22, 0.09);
    this.tone(880, 1320, 0.22, 'sine', 0.24, 0.18);
  }

  public playSurfboard(): void {
    this.tone(220, 880, 0.25, 'sawtooth', 0.16);
    this.tone(660, 990, 0.2, 'sine', 0.18, 0.1);
  }

  public playShieldBreak(): void {
    this.noiseBurst(0.28, 0.26, 2200);
    this.tone(720, 180, 0.26, 'sawtooth', 0.22);
  }

  public playCrash(): void {
    this.noiseBurst(0.35, 0.35, 650);
    this.tone(180, 48, 0.32, 'sawtooth', 0.32);
    this.tone(120, 42, 0.36, 'square', 0.18, 0.04);
  }

  public playTrainHorn(): void {
    this.tone(220, 214, 0.45, 'sawtooth', 0.12, 0);
    this.tone(277, 271, 0.45, 'sawtooth', 0.1, 0);
  }

  private lastBusHornTime = 0;

  public playBusHorn(): void {
    const now = performance.now();
    if (now - this.lastBusHornTime < 1800) return;
    this.lastBusHornTime = now;
    this.tone(185, 180, 0.24, 'sawtooth', 0.11, 0);
    this.tone(233, 228, 0.24, 'triangle', 0.12, 0);
    this.tone(185, 178, 0.28, 'sawtooth', 0.11, 0.28);
    this.tone(233, 226, 0.28, 'triangle', 0.12, 0.28);
  }

  public playSnore(): void {
    this.tone(130, 85, 0.38, 'sawtooth', 0.12, 0);
    this.tone(95, 140, 0.25, 'triangle', 0.09, 0.42);
  }

  public playBark(): void {
    this.tone(420, 210, 0.1, 'sawtooth', 0.22, 0);
    this.tone(460, 230, 0.11, 'sawtooth', 0.22, 0.14);
  }

  public playIntroFanfare(): void {
    this.tone(392, 392, 0.12, 'triangle', 0.22, 0);
    this.tone(523, 523, 0.12, 'triangle', 0.22, 0.1);
    this.tone(659, 659, 0.12, 'triangle', 0.24, 0.2);
    this.tone(784, 1046, 0.35, 'sine', 0.28, 0.3);
  }

  public playGoatScream(): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(295, now);
    osc.frequency.linearRampToValueAtTime(390, now + 0.09);
    osc.frequency.linearRampToValueAtTime(325, now + 0.44);

    lfo.frequency.value = 18;
    lfoGain.gain.value = 26;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Parallel vocal tract formants for natural goat bleat texture
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 760;
    f1.Q.value = 3.2;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1650;
    f2.Q.value = 4.0;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.035);
    gain.gain.setValueAtTime(0.22, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(this.sfxGain);

    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.5);
    osc.stop(now + 0.5);
  }

  public playSuiii(): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // Funny dramatic stadium "SUIII!" vocal synth sweep
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.56);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(1450, now + 0.15);
    filter.frequency.linearRampToValueAtTime(880, now + 0.56);
    filter.Q.value = 3.5;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.04);
    gain.gain.setValueAtTime(0.22, now + 0.34);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playCharacterReaction(charId: CharacterId): void {
    if (charId === 'goat') {
      this.playGoatScream();
    } else if (charId === 'ronaldo') {
      this.playSuiii();
    } else if (charId === 'speed') {
      this.playBark();
      this.tone(720, 420, 0.15, 'sawtooth', 0.16, 0.26);
    } else {
      this.tone(523, 659, 0.12, 'triangle', 0.18, 0);
      this.tone(659, 784, 0.18, 'sine', 0.2, 0.11);
    }
  }

  public playPoliceWhistle(): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2450, now);
    lfo.frequency.value = 38;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.setValueAtTime(0.14, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.3);
    osc.stop(now + 0.3);
  }

  public playRizzRejection(): void {
    this.tone(392, 370, 0.24, 'sawtooth', 0.2, 0);
    this.tone(370, 349, 0.24, 'sawtooth', 0.2, 0.26);
    this.tone(349, 330, 0.24, 'sawtooth', 0.2, 0.52);
    this.tone(311, 240, 0.65, 'sawtooth', 0.22, 0.78);
  }

  public playRewardClaim(): void {
    this.tone(523, 523, 0.1, 'triangle', 0.2, 0);
    this.tone(659, 659, 0.1, 'triangle', 0.2, 0.09);
    this.tone(784, 784, 0.1, 'triangle', 0.2, 0.18);
    this.tone(1046, 1046, 0.28, 'sine', 0.24, 0.27);
  }

  public setMusicMode(mode: 'none' | 'intro' | 'menu' | 'run' | 'beach'): void {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    if (!this.musicEnabled || mode === 'none') {
      this.stopMusicLoop();
      return;
    }
    this.startMusicLoop(mode);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(mode: 'intro' | 'menu' | 'run' | 'beach'): void {
    this.stopMusicLoop();
    this.step = 0;

    const intervalMs = mode === 'run' ? 145 : mode === 'intro' ? 175 : mode === 'menu' ? 210 : 280;
    const runBass = [110, 110, 138.59, 146.83, 110, 110, 164.81, 146.83];
    const runLead = [440, 554.37, 587.33, 659.25, 587.33, 554.37, 466.16, 440];
    const beachChords = [261.63, 329.63, 392.0, 493.88, 349.23, 440.0, 523.25, 392.0];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || this.musicVolume <= 0.01 || !this.ctx || this.ctx.state !== 'running' || !this.musicGain) {
        return;
      }
      const s = this.step++;
      const now = this.ctx.currentTime;

      if (mode === 'beach') {
        const note = beachChords[s % beachChords.length];
        this.playMusicNote(note, 0.34, 'sine', 0.08, now);
        if (s % 4 === 0) {
          this.playMusicNote(note * 0.5, 0.45, 'triangle', 0.09, now);
        }
        if (s % 2 === 1) {
          this.playMusicNote(note * 2, 0.18, 'sine', 0.04, now);
        }
        return;
      }

      const bassNote = runBass[s % runBass.length];
      if (s % 2 === 0) {
        this.playMusicNote(bassNote, 0.13, 'triangle', mode === 'run' ? 0.1 : 0.06, now);
      }
      if (s % 4 === 0) {
        this.playMusicNote(88, 0.08, 'sine', mode === 'run' ? 0.12 : 0.06, now, 42);
      }
      if ((mode === 'run' || mode === 'intro') && (s % 2 === 1 || s % 8 === 6)) {
        const leadNote = runLead[(s + Math.floor(s / 8)) % runLead.length];
        this.playMusicNote(leadNote, 0.1, 'square', 0.032, now);
      } else if (mode === 'menu' && s % 4 === 2) {
        const leadNote = runLead[s % runLead.length];
        this.playMusicNote(leadNote, 0.16, 'triangle', 0.045, now);
      }
    }, intervalMs);
  }

  private playMusicNote(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    startTime: number,
    endFreq?: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur);
    }
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }
}

export const soundEngine = new SoundEngine();
