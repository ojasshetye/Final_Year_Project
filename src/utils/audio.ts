class WarningAudioEngine {
  private ctx: AudioContext | null = null;
  private stopTimer: number | null = null;
  private pulseTimer: number | null = null;
  private activeOscillators: OscillatorNode[] = [];

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) this.ctx = new AC();
    return this.ctx;
  }

  unlock(): void {
    try {
      const c = this.getCtx();
      if (!c) return;
      if (c.state === 'suspended') {
        c.resume().catch(() => {});
      }
      const buf = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(c.destination);
      src.start(0);
    } catch {
      // AudioContext unavailable in restricted headless environments
    }
  }

  stop(): void {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    for (const node of this.activeOscillators) {
      try {
        node.stop();
      } catch {}
      try {
        node.disconnect();
      } catch {}
    }
    this.activeOscillators = [];
  }

  playWarning(durationMs = 4200, onComplete?: () => void): void {
    this.stop();
    try {
      const c = this.getCtx();
      if (!c) {
        this.stopTimer = window.setTimeout(() => onComplete?.(), durationMs);
        return;
      }
      if (c.state === 'suspended') {
        c.resume().catch(() => {});
      }
      let step = 0;
      const pulse = () => {
        try {
          const now = c.currentTime;
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(step % 2 === 0 ? 880 : 660, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.24, now + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(now);
          osc.stop(now + 0.3);
          this.activeOscillators.push(osc);
          step += 1;
        } catch {}
      };
      pulse();
      this.pulseTimer = window.setInterval(pulse, 360);
      this.stopTimer = window.setTimeout(() => {
        this.stop();
        onComplete?.();
      }, durationMs);
    } catch {
      this.stopTimer = window.setTimeout(() => onComplete?.(), durationMs);
    }
  }
}

export const cwAudio = new WarningAudioEngine();
