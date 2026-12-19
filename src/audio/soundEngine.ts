class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private musicTimer: number | null = null;
  private musicStep: number = 0;

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume: number = 0.08,
    delay: number = 0,
    slideToFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideToFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCountdownBeep(isGo: boolean) {
    if (isGo) {
      this.playTone(880, 0.28, 'square', 0.09);
      this.playTone(1318.5, 0.35, 'triangle', 0.08, 0.06);
    } else {
      this.playTone(440, 0.14, 'triangle', 0.08);
    }
  }

  public playCoin() {
    this.playTone(987.77, 0.08, 'sine', 0.09);
    this.playTone(1318.51, 0.14, 'sine', 0.09, 0.055);
  }

  public playBoost() {
    this.playTone(260, 0.24, 'sawtooth', 0.07, 0, 740);
    this.playTone(520, 0.22, 'triangle', 0.06, 0.04, 1040);
  }

  public playFizz() {
    this.playTone(660, 0.1, 'sine', 0.08);
    this.playTone(880, 0.12, 'sine', 0.08, 0.06);
    this.playTone(1174, 0.16, 'triangle', 0.07, 0.12);
  }

  public playBump() {
    this.playTone(190, 0.2, 'sawtooth', 0.1, 0, 75);
  }

  public playVictory(isWin: boolean) {
    this.stopMusic();
    if (isWin) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.2, 'triangle', 0.1, idx * 0.1);
      });
      this.playTone(1046.5, 0.45, 'square', 0.06, 0.4);
    } else {
      this.playTone(440, 0.16, 'triangle', 0.08, 0);
      this.playTone(523.25, 0.22, 'triangle', 0.08, 0.14);
    }
  }

  public startMusic() {
    if (this.muted) return;
    if (this.musicTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Upbeat arcade racing bassline & lead pattern (150 BPM eighth notes)
    const bassPattern = [130.81, 130.81, 164.81, 196.0, 146.83, 146.83, 174.61, 196.0];
    const leadPattern = [523.25, 0, 659.25, 587.33, 523.25, 659.25, 783.99, 0];

    this.musicTimer = window.setInterval(() => {
      if (this.muted) return;
      const idx = this.musicStep % bassPattern.length;
      const bass = bassPattern[idx];
      const lead = leadPattern[idx];

      this.playTone(bass, 0.13, 'triangle', 0.038);
      if (lead > 0) {
        this.playTone(lead, 0.11, 'sine', 0.03);
      }
      this.musicStep++;
    }, 185);
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
