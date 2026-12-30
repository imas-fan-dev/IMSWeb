/**
 * 零音频资源的 Web Audio 合成器：音效 + 极轻量的舞台背景音乐。
 * 不请求任何外部文件，遵守浏览器自动播放策略：首次用户手势后才会真正出声。
 */
export class AudioDirector {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicWanted = false;
    this.musicPaused = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.noiseBuffer = null;
  }

  get supported() {
    return typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
  }

  ensureCtx() {
    if (!this.supported) return null;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0001;
      this.musicGain.connect(this.master);
    }
    return this.ctx;
  }

  /** 在用户手势里调用：创建 / 恢复 AudioContext，并按需启动背景音乐。 */
  async unlock() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        /* 某些浏览器需要更明确的用户手势，下一次输入会再尝试 */
      }
    }
    if (ctx.state === 'running' && this.musicWanted && !this.musicPaused) this._startMusic();
  }

  setMusicWanted(wanted) {
    this.musicWanted = wanted;
    if (wanted) {
      if (!this.musicPaused) this._startMusic();
    } else {
      this._stopMusic();
    }
  }

  setMusicPaused(paused) {
    this.musicPaused = paused;
    if (paused) this._stopMusic();
    else if (this.musicWanted) this._startMusic();
  }

  _startMusic() {
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running' || this.musicTimer) return;
    this.musicGain.gain.cancelScheduledValues(ctx.currentTime);
    this.musicGain.gain.setTargetAtTime(0.24, ctx.currentTime, 0.25);
    this.musicTimer = window.setInterval(() => this._musicTick(), 260);
    this._musicTick();
  }

  _stopMusic() {
    if (this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
    }
  }

  _musicTick() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.musicGain) return;
    const t = ctx.currentTime + 0.04;
    const step = this.musicStep;
    this.musicStep += 1;
    const melody = [
      523.25, 659.25, 783.99, 880, 1046.5, 880, 783.99, 659.25,
      587.33, 698.46, 880, 1046.5, 987.77, 783.99, 659.25, 587.33,
    ];
    const roots = [130.81, 110, 146.83, 98];
    if (step % 2 === 0 || step % 8 === 5) {
      const gain = step % 8 === 0 ? 0.07 : 0.045;
      this._musicNote(melody[step % melody.length], t, 0.42, 'triangle', gain);
    }
    if (step % 8 === 0) {
      const root = roots[Math.floor(step / 8) % roots.length];
      this._musicNote(root, t, 2.15, 'sine', 0.08);
      this._musicNote(root * 2, t, 1.8, 'sine', 0.025);
    }
    if (step % 16 === 8) {
      this._musicNote(1046.5, t + 0.13, 0.6, 'sine', 0.022);
      this._musicNote(1318.51, t + 0.26, 0.6, 'sine', 0.018);
    }
  }

  _musicNote(freq, start, dur, type, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(start);
    osc.stop(start + dur + 0.06);
  }

  _tone(freq, { type = 'sine', dur = 0.12, gain = 0.08, slide = null, delay = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(0.025, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  _noise(dur, { gain = 0.07, freq = 600, q = 0.8, type = 'bandpass', delay = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 0.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  play(name, data = {}) {
    if (!this.settings.sfx) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;
    switch (name) {
      case 'select':
        this._tone(620, { dur: 0.07, gain: 0.065 });
        this._tone(880, { dur: 0.06, gain: 0.035, delay: 0.04 });
        break;
      case 'deselect':
        this._tone(520, { dur: 0.06, gain: 0.04 });
        break;
      case 'swap':
        this._tone(340, { type: 'triangle', dur: 0.14, gain: 0.075, slide: 560 });
        break;
      case 'invalid':
        this._tone(210, { type: 'sawtooth', dur: 0.13, gain: 0.032, slide: 150 });
        this._tone(175, { type: 'triangle', dur: 0.16, gain: 0.052, slide: 118, delay: 0.09 });
        break;
      case 'match': {
        const combo = data.combo || 1;
        const shift = 2 ** (Math.min(5, combo - 1) / 12);
        const notes = [523.25, 659.25, 783.99, 1046.5];
        const count = combo > 1 ? 4 : 3;
        for (let i = 0; i < count; i += 1) {
          this._tone(notes[i] * shift, {
            type: 'triangle',
            dur: 0.22,
            gain: 0.07 - i * 0.01,
            delay: i * 0.055,
          });
        }
        break;
      }
      case 'line':
        this._tone(1400, { type: 'triangle', dur: 0.22, gain: 0.06, slide: 420 });
        this._tone(700, { dur: 0.25, gain: 0.035, slide: 1900 });
        break;
      case 'bomb':
        this._noise(0.26, { gain: 0.11, freq: 420, type: 'lowpass', q: 0.5 });
        this._tone(160, { dur: 0.28, gain: 0.11, slide: 50 });
        break;
      case 'rainbow':
        [659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
          this._tone(freq, { type: 'triangle', dur: 0.26, gain: 0.056, delay: i * 0.055 });
        });
        break;
      case 'combo':
        this._tone(660, { type: 'triangle', dur: 0.2, gain: 0.06, slide: 1320 });
        this._noise(0.18, { gain: 0.045, freq: 2200, q: 0.6 });
        break;
      case 'shuffle':
        [0, 1, 2, 3, 4].forEach((i) => {
          this._tone(440 + i * 110, { type: 'triangle', dur: 0.13, gain: 0.04, delay: i * 0.055 });
        });
        break;
      case 'ice':
        this._tone(1450, { dur: 0.18, gain: 0.045, slide: 1900 });
        this._tone(2100, { dur: 0.14, gain: 0.025, delay: 0.05 });
        break;
      case 'box':
        this._noise(0.12, { gain: 0.07, freq: 450, q: 1 });
        this._tone(185, { type: 'triangle', dur: 0.13, gain: 0.075, slide: 90 });
        break;
      case 'hint':
        this._tone(880, { dur: 0.16, gain: 0.05 });
        this._tone(1174.66, { dur: 0.2, gain: 0.045, delay: 0.1 });
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((freq, i) => {
          this._tone(freq, { type: 'triangle', dur: 0.42, gain: 0.075, delay: i * 0.11 });
        });
        this._tone(261.63, { dur: 1.15, gain: 0.04 });
        break;
      case 'lose':
        [392, 329.63, 261.63].forEach((freq, i) => {
          this._tone(freq, { dur: 0.35, gain: 0.065, delay: i * 0.15 });
        });
        break;
      default:
        break;
    }
  }
}
