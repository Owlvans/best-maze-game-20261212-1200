// Synthesised sound: no audio files, everything is oscillators and noise.
export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientNodes = null;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbientPad();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  startAmbientPad() {
    // Two detuned low sines through a slow-breathing filter: cave air.
    const ctx = this.ctx;
    const gain = ctx.createGain(); gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 320;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 140;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
    for (const freq of [73.4, 110.2, 146.8]) {
      const osc = ctx.createOscillator(); osc.type = "sine"; osc.frequency.value = freq;
      osc.connect(filter); osc.start();
    }
    filter.connect(gain); gain.connect(this.master);
    lfo.start();
    this.ambientNodes = { gain, filter };
  }

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol || 0.18, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, vol, filterFreq) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = filterFreq || 900;
    const gain = ctx.createGain(); gain.gain.value = vol || 0.2;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
  }

  footstep() { this.noiseBurst(0.06, 0.05, 420); }
  pickupEmber() { this.tone(880, 0.16, "sine", 0.16, 1320); this.tone(1760, 0.22, "sine", 0.07, null, 0.05); }
  pickupKey() { this.tone(1174, 0.14, "triangle", 0.2); this.tone(1568, 0.24, "triangle", 0.2, null, 0.09); }
  doorOpens() { this.noiseBurst(0.5, 0.22, 240); this.tone(98, 0.55, "sawtooth", 0.08, 65); this.tone(784, 0.3, "triangle", 0.14, null, 0.28); }
  doorLocked() { this.tone(196, 0.12, "square", 0.08); this.tone(185, 0.16, "square", 0.08, null, 0.1); }
  trapSprings() { this.noiseBurst(0.18, 0.3, 2400); this.tone(320, 0.25, "sawtooth", 0.16, 90); }
  wispTouches() { this.tone(1244, 0.4, "sine", 0.2, 466); this.noiseBurst(0.3, 0.12, 1800); }
  chalkMark() { this.noiseBurst(0.09, 0.1, 3200); }
  levelComplete() {
    for (const [i, f] of [523, 659, 784, 1046].entries()) this.tone(f, 0.5, "triangle", 0.2, null, i * 0.13);
    this.tone(1568, 0.9, "sine", 0.14, null, 0.55);
  }
  gameOver() { this.tone(392, 0.7, "triangle", 0.2, 196); this.tone(196, 1.1, "sine", 0.2, 98, 0.4); }
  uiClick() { this.tone(660, 0.08, "triangle", 0.12); }
}
