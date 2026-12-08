// Cinematic Procedural Web Audio Synthesizer for GeoState (Geometric RTS)
// Multi-layered oscillators, resonant filter sweeps, noise transients, master compressor & space echo.
// 100% self-contained with zero external audio file dependencies.

class GeoAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.wetSend = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.lastClashTime = 0;
    this._throttles = new Map();
  }

  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      this.ctx = new AudioContext();

      // Master bus: Gain -> DynamicsCompressor -> Destination (prevents clipping in big battles)
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // Subtle Space Echo bus for cinematic depth on fanfares, orbital blasts & abilities
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.17, this.ctx.currentTime);
      const feedback = this.ctx.createGain();
      feedback.gain.setValueAtTime(0.26, this.ctx.currentTime);
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.setValueAtTime(2200, this.ctx.currentTime);

      this.wetSend = this.ctx.createGain();
      this.wetSend.gain.setValueAtTime(1.0, this.ctx.currentTime);
      this.wetSend.connect(delay);
      delay.connect(echoFilter);
      echoFilter.connect(feedback);
      feedback.connect(delay);
      echoFilter.connect(this.masterGain);

      // Pre-allocate 1.5s white noise buffer for zero-GC explosions & plasma bursts
      const sampleRate = this.ctx.sampleRate || 44100;
      const len = Math.floor(sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _canPlay(key, cooldownMs) {
    const now = Date.now();
    const prev = this._throttles.get(key) || 0;
    if (now - prev < cooldownMs) return false;
    this._throttles.set(key, now);
    return true;
  }

  _routeOutput(node, wet = 0) {
    node.connect(this.masterGain);
    if (wet > 0 && this.wetSend) {
      const sendGain = this.ctx.createGain();
      sendGain.gain.setValueAtTime(wet, this.ctx.currentTime);
      node.connect(sendGain);
      sendGain.connect(this.wetSend);
    }
  }

  /**
   * Play a shaped tone with optional resonant filter sweep and space echo send
   */
  _playTone({
    type = 'sawtooth',
    freqStart = 440,
    freqEnd = null,
    duration = 0.25,
    delay = 0,
    attack = 0.01,
    gain = 0.16,
    detune = 0,
    filterType = null,
    filterFreqStart = 2400,
    filterFreqEnd = null,
    q = 1.5,
    wet = 0
  }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const tEnd = t0 + duration;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    if (detune) osc.detune.setValueAtTime(detune, t0);

    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), tEnd);
    }

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(attack, duration * 0.4));
    amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    if (filterType) {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.setValueAtTime(q, t0);
      filter.frequency.setValueAtTime(Math.max(40, filterFreqStart), t0);
      if (filterFreqEnd !== null) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqEnd), tEnd);
      }
      osc.connect(filter);
      filter.connect(amp);
    } else {
      osc.connect(amp);
    }

    this._routeOutput(amp, wet);
    osc.start(t0);
    osc.stop(tEnd + 0.03);
  }

  /**
   * Play a filtered noise burst (explosions, kinetic sparks, thruster whooshes)
   */
  _playNoise({
    duration = 0.25,
    delay = 0,
    attack = 0.005,
    gain = 0.18,
    filterType = 'lowpass',
    freqStart = 1800,
    freqEnd = 160,
    q = 1.2,
    wet = 0
  }) {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const tEnd = t0 + duration;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, t0);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), tEnd);
    }

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(attack, duration * 0.35));
    amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    src.connect(filter);
    filter.connect(amp);
    this._routeOutput(amp, wet);

    src.start(t0, Math.random() * 0.4, duration + 0.02);
    src.stop(tEnd + 0.03);
  }

  // Dual-layer plasma clash spark (1-for-1 opposing troop cancellation)
  playClash() {
    if (this.muted || !this._canPlay('clash', 42)) return;
    if (!this.init()) return;
    this.lastClashTime = Date.now();

    const pitch = 460 + Math.random() * 220;
    this._playTone({
      type: 'triangle',
      freqStart: pitch,
      freqEnd: 75,
      duration: 0.085,
      attack: 0.004,
      gain: 0.14
    });
    this._playNoise({
      duration: 0.055,
      gain: 0.08,
      filterType: 'bandpass',
      freqStart: 2400 + Math.random() * 1200,
      freqEnd: 900,
      q: 2.2
    });
  }

  // Sector captured: Deep sub-bass thump + shimmering heroic power triad
  playCapture() {
    if (this.muted || !this._canPlay('capture', 60)) return;
    if (!this.init()) return;

    // Impact punch
    this._playTone({
      type: 'sine',
      freqStart: 135,
      freqEnd: 42,
      duration: 0.32,
      attack: 0.008,
      gain: 0.28,
      wet: 0.15
    });
    this._playNoise({
      duration: 0.16,
      gain: 0.11,
      filterType: 'lowpass',
      freqStart: 1600,
      freqEnd: 220,
      wet: 0.2
    });

    // Shimmering A-major synth chord
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      this._playTone({
        type: 'sawtooth',
        freqStart: freq,
        freqEnd: freq * 1.005,
        duration: 0.52,
        delay: idx * 0.045,
        attack: 0.015,
        gain: 0.095,
        detune: idx % 2 === 0 ? -7 : 7,
        filterType: 'lowpass',
        filterFreqStart: 3200,
        filterFreqEnd: 900,
        q: 1.8,
        wet: 0.32
      });
    });
  }

  // Troop dispatch: Sci-fi thruster warp whoosh
  playLaunch() {
    if (this.muted || !this._canPlay('launch', 55)) return;
    if (!this.init()) return;

    this._playTone({
      type: 'triangle',
      freqStart: 150,
      freqEnd: 460,
      duration: 0.16,
      attack: 0.01,
      gain: 0.12,
      wet: 0.12
    });
    this._playNoise({
      duration: 0.17,
      gain: 0.09,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 2200,
      q: 2.0,
      wet: 0.15
    });
  }

  // Upgrade unlocked: Crystalline hologram arpeggio with stereo detune
  playUpgrade() {
    if (this.muted) return;
    if (!this.init()) return;

    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((freq, idx) => {
      const delay = idx * 0.055;
      [-6, 6].forEach(detune => {
        this._playTone({
          type: 'triangle',
          freqStart: freq,
          duration: 0.34,
          delay,
          attack: 0.012,
          gain: 0.085,
          detune,
          filterType: 'lowpass',
          filterFreqStart: 3600,
          filterFreqEnd: 1100,
          wet: 0.35
        });
      });
    });
  }

  // Blitz Overdrive: Reactor turbine surge + sweeping supersaw
  playBlitz() {
    if (this.muted) return;
    if (!this.init()) return;

    // Sub turbine windup
    this._playTone({
      type: 'sine',
      freqStart: 75,
      freqEnd: 220,
      duration: 0.5,
      attack: 0.02,
      gain: 0.24
    });
    // Detuned supersaw sweep
    [-12, 0, 12].forEach(detune => {
      this._playTone({
        type: 'sawtooth',
        freqStart: 140,
        freqEnd: 580,
        duration: 0.52,
        attack: 0.02,
        gain: 0.09,
        detune,
        filterType: 'lowpass',
        filterFreqStart: 280,
        filterFreqEnd: 4200,
        q: 2.6,
        wet: 0.28
      });
    });
    this._playNoise({
      duration: 0.45,
      gain: 0.12,
      filterType: 'bandpass',
      freqStart: 600,
      freqEnd: 3500,
      q: 1.5,
      wet: 0.2
    });
  }

  // EMP Lockdown: Heavy cyber power-down + electric arc crackle
  playEmp() {
    if (this.muted) return;
    if (!this.init()) return;

    this._playTone({
      type: 'sawtooth',
      freqStart: 620,
      freqEnd: 42,
      duration: 0.48,
      attack: 0.008,
      gain: 0.18,
      filterType: 'lowpass',
      filterFreqStart: 3400,
      filterFreqEnd: 180,
      q: 3.5,
      wet: 0.3
    });
    this._playTone({
      type: 'square',
      freqStart: 310,
      freqEnd: 28,
      duration: 0.44,
      detune: -18,
      gain: 0.10,
      wet: 0.25
    });
    this._playNoise({
      duration: 0.28,
      gain: 0.16,
      filterType: 'bandpass',
      freqStart: 2800,
      freqEnd: 320,
      q: 3.0,
      wet: 0.25
    });
  }

  // Quantum Vortex: Deep gravitational singularity swell
  playVortex() {
    if (this.muted) return;
    if (!this.init()) return;

    this._playTone({
      type: 'sine',
      freqStart: 65,
      freqEnd: 210,
      duration: 0.32,
      attack: 0.03,
      gain: 0.24,
      wet: 0.3
    });
    this._playTone({
      type: 'sine',
      freqStart: 210,
      freqEnd: 36,
      duration: 0.55,
      delay: 0.24,
      attack: 0.02,
      gain: 0.26,
      wet: 0.35
    });
    this._playNoise({
      duration: 0.65,
      gain: 0.14,
      filterType: 'bandpass',
      freqStart: 180,
      freqEnd: 1100,
      q: 4.5,
      wet: 0.35
    });
  }

  // Unit swallowed by vortex
  playVortexSwallow() {
    if (this.muted || !this._canPlay('vortexSwallow', 55)) return;
    if (!this.init()) return;

    this._playTone({
      type: 'triangle',
      freqStart: 360,
      freqEnd: 46,
      duration: 0.11,
      gain: 0.11,
      filterType: 'lowpass',
      filterFreqStart: 1600,
      filterFreqEnd: 200,
      wet: 0.15
    });
  }

  // Orbital Strike lock-on klaxon siren
  playOrbitalTarget() {
    if (this.muted) return;
    if (!this.init()) return;

    [0, 0.28].forEach(offset => {
      this._playTone({
        type: 'sawtooth',
        freqStart: 780,
        freqEnd: 540,
        duration: 0.24,
        delay: offset,
        attack: 0.01,
        gain: 0.14,
        filterType: 'bandpass',
        filterFreqStart: 1800,
        filterFreqEnd: 900,
        q: 2.2,
        wet: 0.35
      });
      this._playTone({
        type: 'sine',
        freqStart: 195,
        freqEnd: 135,
        duration: 0.24,
        delay: offset,
        gain: 0.16
      });
    });
  }

  // Orbital Strike: Massive 3-layer kinetic cannon detonation
  playOrbitalBlast() {
    if (this.muted) return;
    if (!this.init()) return;

    // 1. Chest-thumping sub-bass shockwave
    this._playTone({
      type: 'sine',
      freqStart: 120,
      freqEnd: 24,
      duration: 0.95,
      attack: 0.005,
      gain: 0.42,
      wet: 0.25
    });
    // 2. Screaming orbital plasma discharge
    this._playTone({
      type: 'sawtooth',
      freqStart: 920,
      freqEnd: 38,
      duration: 0.55,
      attack: 0.005,
      gain: 0.20,
      filterType: 'lowpass',
      filterFreqStart: 3800,
      filterFreqEnd: 140,
      q: 2.5,
      wet: 0.4
    });
    // 3. Rolling thunder explosion tail
    this._playNoise({
      duration: 1.05,
      gain: 0.34,
      filterType: 'lowpass',
      freqStart: 2800,
      freqEnd: 110,
      q: 1.1,
      wet: 0.42
    });
  }

  // Hellfire Barrage activation siren + rocket ignition
  playFireRainStart() {
    if (this.muted) return;
    if (!this.init()) return;

    [-10, 10].forEach(detune => {
      this._playTone({
        type: 'sawtooth',
        freqStart: 210,
        freqEnd: 940,
        duration: 0.42,
        attack: 0.02,
        gain: 0.13,
        detune,
        filterType: 'lowpass',
        filterFreqStart: 700,
        filterFreqEnd: 3800,
        q: 2.0,
        wet: 0.32
      });
    });
    this._playNoise({
      duration: 0.65,
      delay: 0.1,
      gain: 0.22,
      filterType: 'bandpass',
      freqStart: 500,
      freqEnd: 1900,
      q: 1.3,
      wet: 0.28
    });
  }

  // Fire missile impact detonation (throttled)
  playFireMissileHit() {
    if (this.muted || !this._canPlay('fireMissile', 80)) return;
    if (!this.init()) return;
    this._lastFireMissileSound = Date.now();

    this._playTone({
      type: 'sine',
      freqStart: 145,
      freqEnd: 36,
      duration: 0.2,
      attack: 0.004,
      gain: 0.22
    });
    this._playNoise({
      duration: 0.18,
      gain: 0.18,
      filterType: 'lowpass',
      freqStart: 1900,
      freqEnd: 180,
      wet: 0.2
    });
  }

  // Kinetic Wall built: Heavy magnetic hydraulic lock
  playWallBuild() {
    if (this.muted || !this._canPlay('wallBuild', 80)) return;
    if (!this.init()) return;

    this._playTone({
      type: 'sine',
      freqStart: 110,
      freqEnd: 55,
      duration: 0.18,
      attack: 0.005,
      gain: 0.24
    });
    this._playTone({
      type: 'triangle',
      freqStart: 320,
      freqEnd: 640,
      duration: 0.22,
      delay: 0.04,
      gain: 0.13,
      wet: 0.22
    });
  }

  // Kinetic Wall absorbing hits
  playWallHit() {
    if (this.muted || !this._canPlay('wallHit', 75)) return;
    if (!this.init()) return;

    this._playTone({
      type: 'triangle',
      freqStart: 520 + Math.random() * 160,
      freqEnd: 220,
      duration: 0.07,
      gain: 0.10
    });
  }

  // Kinetic Wall shattered
  playWallBreach() {
    if (this.muted || !this._canPlay('wallBreach', 120)) return;
    if (!this.init()) return;

    this._playTone({
      type: 'sawtooth',
      freqStart: 190,
      freqEnd: 38,
      duration: 0.42,
      gain: 0.24,
      filterType: 'lowpass',
      filterFreqStart: 1800,
      filterFreqEnd: 140,
      wet: 0.3
    });
    this._playNoise({
      duration: 0.36,
      gain: 0.24,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 300,
      q: 2.0,
      wet: 0.3
    });
  }

  // Force Field 10s barrier cast
  playShieldCast() {
    if (this.muted) return;
    if (!this.init()) return;

    [220, 330, 440].forEach((freq, i) => {
      this._playTone({
        type: 'sine',
        freqStart: freq * 0.75,
        freqEnd: freq * 1.25,
        duration: 0.45,
        delay: i * 0.04,
        attack: 0.03,
        gain: 0.12,
        wet: 0.35
      });
    });
  }

  // Force Field deflecting enemy troop
  playShieldDeflect() {
    if (this.muted || !this._canPlay('shieldDeflect', 65)) return;
    if (!this.init()) return;

    this._playTone({
      type: 'sine',
      freqStart: 880 + Math.random() * 240,
      freqEnd: 1320,
      duration: 0.1,
      gain: 0.09,
      wet: 0.22
    });
  }

  // Commander eliminated / Rogue Phantom glitch activation
  playEliminated() {
    if (this.muted || !this._canPlay('eliminated', 180)) return;
    if (!this.init()) return;

    this._playTone({
      type: 'sawtooth',
      freqStart: 320,
      freqEnd: 48,
      duration: 0.65,
      gain: 0.20,
      filterType: 'lowpass',
      filterFreqStart: 2200,
      filterFreqEnd: 140,
      q: 3.0,
      wet: 0.35
    });
    this._playNoise({
      duration: 0.35,
      gain: 0.15,
      filterType: 'bandpass',
      freqStart: 1800,
      freqEnd: 240,
      q: 2.5,
      wet: 0.25
    });
  }

  // King of the Hill: Royal Quantum Core Fanfare
  playHillCaptured() {
    if (this.muted) return;
    if (!this.init()) return;

    this._playTone({
      type: 'sine',
      freqStart: 110,
      freqEnd: 38,
      duration: 0.45,
      gain: 0.30,
      wet: 0.2
    });

    const notes = [329.63, 440.00, 554.37, 659.25, 880.00];
    notes.forEach((freq, idx) => {
      const delay = idx * 0.075;
      [-7, 7].forEach(detune => {
        this._playTone({
          type: 'sawtooth',
          freqStart: freq,
          duration: 0.65,
          delay,
          attack: 0.02,
          gain: 0.085,
          detune,
          filterType: 'lowpass',
          filterFreqStart: 3000,
          filterFreqEnd: 850,
          q: 1.4,
          wet: 0.38
        });
      });
    });
  }

  // King of the Hill: Critical 80+ Point Countdown Warning
  playHillWarning() {
    if (this.muted) return;
    if (!this.init()) return;

    [0, 0.18].forEach(delay => {
      this._playTone({
        type: 'sawtooth',
        freqStart: 740,
        freqEnd: 920,
        duration: 0.14,
        delay,
        gain: 0.14,
        filterType: 'lowpass',
        filterFreqStart: 2600,
        filterFreqEnd: 1200,
        wet: 0.25
      });
    });
  }

  // Victory Finale: Grand Layered Synth Fanfare
  playVictory() {
    if (this.muted) return;
    if (!this.init()) return;

    // Deep victory boom
    this._playTone({
      type: 'sine',
      freqStart: 130,
      freqEnd: 40,
      duration: 0.6,
      gain: 0.32,
      wet: 0.25
    });

    const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const delay = idx * 0.105;
      [-8, 8].forEach(detune => {
        this._playTone({
          type: 'sawtooth',
          freqStart: freq,
          duration: 0.85,
          delay,
          attack: 0.02,
          gain: 0.085,
          detune,
          filterType: 'lowpass',
          filterFreqStart: 3400,
          filterFreqEnd: 950,
          q: 1.3,
          wet: 0.42
        });
      });
    });
  }
}

window.geoAudio = new GeoAudio();
