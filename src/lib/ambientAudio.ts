/**
 * Offline Web Audio API soothing soundscape engine.
 * Generates a warm soft-rain (filtered brown noise) + gentle breathing harmonic pad.
 * Zero external audio files, zero copyright risk, instant seamless looping.
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private isPlaying = false;
  private muted = false;
  private volume = 0.45;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private createSoftNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4; // 4-second seamless loop
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Brown-ish noise for warm rain / ocean hush
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.8;
    }
    return buffer;
  }

  start(): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    if (this.isPlaying) {
      this.applyGain();
      return;
    }

    const master = this.masterGain!;

    // 1. Soft filtered rain / brown noise bed
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = this.createSoftNoiseBuffer(ctx);
    noiseSource.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 460;
    noiseFilter.Q.value = 0.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.28;

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noiseSource.start();
    this.noiseSource = noiseSource;

    // 2. Warm breathing harmonic pad (C major 9 voicing)
    const freqs = [130.81, 196.0, 246.94, 293.66]; // C3, G3, B3, D4
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 520;
    padFilter.Q.value = 0.9;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.14;

    padFilter.connect(padGain);
    padGain.connect(master);

    // Slow breath LFO modulating the pad brightness
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08; // ~12.5s slow inhale/exhale
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start();
    this.lfo = lfo;

    this.oscillators = freqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1.5) * 4; // subtle warmth
      osc.connect(padFilter);
      osc.start();
      return osc;
    });

    this.isPlaying = true;
    this.applyGain();
  }

  stop(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0, now, 0.25);

    const oldNoise = this.noiseSource;
    const oldOscs = this.oscillators;
    const oldLfo = this.lfo;

    this.noiseSource = null;
    this.oscillators = [];
    this.lfo = null;
    this.isPlaying = false;

    window.setTimeout(() => {
      try {
        oldNoise?.stop();
        oldNoise?.disconnect();
        oldOscs.forEach((o) => {
          o.stop();
          o.disconnect();
        });
        oldLfo?.stop();
        oldLfo?.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }, 900);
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

  playChime(): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5 gentle bell chord

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(
        this.muted ? 0.0001 : 0.12 * Math.max(0.2, this.volume),
        now + i * 0.14 + 0.04
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 1.8);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 1.9);
    });
  }

  private applyGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.volume * 0.7;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.35);
  }
}

export const ambientAudio = new AmbientAudioEngine();
