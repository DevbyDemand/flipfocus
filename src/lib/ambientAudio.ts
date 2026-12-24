/**
 * Offline Web Audio API soothing soundscape engine.
 * Combines a generative felt-piano (with soft hammer warmth, stereo panning,
 * and algorithmic room reverb) with an optional layered soft-rain bed.
 * Zero external audio files, zero copyright risk, 100% offline PWA ready.
 */

interface ChordVoicing {
  bass: number;
  chord: number[];
  melody: number[];
}

// Warm Satie / lo-fi study progressions in C major / A minor
const PROGRESSION_A: ChordVoicing[] = [
  { bass: 41, chord: [53, 60, 64, 67], melody: [69, 72, 74, 76] }, // Fmaj9
  { bass: 36, chord: [48, 55, 59, 62], melody: [64, 67, 71, 74] }, // Cmaj9
  { bass: 45, chord: [52, 60, 64, 71], melody: [67, 69, 72, 76] }, // Am9
  { bass: 43, chord: [50, 55, 59, 64], melody: [67, 69, 71, 74] }, // G6
];

const PROGRESSION_B: ChordVoicing[] = [
  { bass: 38, chord: [50, 57, 60, 64], melody: [65, 69, 72, 76] }, // Dm9
  { bass: 43, chord: [50, 59, 64, 65], melody: [67, 69, 72, 74] }, // G13sus feel
  { bass: 40, chord: [52, 59, 62, 67], melody: [67, 71, 74, 76] }, // Em7
  { bass: 45, chord: [52, 57, 60, 64], melody: [67, 69, 72, 76] }, // Am7
];

