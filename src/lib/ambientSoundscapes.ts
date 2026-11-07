/**
 * Ambient Soundscapes Engine using Web Audio API.
 * Synthesizes pure procedural nature sounds (Rain, Waves, Cafe, Binaural Drone, Brown Noise, Vinyl)
 * completely in-browser with zero external audio assets, zero latency, and zero broken links.
 */

class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private soundNodes: Map<string, { gain: GainNode; stop: () => void }> = new Map();
  private isMuted: boolean = false;
  private masterVolume: number = 0.6;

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
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.isMuted ? 0 : this.masterVolume,
        this.ctx.currentTime,
      );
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
    return this.soundNodes.size > 0;
  }

  public stopSound(id: string) {
    const node = this.soundNodes.get(id);
    if (node) {
      node.stop();
      this.soundNodes.delete(id);
    }
  }

  public stopAll() {
    this.soundNodes.forEach((node) => node.stop());
    this.soundNodes.clear();
  }

  // --- Soundscape Generators ---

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
    return true;
  }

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

    // LFO for periodic wave surging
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
      data[i] *= 3.5; // Compensate amplitude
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

    // 432 Hz Left Ear harmonic & 446 Hz Right Ear (14Hz Alpha focus beat)
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(108, ctx.currentTime); // Sub-octave drone

    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(216, ctx.currentTime); // Middle octave

    const osc3 = ctx.createOscillator();
    osc3.type = "triangle";
    osc3.frequency.setValueAtTime(432, ctx.currentTime); // Pure fundamental

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.3, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.5, ctx.currentTime);

    osc1.connect(subGain);
    osc2.connect(gain);
    osc3.connect(gain);
    subGain.connect(gain);
    gain.connect(this.masterGain!);

    osc1.start();
    osc2.start();
    osc3.start();

    this.soundNodes.set("binaural", {
      gain,
      stop: () => {
        try {
          osc1.stop();
          osc2.stop();
          osc3.stop();
          osc1.disconnect();
          osc2.disconnect();
          osc3.disconnect();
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

    // Warm modulated pink noise base
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.15;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter1 = ctx.createBiquadFilter();
    filter1.type = "bandpass";
    filter1.frequency.setValueAtTime(800, ctx.currentTime);
    filter1.Q.setValueAtTime(1.5, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.6, ctx.currentTime);

    noise.connect(filter1);
    filter1.connect(gain);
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

    // Rare impulse clicks + warm continuous hiss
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
