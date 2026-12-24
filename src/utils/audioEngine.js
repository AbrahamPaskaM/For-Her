/**
 * Garden Audio Engine — Plays background track (/audio/about-you.mp3) with smooth
 * fades, iOS Safari gesture unlock, tab visibility pause/resume, and subtle Web Audio
 * interactive chimes / soft winter breeze. Falls back to built-in piano if MP3 fails.
 */

export const MUSIC_TRACKS = [
  { id: 'about-you', title: 'About You', artist: 'The 1975', src: '/audio/about-you.mp3' },
  { id: 'coming-up-roses', title: 'Coming Up Roses', artist: 'Harry Styles', src: '/audio/coming-up-roses.mp3' },
];
const DEFAULT_SLIDER_VOLUME = 0.45;
// Mastered tracks sound very loud at linear low percentages; cap & shape perceptually.
const MAX_MUSIC_GAIN = 0.45;

function sliderToGain(sliderVal) {
  const s = Math.min(1, Math.max(0, Number(sliderVal) || 0));
  if (s <= 0) return 0;
  return Math.pow(s, 2.2) * MAX_MUSIC_GAIN;
}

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
    this.ambientWindEnabled = true;
    this.bellSfxEnabled = true;
    this.initialized = false;
    this.windIntensity = 0.46;
    this.nightProgress = 0.85;
    this.schedulerId = null;
    this.stepIndex = 0;
    this.nextNoteTime = 0;

    // HTML5 Audio background playlist state
    this.music = null;
    this.musicFailed = false;
    this.musicFadeRaf = null;
    this.musicTargetVol = 0;
    this.musicVolume = DEFAULT_SLIDER_VOLUME;
    this.trackIndex = 0;
    this.trackListeners = new Set();
  }

  onTrackChange(listener) {
    this.trackListeners.add(listener);
    return () => this.trackListeners.delete(listener);
  }

  emitTrackChange() {
    this.trackListeners.forEach((cb) => cb(this.trackIndex));
  }

  getTrackIndex() {
    return this.trackIndex;
  }

  selectTrack(index, autoPlay = true) {
    const nextIdx = ((index % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    this.trackIndex = nextIdx;
    this.musicFailed = false;
    this.initMusic();
    if (this.music) {
      this.music.src = MUSIC_TRACKS[nextIdx].src;
      this.music.currentTime = 0;
      this.music.load();
      if (autoPlay && this.enabled) {
        this.music.volume = 0;
        this.music.play().then(() => {
          this.fadeMusicTo(this.getMusicGain(), 900);
        }).catch(() => {});
      }
    }
    this.emitTrackChange();
  }

  nextTrack() {
    this.selectTrack(this.trackIndex + 1, this.enabled);
  }

  prevTrack() {
    this.selectTrack(this.trackIndex - 1, this.enabled);
  }

  getMusicGain() {
    return sliderToGain(this.musicVolume);
  }

  setVolume(vol) {
    const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
    this.musicVolume = clamped;
    if (this.musicFadeRaf !== null) {
      cancelAnimationFrame(this.musicFadeRaf);
      this.musicFadeRaf = null;
    }
    if (this.music && this.enabled) {
      this.music.volume = sliderToGain(clamped);
    }
    if (this.ctx && this.masterGain && this.enabled) {
      const now = this.ctx.currentTime;
      const base = this.musicFailed ? 0.45 : 0.16;
      const scaled = base * Math.pow(clamped / Math.max(0.01, DEFAULT_SLIDER_VOLUME), 1.4);
      this.masterGain.gain.setTargetAtTime(Math.min(0.65, scaled), now, 0.05);
    }
  }

  initMusic() {
    if (this.music || this.musicFailed || typeof window === 'undefined') return;
    try {
      const audio = new Audio(MUSIC_TRACKS[this.trackIndex].src);
      audio.loop = false;
      audio.preload = 'auto';
      audio.volume = 0;
      audio.playsInline = true;
      audio.addEventListener('ended', () => {
        if (this.enabled) {
          this.nextTrack();
        }
      });
      audio.addEventListener('error', () => {
        this.musicFailed = true;
        // Fall back smoothly to procedural piano if track fails to load
        if (this.enabled) {
          this.init();
          this.startPianoLoop();
        }
      });
      this.music = audio;
    } catch {
      this.musicFailed = true;
    }
  }

  fadeMusicTo(target, durationMs = 900, onDone = null) {
    if (!this.music) return;
    if (this.musicFadeRaf !== null) {
      cancelAnimationFrame(this.musicFadeRaf);
      this.musicFadeRaf = null;
    }
    this.musicTargetVol = target;
    const startVol = this.music.volume;
    const startTime = performance.now();

    const step = (now) => {
      if (!this.music) return;
      const p = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      const eased = 1 - Math.pow(1 - p, 2);
      this.music.volume = Math.min(1, Math.max(0, startVol + (target - startVol) * eased));
      if (p < 1) {
        this.musicFadeRaf = requestAnimationFrame(step);
      } else {
        this.musicFadeRaf = null;
        onDone?.();
      }
    };

    this.musicFadeRaf = requestAnimationFrame(step);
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
   * Synchronously unlocks Web Audio API & HTML5 Audio inside a user gesture handler (iOS Safari requirement).
   */
  unlock() {
    this.init();
    this.initMusic();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    try {
      if (this.ctx) {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      }
    } catch {
      // Ignore if buffer unlock is unnecessary
    }
    if (this.music && !this.musicFailed && this.music.paused) {
      this.music.play().catch(() => {});
    }
  }

  /**
   * Suspends audio cleanly when the tab/phone goes into the background.
   */
  pauseForHidden() {
    this.stopPianoLoop();
    if (this.musicFadeRaf !== null) {
      cancelAnimationFrame(this.musicFadeRaf);
      this.musicFadeRaf = null;
    }
    if (this.music && !this.music.paused) {
      this.music.pause();
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  /**
   * Resumes audio cleanly when the user returns to the foreground tab.
   */
  resumeFromVisible() {
    if (!this.enabled) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.music && !this.musicFailed) {
      this.music.play().catch(() => {});
      this.fadeMusicTo(this.getMusicGain(), 600);
    } else if (this.ctx) {
      this.startPianoLoop();
    }
  }

  async setEnabled(shouldEnable) {
    this.enabled = shouldEnable;
    if (shouldEnable) {
      this.init();
      this.initMusic();
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        // Keep Web Audio chimes/breeze subtle beneath the MP3 song
        this.masterGain.gain.linearRampToValueAtTime(this.musicFailed ? 0.45 : 0.16, now + 0.9);
      }

      if (this.music && !this.musicFailed) {
        this.stopPianoLoop();
        try {
          if (this.music.paused) {
            await this.music.play();
          }
          this.fadeMusicTo(this.getMusicGain(), 1200);
        } catch {
          // If MP3 playback is rejected, fall back cleanly to procedural piano
          if (this.ctx) this.startPianoLoop();
        }
      } else if (this.ctx) {
        this.startPianoLoop();
      }
    } else {
      this.stopPianoLoop();
      if (this.music && !this.music.paused) {
        this.fadeMusicTo(0, 600, () => {
          if (!this.enabled && this.music) {
            this.music.pause();
          }
        });
      }
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0, now + 0.55);
      }
    }
  }

  setAmbientWindEnabled(enabled) {
    this.ambientWindEnabled = Boolean(enabled);
    if (this.initialized && this.ctx && this.windGain) {
      const now = this.ctx.currentTime;
      const target = this.ambientWindEnabled && this.enabled ? 0.04 + this.windIntensity * 0.1 : 0;
      this.windGain.gain.setTargetAtTime(target, now, 0.25);
    }
  }

  setBellSfxEnabled(enabled) {
    this.bellSfxEnabled = Boolean(enabled);
  }

  /**
   * Subtle crystalline winter bell chime (used on gift opening, wish submission, secret star).
   */
  playBellChime(baseMidi = 84) {
    if (!this.bellSfxEnabled || !this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [baseMidi, baseMidi + 4, baseMidi + 7].forEach((midi, idx) => {
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.08, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      osc.connect(env);
      env.connect(this.reverbInput || this.masterGain);
      env.connect(this.dryGain || this.masterGain);
      osc.start(t);
      osc.stop(t + 1.55);
    });
  }

  updateAtmosphere(windIntensity, nightProgress) {
    this.windIntensity = windIntensity;
    this.nightProgress = nightProgress;
    if (!this.initialized || !this.ctx || !this.enabled) return;

    const now = this.ctx.currentTime;
    const cutoff = 200 + windIntensity * 380;
    const wGain = this.ambientWindEnabled ? 0.04 + windIntensity * 0.1 : 0;
    this.windFilter.frequency.setTargetAtTime(cutoff, now, 0.25);
    this.windGain.gain.setTargetAtTime(wGain, now, 0.25);
  }

  playBloomChime(seed = 0.5) {
    if (!this.bellSfxEnabled || !this.enabled || !this.ctx || !this.masterGain) return;
    const notes = [72, 74, 76, 79, 81, 84];
    const midi = notes[Math.floor(seed * notes.length) % notes.length];
    this.playPianoNote(midi, 0.45, 1.35, this.ctx.currentTime);
  }

  playHeartExplosion() {
    if (!this.bellSfxEnabled || !this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const arpeggio = [65, 69, 72, 76, 79, 84, 88];
    arpeggio.forEach((midi, i) => {
      this.playPianoNote(midi, 0.5, 2.2, now + i * 0.075);
    });
  }
}

export const audioEngine = new GardenAudioEngine();
