class SoundEngine {
  private ctx: AudioContext | null = null;
  private metronomeTimer: number | null = null;
  private metronomeBeat = 0;

  private getContext(): AudioContext | null {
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

  playTone(freq: number, duration = 0.08, volume = 0.14, type: OscillatorType = 'sine', delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playReady() {
    this.playTone(680, 0.06, 0.1, 'triangle');
    this.vibrate(18);
  }

  playStart() {
    this.playTone(880, 0.07, 0.1, 'sine');
    this.vibrate(10);
  }

  playSplit() {
    this.playTone(760, 0.05, 0.09, 'sine');
    this.vibrate(12);
  }

  playStop() {
    this.playTone(520, 0.09, 0.11, 'sine');
    this.vibrate(16);
  }

  vibrate(pattern: number | number[]) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // ignore unsupported or restricted vibration
    }
  }

  playInspectionCue(mark: 8 | 12 | 15) {
    if (mark === 8) {
      this.playTone(660, 0.1, 0.13, 'triangle');
    } else if (mark === 12) {
      this.playTone(880, 0.09, 0.14, 'triangle', 0);
      this.playTone(880, 0.09, 0.14, 'triangle', 0.12);
    } else {
      this.playTone(440, 0.22, 0.16, 'sawtooth');
    }
  }

  playPBChime() {
    // Uplifting major-9th arpeggio + celebratory haptic pulse
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(freq, 0.22, 0.11, 'triangle', i * 0.07);
    });
    this.vibrate([20, 45, 20, 45, 38]);
  }

  speak(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.15;
      utter.pitch = 1.0;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }

  startMetronome(bpm: number, accentEvery = 4, onTick?: (beat: number) => void) {
    this.stopMetronome();
    const intervalMs = Math.max(150, Math.round(60000 / Math.max(30, Math.min(300, bpm))));
    this.metronomeBeat = 0;

    const tick = () => {
      const isAccent = accentEvery > 0 && this.metronomeBeat % accentEvery === 0;
      this.playTone(isAccent ? 1020 : 720, 0.045, isAccent ? 0.16 : 0.1, 'triangle');
      onTick?.(this.metronomeBeat);
      this.metronomeBeat++;
    };

    tick();
    this.metronomeTimer = window.setInterval(tick, intervalMs);
  }

  stopMetronome() {
    if (this.metronomeTimer !== null) {
      window.clearInterval(this.metronomeTimer);
      this.metronomeTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
