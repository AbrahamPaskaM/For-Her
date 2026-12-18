/**
 * Pure Web Audio API Romantic Christmas Piano Synthesizer & Winter Soundscape.
 * Starts strictly after explicit user interaction (respecting browser autoplay rules).
 */

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Gentle romantic Christmas piano arrangement in F major / D minor (~64 BPM)
const PIANO_SEQUENCE = [
  // Bar 1-2: Fmaj9
  { step: 0, notes: [53, 60, 69], vel: 0.42, dur: 2.6 },
  { step: 1, notes: [64], vel: 0.36, dur: 1.8 },
  { step: 2, notes: [72], vel: 0.55, dur: 2.2 },
  { step: 3, notes: [76], vel: 0.52, dur: 1.8 },
  { step: 4, notes: [74], vel: 0.48, dur: 1.6 },
  { step: 5, notes: [72, 67], vel: 0.46, dur: 2.4 },
  // Bar 3-4: Dm9
  { step: 6, notes: [50, 57, 64], vel: 0.40, dur: 2.6 },
  { step: 7, notes: [69], vel: 0.45, dur: 1.8 },
  { step: 8, notes: [77], vel: 0.54, dur: 2.2 },
  { step: 9, notes: [76], vel: 0.48, dur: 1.6 },
  { step: 10, notes: [72], vel: 0.46, dur: 1.8 },
  { step: 11, notes: [69, 64], vel: 0.44, dur: 2.2 },
  // Bar 5-6: Bbmaj7
  { step: 12, notes: [46, 58, 65], vel: 0.42, dur: 2.6 },
  { step: 13, notes: [69], vel: 0.42, dur: 1.8 },
  { step: 14, notes: [74], vel: 0.54, dur: 2.2 },
  { step: 15, notes: [72], vel: 0.48, dur: 1.6 },
  { step: 16, notes: [70], vel: 0.46, dur: 1.6 },
  { step: 17, notes: [69, 65], vel: 0.45, dur: 2.3 },
  // Bar 7-8: C9sus4 -> C7b9 resolution
  { step: 18, notes: [48, 55, 62], vel: 0.40, dur: 2.5 },
  { step: 19, notes: [67], vel: 0.40, dur: 1.6 },
  { step: 20, notes: [72], vel: 0.50, dur: 2.0 },
  { step: 21, notes: [70], vel: 0.46, dur: 1.7 },
  { step: 22, notes: [67], vel: 0.44, dur: 2.0 },
  { step: 23, notes: [64, 79], vel: 0.38, dur: 2.6 },
];

class GardenAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryGain = null;
    this.wetGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.enabled = false;
    this.initialized = false;
    this.windIntensity = 0.46;
    this.nightProgress = 0.85;
    this.schedulerId = null;
    this.stepIndex = 0;
    this.nextNoteTime = 0;
  }

  createImpulseResponse(ctx, duration = 2.4, decay = 2.6) {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  init() {
    if (this.initialized || typeof window === 'undefined') return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(ctx.destination);

    // Warm concert-room acoustic reverb for piano & chimes
    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 0.72;
    this.dryGain.connect(this.masterGain);

    const convolver = ctx.createConvolver();
    convolver.buffer = this.createImpulseResponse(ctx, 2.3, 2.7);
    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0.42;
    convolver.connect(this.wetGain);
    this.wetGain.connect(this.masterGain);

    this.reverbInput = convolver;

    // Soft filtered winter breeze
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.055;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 300;
    this.windFilter.Q.value = 1.0;

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.08;

    noiseSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    noiseSrc.start();

    this.initialized = true;
  }

  playPianoNote(midi, velocity = 0.45, duration = 2.0, when = null) {
    if (!this.ctx || !this.dryGain) return;
    const t = when ?? this.ctx.currentTime;
    const freq = midiToFreq(midi);

    // Felt piano dual oscillator (warm fundamental + gentle 2nd harmonic)
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2, t);
    osc2.detune.setValueAtTime(1.8, t);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.18;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800 * velocity + 450, t);
    filter.frequency.exponentialRampToValueAtTime(340, t + Math.min(duration, 1.4));

    const env = this.ctx.createGain();
    const peak = 0.095 * velocity;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.018);
    env.gain.exponentialRampToValueAtTime(peak * 0.35, t + duration * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.dryGain);
    env.connect(this.reverbInput);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + duration + 0.05);
    osc2.stop(t + duration + 0.05);
  }

  startPianoLoop() {
    if (!this.ctx || this.schedulerId !== null) return;
    const stepDuration = 0.68; // gentle ~88ms eighth/quarter rubato pulse -> ~64 BPM ballad feel
    this.nextNoteTime = this.ctx.currentTime + 0.12;

    const scheduleAhead = () => {
      if (!this.enabled || !this.ctx) return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.45) {
        const event = PIANO_SEQUENCE[this.stepIndex % PIANO_SEQUENCE.length];
        event.notes.forEach((midi, idx) => {
          // Slight rolled-chord human touch
          const roll = idx * 0.028;
          this.playPianoNote(midi, event.vel, event.dur, this.nextNoteTime + roll);
        });
        this.stepIndex = (this.stepIndex + 1) % PIANO_SEQUENCE.length;
        this.nextNoteTime += stepDuration;
      }
    };

    scheduleAhead();
    this.schedulerId = window.setInterval(scheduleAhead, 180);
  }

  stopPianoLoop() {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  /**
   * Synchronously unlocks Web Audio API inside a user gesture handler (iOS Safari requirement).
   */
  unlock() {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    try {
      const silent = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignore if buffer unlock is unnecessary
    }
  }

  /**
   * Suspends audio cleanly when the tab/phone goes into the background.
   */
  pauseForHidden() {
    this.stopPianoLoop();
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  /**
   * Resumes audio cleanly when the user returns to the foreground tab.
   */
  resumeFromVisible() {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.startPianoLoop();
  }

  async setEnabled(shouldEnable) {
    this.enabled = shouldEnable;
    if (shouldEnable) {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.55, now + 1.1);
      this.startPianoLoop();
    } else {
      this.stopPianoLoop();
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0, now + 0.65);
      }
    }
  }

  updateAtmosphere(windIntensity, nightProgress) {
    this.windIntensity = windIntensity;
    this.nightProgress = nightProgress;
    if (!this.initialized || !this.ctx || !this.enabled) return;

    const now = this.ctx.currentTime;
    const cutoff = 200 + windIntensity * 380;
    const wGain = 0.04 + windIntensity * 0.11;
    this.windFilter.frequency.setTargetAtTime(cutoff, now, 0.25);
    this.windGain.gain.setTargetAtTime(wGain, now, 0.25);
  }

  playBloomChime(seed = 0.5) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const notes = [72, 74, 76, 79, 81, 84];
    const midi = notes[Math.floor(seed * notes.length) % notes.length];
    this.playPianoNote(midi, 0.5, 1.5, this.ctx.currentTime);
  }

  playHeartExplosion() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const arpeggio = [65, 69, 72, 76, 79, 84, 88];
    arpeggio.forEach((midi, i) => {
      this.playPianoNote(midi, 0.56, 2.5, now + i * 0.075);
    });
  }
}

export const audioEngine = new GardenAudioEngine();
