// Tiny chiptune engine on top of WebAudio: synthesised sound effects plus a
// step sequencer for the tracker-style songs in content/music/. No audio files.
// Audio is presentation only: it never affects the deterministic simulation.
import type { MusicDef } from '../content/types';

export type Sfx =
  | 'click' | 'hop' | 'splat' | 'hit' | 'splash' | 'steal' | 'caught' | 'stare' | 'complain'
  | 'whoosh' | 'luck' | 'block' | 'umbrella' | 'bass' | 'bell' | 'trip' | 'bossHit' | 'bossDown'
  | 'win' | 'lose' | 'coin' | 'lane';

const SEMITONE: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

export function noteFreq(note: string): number | null {
  const m = /^([A-G]#?)(\d)$/.exec(note);
  if (!m) return null;
  const midi = SEMITONE[m[1]] + (Number(m[2]) + 1) * 12;
  return 440 * 2 ** ((midi - 69) / 12);
}

interface ToneOpts {
  wave?: OscillatorType;
  f0: number;
  f1?: number;
  dur: number;
  vol?: number;
  delay?: number;
  attack?: number;
  vibrato?: number;
  out?: GainNode;
  at?: number;
}

interface NoiseOpts {
  dur: number;
  vol?: number;
  filter?: BiquadFilterType;
  f0?: number;
  f1?: number;
  q?: number;
  delay?: number;
  out?: GainNode;
  at?: number;
}

interface Track {
  def: MusicDef;
  /** Per channel, per step: the note to start and how many steps it lasts. */
  steps: ({ tok: string; hold: number } | null)[][];
  length: number;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private enabled = true;

  private track: Track | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Must be called from a user gesture (browsers block audio until then). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.55 : 0;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.45;
      this.musicBus.connect(this.master);
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      document.addEventListener('visibilitychange', () => (document.hidden ? this.ctx?.suspend() : this.ctx?.resume()));
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.02);
  }

  // ------------------------------------------------------------ primitives

  private tone(o: ToneOpts): void {
    const ctx = this.ctx!;
    const t = (o.at ?? ctx.currentTime) + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.wave ?? 'square';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 18;
      lg.gain.value = o.vibrato;
      lfo.connect(lg).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + o.dur);
    }
    const vol = o.vol ?? 0.3;
    const atk = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g).connect(o.out ?? this.sfxBus);
    osc.start(t);
    osc.stop(t + o.dur + 0.02);
  }

  private noise(o: NoiseOpts): void {
    const ctx = this.ctx!;
    const t = (o.at ?? ctx.currentTime) + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.filter ?? 'lowpass';
    f.frequency.setValueAtTime(o.f0 ?? 2000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.vol ?? 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f).connect(g).connect(o.out ?? this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + o.dur + 0.02);
  }

  private arp(notes: number[], step: number, wave: OscillatorType = 'square', vol = 0.18): void {
    notes.forEach((f, i) => this.tone({ wave, f0: f, dur: step * 1.6, vol, delay: i * step }));
  }

  // ------------------------------------------------------------ sound effects

  play(name: Sfx): void {
    if (!this.ctx || !this.enabled) return;
    switch (name) {
      case 'click': this.tone({ f0: 900, dur: 0.05, vol: 0.12 }); break;
      case 'coin': this.tone({ wave: 'square', f0: 988, dur: 0.05, vol: 0.09 }); this.tone({ wave: 'square', f0: 1319, dur: 0.12, vol: 0.09, delay: 0.05 }); break;
      case 'lane': this.noise({ dur: 0.06, vol: 0.12, filter: 'highpass', f0: 2500 }); break;
      case 'hop': this.tone({ f0: 330, f1: 760, dur: 0.14, vol: 0.16 }); break;
      case 'splat':
        this.noise({ dur: 0.28, vol: 0.45, filter: 'lowpass', f0: 900, f1: 120 });
        this.tone({ wave: 'square', f0: 140, f1: 55, dur: 0.22, vol: 0.18 });
        break;
      case 'hit':
        this.noise({ dur: 0.35, vol: 0.5, filter: 'lowpass', f0: 3000, f1: 200 });
        this.tone({ wave: 'sawtooth', f0: 220, f1: 50, dur: 0.35, vol: 0.25 });
        break;
      case 'splash': this.noise({ dur: 0.5, vol: 0.4, filter: 'bandpass', f0: 600, f1: 3000, q: 0.8 }); break;
      case 'steal': this.arp([660, 880, 1320], 0.06, 'square', 0.14); break;
      case 'caught': this.arp([400, 260], 0.12, 'sawtooth', 0.2); break;
      case 'stare': this.tone({ wave: 'triangle', f0: 1400, f1: 1100, dur: 0.4, vol: 0.2, vibrato: 30 }); break;
      case 'complain':
        this.tone({ wave: 'sawtooth', f0: 190, f1: 110, dur: 0.4, vol: 0.22, vibrato: 25 });
        this.tone({ wave: 'square', f0: 95, f1: 60, dur: 0.4, vol: 0.12 });
        break;
      case 'whoosh': this.noise({ dur: 0.25, vol: 0.3, filter: 'highpass', f0: 800, f1: 5000 }); break;
      case 'luck': this.arp([523, 659, 784, 1047], 0.07, 'triangle', 0.22); break;
      case 'block': this.tone({ wave: 'square', f0: 520, f1: 1040, dur: 0.12, vol: 0.16 }); break;
      case 'umbrella': this.noise({ dur: 0.15, vol: 0.25, filter: 'highpass', f0: 2000 }); this.tone({ f0: 600, dur: 0.08, vol: 0.1 }); break;
      case 'bass':
        this.tone({ wave: 'sine', f0: 90, f1: 40, dur: 0.22, vol: 0.5 });
        this.noise({ dur: 0.03, vol: 0.2, filter: 'highpass', f0: 4000 });
        break;
      case 'bell':
        this.tone({ wave: 'triangle', f0: 1568, dur: 0.6, vol: 0.18 });
        this.tone({ wave: 'triangle', f0: 1976, dur: 0.6, vol: 0.14, delay: 0.18 });
        break;
      case 'trip':
        this.noise({ dur: 0.2, vol: 0.35, filter: 'lowpass', f0: 1500, f1: 200 });
        this.arp([300, 200, 140], 0.07, 'square', 0.16);
        break;
      case 'bossHit': this.arp([880, 660, 990], 0.05, 'sawtooth', 0.18); this.noise({ dur: 0.2, vol: 0.3, filter: 'bandpass', f0: 1200 }); break;
      case 'bossDown': this.arp([523, 659, 784, 1047, 1319], 0.09, 'square', 0.18); break;
      case 'win': this.arp([523, 523, 659, 784, 659, 784, 1047], 0.11, 'square', 0.16); break;
      case 'lose': this.arp([392, 370, 349, 330], 0.22, 'triangle', 0.22); break;
    }
  }

  // ------------------------------------------------------------ music

  startMusic(def: MusicDef | undefined): void {
    if (this.track?.def.id === def?.id && this.timer) return;
    this.stopMusic();
    if (!def || !this.ctx) {
      this.track = def ? this.compile(def) : null;
      return;
    }
    this.track = this.compile(def);
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  /** Call after unlock() if music was requested before audio was allowed. */
  resumeMusic(): void {
    if (this.track && !this.timer) {
      const def = this.track.def;
      this.track = null;
      this.startMusic(def);
    }
  }

  stopMusic(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private compile(def: MusicDef): Track {
    const steps = def.channels.map((c) => {
      const toks = c.notes.trim().split(/\s+/);
      return toks.map((tok, i) => {
        if (tok === '.' || tok === '-') return null;
        let hold = 1;
        if (c.wave !== 'drums') while (toks[(i + hold) % toks.length] === '.' && hold < toks.length) hold++;
        return { tok, hold };
      });
    });
    return { def, steps, length: Math.max(...steps.map((s) => s.length)) };
  }

  private schedule(): void {
    const ctx = this.ctx;
    const tr = this.track;
    if (!ctx || !tr) return;
    const stepDur = 60 / tr.def.bpm / tr.def.stepsPerBeat;
    while (this.nextTime < ctx.currentTime + 0.12) {
      tr.def.channels.forEach((ch, ci) => {
        const ev = tr.steps[ci][this.step % tr.steps[ci].length];
        if (!ev) return;
        const vol = (ch.volume ?? 0.3) * 0.6;
        if (ch.wave === 'drums') this.drum(ev.tok, this.nextTime, vol);
        else {
          const f = noteFreq(ev.tok);
          if (f) this.tone({ wave: ch.wave, f0: f, dur: stepDur * ev.hold * 0.92, vol, attack: 0.004, out: this.musicBus, at: this.nextTime });
        }
      });
      this.nextTime += stepDur;
      this.step = (this.step + 1) % tr.length;
    }
  }

  private drum(tok: string, at: number, vol: number): void {
    const out = this.musicBus;
    if (tok === 'x') {
      this.tone({ wave: 'sine', f0: 150, f1: 40, dur: 0.14, vol: vol * 1.6, out, at });
    } else if (tok === 's') {
      this.noise({ dur: 0.12, vol, filter: 'bandpass', f0: 1800, q: 0.7, out, at });
      this.tone({ wave: 'triangle', f0: 190, f1: 120, dur: 0.08, vol: vol * 0.6, out, at });
    } else if (tok === 'h') {
      this.noise({ dur: 0.035, vol: vol * 0.5, filter: 'highpass', f0: 7000, out, at });
    }
  }
}

export const audio = new AudioEngine();
