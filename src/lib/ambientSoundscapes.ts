/**
 * Ambient Soundscapes Engine using Web Audio API.
 * Synthesizes pure procedural nature sounds (Rain, Library, White Noise, Waves, Cafe, Binaural Drone, Brown Noise, Vinyl)
 * completely in-browser with zero external audio assets, zero latency, and zero broken links.
 * Also supports custom user-supplied royalty-free audio files with continuous looping and master volume control.
 */

class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private soundNodes: Map<string, { gain: GainNode; stop: () => void }> = new Map();
  private customAudioEl: HTMLAudioElement | null = null;
  private isMuted: boolean = false;
  private masterVolume: number = 0.6;
  private activePreset: "rain" | "library" | "white_noise" | null = null;

  private initContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(
        this.isMuted ? 0 : this.masterVolume,
        this.ctx.currentTime,
      );
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.isMuted ? 0 : this.masterVolume,
        this.ctx.currentTime,
      );
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = this.isMuted ? 0 : this.masterVolume;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.isMuted ? 0 : this.masterVolume,
        this.ctx.currentTime,
      );
    }
    if (this.customAudioEl) {
      this.customAudioEl.muted = muted;
    }
  }

  public setSoundVolume(id: string, vol: number) {
    const node = this.soundNodes.get(id);
    if (node && this.ctx) {
      node.gain.gain.setValueAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime);
    }
  }

  public isPlaying(id: string): boolean {
    return this.soundNodes.has(id);
  }

  public anyPlaying(): boolean {
    return this.soundNodes.size > 0 || Boolean(this.customAudioEl && !this.customAudioEl.paused);
  }

  public getActivePreset(): "rain" | "library" | "white_noise" | null {
    return this.activePreset;
  }

  public stopSound(id: string) {
    const node = this.soundNodes.get(id);
    if (node) {
      node.stop();
      this.soundNodes.delete(id);
    }
    if (this.activePreset === id) {
      this.activePreset = null;
    }
  }

  public stopAll() {
    this.soundNodes.forEach((node) => node.stop());
    this.soundNodes.clear();
    this.stopCustomAudio();
    this.activePreset = null;
  }

  // --- Soundscape Generators ---

  /**
   * 1. Rain Focus Sound (Soft low-pass pink noise with organic drops)
   */
  public toggleRain(volume = 0.5): boolean {
    if (this.soundNodes.has("rain")) {
      this.stopSound("rain");
      return false;
    }

    const ctx = this.initContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Pink noise generation for rain
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1000, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start();

    this.soundNodes.set("rain", {
      gain,
      stop: () => {
        try {
          noise.stop();
          noise.disconnect();
        } catch {
          // ignore
        }
      },
    });
    this.activePreset = "rain";
    return true;
  }

  /**
   * 2. Academic Library Focus Sound (Gentle ambient acoustic hush, subtle wooden warmth, soft page turns)
   */
  public toggleLibrary(volume = 0.5): boolean {
    if (this.soundNodes.has("library")) {
      this.stopSound("library");
      return false;
    }

    const ctx = this.initContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Warm filtered brown noise for quiet room presence
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Occasional faint page turn flutter
      const rustle = Math.random() < 0.001 ? (Math.random() * 2 - 1) * 0.3 : 0;
      data[i] = (lastOut + 0.012 * white) / 1.012 + rustle;
      lastOut = data[i];
      data[i] *= 1.8;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(320, ctx.currentTime);
    filter.Q.setValueAtTime(0.7, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.65, ctx.currentTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start();

    this.soundNodes.set("library", {
      gain,
      stop: () => {
        try {
          noise.stop();
          noise.disconnect();
        } catch {
          // ignore
        }
      },
    });
    this.activePreset = "library";
    return true;
  }

  /**
   * 3. White Noise Focus Sound (Pure full-spectrum gentle static for concentration)
   */
  public toggleWhiteNoise(volume = 0.5): boolean {
    if (this.soundNodes.has("white_noise")) {
      this.stopSound("white_noise");
      return false;
    }

    const ctx = this.initContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.22;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(3400, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.45, ctx.currentTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start();

    this.soundNodes.set("white_noise", {
      gain,
      stop: () => {
        try {
          noise.stop();
          noise.disconnect();
        } catch {
          // ignore
        }
      },
    });
    this.activePreset = "white_noise";
    return true;
  }

  /**
   * Play or toggle one of the 3 primary focus sound presets: 'rain' | 'library' | 'white_noise'
   */
  public playPreset(preset: "rain" | "library" | "white_noise", volume = 0.5): boolean {
    // If the requested preset is already playing, toggle it off
    if (this.soundNodes.has(preset)) {
      this.stopSound(preset);
      return false;
    }

    // Stop other active presets
    ["rain", "library", "white_noise"].forEach((p) => {
      if (this.soundNodes.has(p)) this.stopSound(p);
    });

    if (preset === "rain") return this.toggleRain(volume);
    if (preset === "library") return this.toggleLibrary(volume);
    if (preset === "white_noise") return this.toggleWhiteNoise(volume);
    return false;
  }

  /**
   * User-supplied royalty-free audio file support
   */
  public playCustomAudio(url: string, volume = 0.6) {
    this.stopCustomAudio();
    if (!url) return;

    try {
      const audio = new Audio(url);
      audio.loop = true;
      audio.crossOrigin = "anonymous";
      audio.volume = this.isMuted ? 0 : volume * this.masterVolume;
      audio.play().catch((err) => {
        console.warn("[SoundscapeEngine] Custom audio play error:", err);
      });
      this.customAudioEl = audio;
    } catch (err) {
      console.warn("[SoundscapeEngine] Could not load audio:", err);
    }
  }

  public stopCustomAudio() {
    if (this.customAudioEl) {
      try {
        this.customAudioEl.pause();
        this.customAudioEl.src = "";
      } catch {
        // ignore
      }
      this.customAudioEl = null;
    }
  }

  // Legacy sounds (waves, brown, binaural, cafe, vinyl)
  public toggleWaves(volume = 0.5): boolean {
    if (this.soundNodes.has("waves")) {
      this.stopSound("waves");
      return false;
    }

    const ctx = this.initContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(450, ctx.currentTime);
    filter.Q.setValueAtTime(1.2, ctx.currentTime);

    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(0.12, ctx.currentTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(320, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.8, ctx.currentTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start();

    this.soundNodes.set("waves", {
      gain,
      stop: () => {
        try {
          noise.stop();
          lfo.stop();
          noise.disconnect();
          lfo.disconnect();
        } catch {
          // ignore
        }
      },
    });
    return true;
  }

  public toggleBrownNoise(volume = 0.5): boolean {
    if (this.soundNodes.has("brown")) {
      this.stopSound("brown");
      return false;
    }

    const ctx = this.initContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(600, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.7, ctx.currentTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start();

    this.soundNodes.set("brown", {
      gain,
      stop: () => {
        try {
          noise.stop();
          noise.disconnect();
        } catch {
          // ignore
        }
      },
    });
    return true;
  }

  public toggleBinauralDrone(volume = 0.4): boolean {
    if (this.soundNodes.has("binaural")) {
      this.stopSound("binaural");
      return false;
    }

    const ctx = this.initContext();
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();

    oscL.type = "sine";
    oscR.type = "sine";
    oscL.frequency.setValueAtTime(432, ctx.currentTime);
    oscR.frequency.setValueAtTime(442, ctx.currentTime);

    const merger = ctx.createChannelMerger(2);
    oscL.connect(merger, 0, 0);
    oscR.connect(merger, 0, 1);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.35, ctx.currentTime);

    merger.connect(gain);
    gain.connect(this.masterGain!);

    oscL.start();
    oscR.start();

    this.soundNodes.set("binaural", {
      gain,
      stop: () => {
        try {
          oscL.stop();
          oscR.stop();
          oscL.disconnect();
          oscR.disconnect();
        } catch {
          // ignore
        }
      },
    });
    return true;
  }

  public toggleCafe(volume = 0.45): boolean {
    if (this.soundNodes.has("cafe")) {
      this.stopSound("cafe");
      return false;
    }

    const ctx = this.initContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      const chatter = Math.random() < 0.05 ? (Math.random() * 2 - 1) * 0.4 : 0;
      data[i] = (Math.random() * 2 - 1) * 0.05 + chatter;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(800, ctx.currentTime);
    filter.Q.setValueAtTime(2.0, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.5, ctx.currentTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start();

    this.soundNodes.set("cafe", {
      gain,
      stop: () => {
        try {
          noise.stop();
          noise.disconnect();
        } catch {
          // ignore
        }
      },
    });
    return true;
  }

  public toggleVinyl(volume = 0.4): boolean {
    if (this.soundNodes.has("vinyl")) {
      this.stopSound("vinyl");
      return false;
    }

    const ctx = this.initContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      const click = Math.random() < 0.003 ? (Math.random() * 2 - 1) * 0.8 : 0;
      data[i] = (Math.random() * 2 - 1) * 0.03 + click;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(1200, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.5, ctx.currentTime);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start();

    this.soundNodes.set("vinyl", {
      gain,
      stop: () => {
        try {
          noise.stop();
          noise.disconnect();
        } catch {
          // ignore
        }
      },
    });
    return true;
  }
}

export const soundscapes = new SoundscapeEngine();
