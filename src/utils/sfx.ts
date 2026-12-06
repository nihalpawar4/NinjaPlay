// Zero-dependency Web Audio synthesizer for NinjaPlay tactile arcade feedback

class NinjaAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      const saved = localStorage.getItem('ninjaplay_sound_muted');
      this.muted = saved === 'true';
    } catch {
      this.muted = false;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem('ninjaplay_sound_muted', String(muted));
    } catch {
      // ignore storage failure
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.click();
    }
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public click(): void {
    this.playTone(620, 0.065, 'triangle', 0.1, 0, 390);
  }

  public playClick(): void {
    this.click();
  }

  public playBlockLand(heavy = false): void {
    if (heavy) {
      this.playTone(138, 0.14, 'triangle', 0.15, 0, 62);
      this.playTone(215, 0.07, 'sine', 0.08, 0.01, 110);
    } else {
      this.playTone(230, 0.09, 'triangle', 0.11, 0, 118);
      this.playTone(410, 0.05, 'sine', 0.06, 0.008, 220);
    }
  }

  public playTowerCollapse(): void {
    this.playTone(280, 0.14, 'sawtooth', 0.09, 0, 140);
    this.playTone(210, 0.16, 'triangle', 0.11, 0.09, 95);
    this.playTone(155, 0.24, 'sawtooth', 0.09, 0.18, 65);
    this.playTone(112, 0.32, 'triangle', 0.12, 0.28, 52);
  }

  public softTap(): void {
    this.playTone(480, 0.05, 'sine', 0.07, 0, 320);
  }

  public tileSelect(): void {
    this.playTone(540, 0.07, 'triangle', 0.09, 0, 740);
  }

  public tileCall(): void {
    this.playTone(440, 0.09, 'triangle', 0.11, 0, 660);
    this.playTone(660, 0.12, 'sine', 0.11, 0.06, 880);
  }

  public lineComplete(): void {
    this.playTone(523.25, 0.14, 'triangle', 0.13, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.13, 0.08);
    this.playTone(783.99, 0.18, 'triangle', 0.14, 0.16);
    this.playTone(1046.5, 0.28, 'sine', 0.15, 0.24);
  }

  public spinTick(speedNorm = 0.65): void {
    const clamped = Math.max(0, Math.min(1, speedNorm));
    const startFreq = 720 + clamped * 440;
    const endFreq = 360 + clamped * 220;
    this.playTone(startFreq, 0.026, 'triangle', 0.045 + clamped * 0.02, 0, endFreq);
  }

  public playSpinTick(speedNorm = 0.65): void {
    this.spinTick(speedNorm);
  }

  public chestCharge(): void {
    this.playTone(260, 0.22, 'sine', 0.08, 0, 440);
    this.playTone(392, 0.26, 'triangle', 0.07, 0.08, 620);
  }

  public playGemTick(index: number): void {
    const semitone = Math.min(index, 14);
    const freq = 740 * Math.pow(1.059463, semitone);
    this.playTone(freq, 0.11, 'sine', 0.09, 0, freq * 1.18);
  }

  public chestOpen(): void {
    this.playTone(392, 0.14, 'triangle', 0.12, 0);
    this.playTone(523.25, 0.16, 'triangle', 0.13, 0.08);
    this.playTone(659.25, 0.18, 'triangle', 0.13, 0.16);
    this.playTone(783.99, 0.28, 'sine', 0.15, 0.24);
    this.playTone(1046.5, 0.36, 'sine', 0.15, 0.32);
  }

  public playChestOpen(): void {
    this.chestOpen();
  }

  public reward(): void {
    this.playTone(659.25, 0.1, 'triangle', 0.12, 0);
    this.playTone(987.77, 0.22, 'sine', 0.14, 0.09);
  }

  public win(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.45 : 0.16, 'triangle', 0.13, idx * 0.09);
    });
  }

  public lose(): void {
    this.playTone(392, 0.18, 'sawtooth', 0.08, 0, 349);
    this.playTone(329.63, 0.22, 'sawtooth', 0.08, 0.16, 261.63);
    this.playTone(246.94, 0.34, 'triangle', 0.09, 0.34, 196);
  }

  public error(): void {
    this.playTone(220, 0.12, 'sawtooth', 0.08, 0, 160);
  }

  public playTerritoryCapture(bigCapture = false): void {
    this.playTone(587.33, 0.09, 'triangle', 0.11, 0, 740);
    this.playTone(783.99, 0.12, 'sine', 0.12, 0.055, 987.77);
    if (bigCapture) {
      this.playTone(1174.66, 0.22, 'sine', 0.13, 0.11);
    }
  }

  public playTrailCut(): void {
    this.playTone(460, 0.08, 'sawtooth', 0.11, 0, 175);
    this.playTone(880, 0.1, 'triangle', 0.09, 0.04, 1320);
  }

  public playDash(): void {
    this.playTone(340, 0.14, 'sine', 0.11, 0, 880);
    this.playTone(520, 0.11, 'triangle', 0.07, 0.03, 1080);
  }

  public playJump(): void {
    this.playTone(290, 0.11, 'triangle', 0.11, 0, 590);
    this.playTone(440, 0.08, 'sine', 0.06, 0.02, 740);
  }

  public playDoubleJump(): void {
    this.playTone(420, 0.1, 'sine', 0.1, 0, 860);
    this.playTone(680, 0.09, 'triangle', 0.07, 0.025, 1120);
  }

  public playSeesawBounce(): void {
    this.playTone(185, 0.08, 'triangle', 0.12, 0, 120);
    this.playTone(330, 0.16, 'sine', 0.12, 0.03, 880);
    this.playTone(660, 0.12, 'triangle', 0.08, 0.06, 1180);
  }

  public playCoinCollect(): void {
    this.playTone(987.77, 0.07, 'sine', 0.11, 0, 1174.66);
    this.playTone(1318.5, 0.14, 'triangle', 0.11, 0.05);
  }

  public playKiteRescue(): void {
    this.playTone(523.25, 0.11, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.12, 0.07);
    this.playTone(783.99, 0.15, 'sine', 0.13, 0.14);
    this.playTone(1046.5, 0.28, 'sine', 0.14, 0.21, 1318.5);
  }

  public playWaterSplash(): void {
    this.playTone(320, 0.12, 'sine', 0.1, 0, 110);
    this.playTone(210, 0.16, 'triangle', 0.08, 0.03, 85);
  }

  public playMarbleClack(): void {
    this.playTone(1750, 0.035, 'triangle', 0.12, 0, 920);
    this.playTone(2680, 0.028, 'sine', 0.09, 0.008, 1480);
  }

  public playBoostWhoosh(): void {
    this.playTone(310, 0.19, 'sine', 0.11, 0, 960);
    this.playTone(540, 0.22, 'triangle', 0.08, 0.03, 1340);
  }

  public playLapChime(): void {
    this.playTone(587.33, 0.12, 'triangle', 0.12, 0);
    this.playTone(880, 0.15, 'sine', 0.13, 0.08);
    this.playTone(1174.66, 0.26, 'sine', 0.14, 0.16);
  }

  public playRaceCountdown(go = false): void {
    if (go) {
      this.playTone(523.25, 0.14, 'triangle', 0.12, 0);
      this.playTone(783.99, 0.18, 'triangle', 0.13, 0.05);
      this.playTone(1046.5, 0.28, 'sine', 0.14, 0.1);
    } else {
      this.playTone(440, 0.11, 'sine', 0.1, 0);
    }
  }
}

export const sfx = new NinjaAudioEngine();