function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private pianoGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSources: AudioBufferSourceNode[] = [];
  private rainLfo: OscillatorNode | null = null;
  private hammerBuffer: AudioBuffer | null = null;

  private chordTimer: number | null = null;
  private chordIndex = 0;
  private cycleCount = 0;
  private isPlaying = false;
  private muted = false;
  private rainEnabled = false;
  private volume = 0.45;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Gentle master limiter so overlapping warm chords never clip
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.02;
      compressor.release.value = 0.25;
      compressor.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(compressor);
      this.masterGain = master;

      // Piano dry + algorithmic room reverb send
      const pianoGain = ctx.createGain();
      pianoGain.gain.value = 0.85;
      pianoGain.connect(master);
      this.pianoGain = pianoGain;

      const reverb = ctx.createConvolver();
      reverb.buffer = this.createRoomImpulse(ctx, 2.8);

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.42;
      reverbSend.connect(reverb);

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 2600;
      reverb.connect(reverbFilter);
      reverbFilter.connect(pianoGain);
      this.reverbSend = reverbSend;

      // Pre-build tiny felt hammer puff buffer
      this.hammerBuffer = this.createHammerBuffer(ctx);
    }
    return this.ctx;
  }

  /**
   * Generates a soft, warm stereo room impulse response for the piano reverb.
   */
  private createRoomImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft fade-in over first ~15ms avoids metallic slap
        const fadeIn = Math.min(1, i / (sampleRate * 0.015));
        const decay = (1 - t) ** 2.6;
        const white = Math.random() * 2 - 1;
        // Gentle low-pass smoothing for cozy felt-room tail
        last = last * 0.62 + white * 0.38;
        data[i] = last * decay * fadeIn * 0.5;
      }
    }
    return buffer;
  }

  /**
   * Soft pink-ish stereo noise buffer for natural rain outside a window.
   */
  private createRainBuffer(ctx: AudioContext, seconds = 6): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }

      // Crossfade loop seam so there is never an audible click
      const fadeSamples = Math.floor(sampleRate * 0.25);
      for (let i = 0; i < fadeSamples; i++) {
        const k = i / fadeSamples;
        data[i] = data[i] * k + data[length - fadeSamples + i] * (1 - k);
      }
    }
    return buffer;
  }

  private createHammerBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.028);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = (1 - i / length) ** 2.2;
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return buffer;
  }

  /**
   * Plays one warm felt-piano note at the specified AudioContext time.
   */
  private playPianoNote(
    midi: number,
    velocity: number,
    duration: number,
    startTime: number
  ): void {
    const ctx = this.ctx;
    const pianoGain = this.pianoGain;
    const reverbSend = this.reverbSend;
    if (!ctx || !pianoGain || !reverbSend) return;

    const freq = midiToFreq(midi);

    // Subtle stereo spread across the keyboard (bass slightly left, treble right)
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.42, Math.min(0.42, (midi - 60) / 38));

    // Per-note warm low-pass filter sweep (mimics felt dampening)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff = Math.min(2600, freq * (3.2 + velocity * 1.6));
    const tailCutoff = Math.max(320, freq * 1.35);
    filter.frequency.setValueAtTime(peakCutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      tailCutoff,
      startTime + duration * 0.72
    );
    filter.Q.value = 0.7;

    // Envelope with gentle felt attack & natural exponential decay
    const env = ctx.createGain();
    const peak = Math.max(0.01, Math.min(0.26, velocity * 0.22));
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + randBetween(0.016, 0.028));
    env.gain.exponentialRampToValueAtTime(peak * 0.52, startTime + 0.42);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    filter.connect(env);
    env.connect(panner);
    panner.connect(pianoGain);
    panner.connect(reverbSend);

    // Harmonic partials: pure fundamental + soft warm 2nd + whisper 3rd
    const partials: Array<{ ratio: number; gain: number; detune: number }> = [
      { ratio: 1, gain: 1.0, detune: 0 },
      { ratio: 2, gain: 0.17, detune: 1.6 },
      { ratio: 3, gain: 0.04, detune: -1.4 },
    ];

    partials.forEach(({ ratio, gain: partGain, detune }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      osc.detune.value = detune;
      g.gain.value = partGain;
      osc.connect(g);
      g.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.08);
    });

    // Tiny felt hammer puff for organic tactile warmth
    if (this.hammerBuffer) {
      const puff = ctx.createBufferSource();
      puff.buffer = this.hammerBuffer;
      const puffFilter = ctx.createBiquadFilter();
      puffFilter.type = 'bandpass';
      puffFilter.frequency.value = Math.min(1200, Math.max(380, freq * 2.2));
      puffFilter.Q.value = 1.2;
      const puffGain = ctx.createGain();
      puffGain.gain.value = velocity * 0.032;
      puff.connect(puffFilter);
      puffFilter.connect(puffGain);
      puffGain.connect(panner);
      puff.start(startTime);
    }
  }

  private scheduleNextPhrase(): void {
    if (!this.isPlaying || !this.ctx) return;

    const progression =
      this.cycleCount % 2 === 0 ? PROGRESSION_A : PROGRESSION_B;
    const voicing = progression[this.chordIndex % progression.length];
    const now = this.ctx.currentTime + 0.08;

    // 1. Warm gentle bass root
    const bassDur = randBetween(5.2, 6.6);
    this.playPianoNote(voicing.bass, randBetween(0.46, 0.56), bassDur, now);

    // 2. Soft rolled inner chord (human spread, not mechanical)
    voicing.chord.forEach((note, idx) => {
      const offset = 0.08 + idx * randBetween(0.085, 0.145);
      const vel = randBetween(0.24, 0.36) * (idx === 0 ? 1.05 : 0.92);
      const dur = randBetween(4.2, 5.6);
      this.playPianoNote(note, vel, dur, now + offset);
    });

    // 3. Sparse, dreamy melody notes drifting in after the chord blooms
    const melodyCount = Math.random() > 0.35 ? 2 : 3;
    let cursor = randBetween(1.1, 1.75);
    for (let i = 0; i < melodyCount; i++) {
      const note =
        voicing.melody[Math.floor(Math.random() * voicing.melody.length)];
      const vel = randBetween(0.22, 0.34);
      const dur = randBetween(3.2, 4.6);
      this.playPianoNote(note, vel, dur, now + cursor);
      cursor += randBetween(0.95, 1.85);
    }

    // Advance chord gently
    this.chordIndex += 1;
    if (this.chordIndex >= progression.length) {
      this.chordIndex = 0;
      this.cycleCount += 1;
    }

    // Unhurried breathing interval between phrases (~5.6s – 6.8s)
    const nextMs = Math.floor(randBetween(5600, 6800));
    this.chordTimer = window.setTimeout(() => {
      this.scheduleNextPhrase();
    }, nextMs);
  }

  private ensureRainStarted(): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master || this.rainSources.length > 0) return;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainGain.connect(master);
    this.rainGain = rainGain;

    const buffer = this.createRainBuffer(ctx, 6);

    // Layer 1: Warm soft rain bed outside window
    const warmSource = ctx.createBufferSource();
    warmSource.buffer = buffer;
    warmSource.loop = true;

    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 920;
    warmFilter.Q.value = 0.5;

    const warmLevel = ctx.createGain();
    warmLevel.gain.value = 0.58;

    warmSource.connect(warmFilter);
    warmFilter.connect(warmLevel);
    warmLevel.connect(rainGain);
    warmSource.start();

    // Very slow gentle swell on rain filter (~18s breathing cycle)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.055;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(warmFilter.frequency);
    lfo.start();
    this.rainLfo = lfo;

    // Layer 2: Delicate airy rain drizzle (no harsh hiss)
    const airSource = ctx.createBufferSource();
    airSource.buffer = buffer;
    airSource.loop = true;
    airSource.playbackRate.value = 1.07;

    const airHigh = ctx.createBiquadFilter();
    airHigh.type = 'highpass';
    airHigh.frequency.value = 1350;

    const airLow = ctx.createBiquadFilter();
    airLow.type = 'lowpass';
    airLow.frequency.value = 3900;

    const airLevel = ctx.createGain();
    airLevel.gain.value = 0.14;

    airSource.connect(airHigh);
    airHigh.connect(airLow);
    airLow.connect(airLevel);
    airLevel.connect(rainGain);
    airSource.start();

    this.rainSources = [warmSource, airSource];
  }

  private applyRainGain(): void {
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const target = this.isPlaying && this.rainEnabled ? 0.5 : 0;
    this.rainGain.gain.cancelScheduledValues(now);
    this.rainGain.gain.setTargetAtTime(target, now, 0.45);
  }

  start(): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    if (this.isPlaying) {
      this.applyGain();
      this.applyRainGain();
      return;
    }

    this.isPlaying = true;
    this.ensureRainStarted();
    this.applyGain();
    this.applyRainGain();
    this.scheduleNextPhrase();
  }

  stop(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;

    this.isPlaying = false;
    if (this.chordTimer !== null) {
      window.clearTimeout(this.chordTimer);
      this.chordTimer = null;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0, now, 0.35);

    const oldSources = this.rainSources;
    const oldLfo = this.rainLfo;
    this.rainSources = [];
    this.rainLfo = null;

    window.setTimeout(() => {
      try {
        oldSources.forEach((s) => {
          s.stop();
          s.disconnect();
        });
        oldLfo?.stop();
        oldLfo?.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }, 1100);
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.isPlaying) {
      this.applyGain();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.isPlaying) {
      this.applyGain();
    }
  }

  setRainEnabled(enabled: boolean): void {
    this.rainEnabled = enabled;
    if (this.isPlaying) {
      this.ensureRainStarted();
      this.applyRainGain();
    }
  }

  playChime(): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    // Gentle warm piano-bell completion chord (C5, G5, E6)
    const notes = [72, 79, 88];
    notes.forEach((midi, i) => {
      this.playPianoNote(
        midi,
        this.muted ? 0 : 0.45 * Math.max(0.25, this.volume),
        3.2,
        now + i * 0.18
      );
    });
  }

  private applyGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.volume * 0.85;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.35);
  }
}

export const ambientAudio = new AmbientAudioEngine();
