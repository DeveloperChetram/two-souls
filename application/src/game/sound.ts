import { pick } from './utils';

class SoundEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  beat = 0;
  nextNote = 0;
  enabled = localStorage.getItem('ts_sound') !== 'off';
  musicOn = localStorage.getItem('ts_music') !== 'off';

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.5 : 0;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    localStorage.setItem('ts_sound', on ? 'on' : 'off');
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    localStorage.setItem('ts_music', on ? 'on' : 'off');
  }

  tone(
    freq: number,
    dur = 0.15,
    type: OscillatorType = 'sine',
    vol = 0.2,
    when = 0,
    slide = 0,
  ): void {
    if (!this.ctx || !this.master || !this.enabled) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) {
      o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  sfx(n: string): void {
    const T = (
      freq: number,
      dur?: number,
      type?: OscillatorType,
      vol?: number,
      when?: number,
      slide?: number,
    ) => this.tone(freq, dur, type, vol, when, slide);

    switch (n) {
      case 'pop':
        T(660, 0.09, 'triangle', 0.14, 0, 1.5);
        break;
      case 'chime':
        [784, 988, 1175].forEach((f, i) => T(f, 0.4, 'sine', 0.11, i * 0.07));
        break;
      case 'heart':
        [659, 831, 988, 1319].forEach((f, i) => T(f, 0.35, 'triangle', 0.09, i * 0.08));
        break;
      case 'kiss':
        T(1300, 0.09, 'sine', 0.12, 0, 0.55);
        T(1600, 0.08, 'sine', 0.1, 0.1, 0.55);
        break;
      case 'msg':
        T(880, 0.1, 'triangle', 0.09);
        T(1320, 0.14, 'triangle', 0.07, 0.06);
        break;
      case 'join':
        [523, 659, 784, 1047].forEach((f, i) => T(f, 0.4, 'triangle', 0.1, i * 0.1));
        break;
      case 'leave':
        [659, 523, 392].forEach((f, i) => T(f, 0.35, 'triangle', 0.09, i * 0.12));
        break;
      case 'plop':
        T(320, 0.18, 'sine', 0.2, 0, 2.4);
        break;
      case 'hop':
        T(420, 0.12, 'square', 0.04, 0, 1.8);
        break;
      case 'photo':
        T(2200, 0.04, 'square', 0.05);
        T(1400, 0.06, 'square', 0.04, 0.05);
        break;
      case 'error':
        T(220, 0.2, 'square', 0.05);
        break;
      case 'wish':
        [1047, 1319, 1568, 2093].forEach((f, i) => T(f, 0.5, 'sine', 0.06, i * 0.09));
        break;
      case 'dance':
        [523, 659, 784, 659, 880, 784].forEach((f, i) => T(f, 0.22, 'triangle', 0.07, i * 0.16));
        break;
      case 'piano':
        [523, 659, 784, 1047, 988, 784, 880, 698].forEach((f, i) =>
          T(f, 0.6, 'triangle', 0.09, i * 0.22),
        );
        break;
      case 'step':
        T(1800, 0.03, 'sine', 0.02);
        break;
    }
  }

  music(): void {
    if (!this.ctx || !this.enabled || !this.musicOn) return;
    const t = this.ctx.currentTime;
    if (t < this.nextNote - 0.05) return;
    if (this.nextNote < t) this.nextNote = t + 0.05;
    const roots = [261.63, 220, 174.61, 196];
    const root = roots[Math.floor(this.beat / 8) % 4];
    if (this.beat % 8 === 0) {
      this.tone(root / 2, 2.6, 'sine', 0.05, this.nextNote - t);
    }
    if (Math.random() < 0.55) {
      const sc = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      this.tone(pick(sc), 1.1, 'triangle', 0.035, this.nextNote - t);
    }
    this.beat++;
    this.nextNote += 0.42;
  }
}

export const Sound = new SoundEngine();
