import { BOOK } from '../book';

export type SoundCue = 'click' | 'key' | 'nav' | 'step' | 'complete' | 'success' | 'error';

const PENTATONIC = [261.63, 293.66, 329.63, 392, 440];

/**
 * Small Web Audio sound engine with Effect Institute-style cues.
 * Synth only — no voiceover, no narration, no audio downloads.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private attached = false;
  private lastClick = 0;
  private lastKey = 0;
  private lastNav = 0;
  private lastStep = 0;
  private noteIndex = 2;
  private octave = 5;

  constructor() {
    try {
      this.muted = localStorage.getItem(this.storageKey) === 'muted';
    } catch {
      this.muted = false;
    }
  }

  private get storageKey() {
    return `${BOOK.progressKey}-sound`;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(next: boolean) {
    this.muted = next;
    try {
      localStorage.setItem(this.storageKey, next ? 'muted' : 'on');
    } catch {
      // storage unavailable
    }
    if (this.master) {
      try {
        this.master.gain.value = next ? 0 : 0.75;
      } catch {
        // ignore
      }
    }
    if (!next) this.unlock();
  }

  toggle() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock() {
    if (this.muted) return;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.75;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  private tone(
    freq: number,
    duration: number,
    opts: { at?: number; gain?: number; type?: OscillatorType } = {},
  ) {
    if (this.muted) return;
    if (!this.ctx || !this.master) this.unlock();
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const t0 = ctx.currentTime + (opts.at ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = opts.type ?? 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      const peak = opts.gain ?? 0.03;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    } catch {
      // Audio unavailable or blocked
    }
  }

  private nextPentatonic() {
    const step = Math.floor(Math.random() * 5) - 2;
    this.noteIndex = (this.noteIndex + step + 5) % 5;
    this.octave = Math.max(4, Math.min(6, this.octave + Math.floor(Math.random() * 3) - 1));
    return PENTATONIC[this.noteIndex] * Math.pow(2, this.octave - 4);
  }

  play(cue: SoundCue) {
    if (this.muted) return;
    const now = performance.now();
    switch (cue) {
      case 'click':
        if (now - this.lastClick < 120) return;
        this.lastClick = now;
        this.tone(783.99, 0.055, { gain: 0.016, type: 'sine' });
        break;
      case 'key':
        if (now - this.lastKey < 35) return;
        this.lastKey = now;
        this.tone(659.25, 0.04, { gain: 0.024, type: 'triangle' });
        this.tone(329.63, 0.03, { gain: 0.01, type: 'sine' });
        break;
      case 'nav':
        if (now - this.lastNav < 70) return;
        this.lastNav = now;
        this.tone(1318.5, 0.045, { gain: 0.018, type: 'sine' });
        break;
      case 'step': {
        if (now - this.lastStep < 80) return;
        this.lastStep = now;
        const freq = this.nextPentatonic();
        this.tone(freq, 0.14, { gain: 0.03, type: 'sine' });
        this.tone(freq * 2, 0.07, { gain: 0.007, type: 'sine' });
        break;
      }
      case 'complete':
        this.tone(523.25, 0.75, { gain: 0.028, type: 'sine' });
        this.tone(659.25, 0.4, { at: 0.06, gain: 0.012, type: 'sine' });
        break;
      case 'success':
        this.tone(659.25, 0.16, { gain: 0.03 });
        this.tone(783.99, 0.16, { at: 0.07, gain: 0.028 });
        this.tone(1046.5, 0.4, { at: 0.14, gain: 0.03 });
        break;
      case 'error':
        this.tone(659.25, 0.12, { gain: 0.024 });
        this.tone(523.25, 0.22, { at: 0.12, gain: 0.022 });
        break;
    }
  }

  attach() {
    if (this.attached) return () => {};
    this.attached = true;
    const onGesture = () => this.unlock();
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || target?.isContentEditable) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      this.unlock();
      this.play('key');
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest('button, a, [role="button"], summary')) return;
      this.unlock();
      this.play('click');
    };
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('touchstart', onGesture, true);
    window.addEventListener('wheel', onGesture, { passive: true, capture: true });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('click', onClick, true);
    return () => {
      this.attached = false;
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('touchstart', onGesture, true);
      window.removeEventListener('wheel', onGesture, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('click', onClick, true);
    };
  }
}

export const sound = new SoundEngine();
