// Emberkeep — tiny WebAudio synth. No audio files: every sound is a short
// oscillator blip shaped by a gain envelope. The context is created lazily on
// the first user gesture (browsers block audio before that), M toggles mute,
// and every call is guarded so silence never throws.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(audio.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!ensure() || audio.muted) return;
    try {
      const t = audio.ctx.currentTime;
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(audio.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Silence is always a safe fallback.
    }
  }

  function noiseBurst(dur, vol, lowpass) {
    if (!ensure() || audio.muted) return;
    try {
      const t = audio.ctx.currentTime;
      const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = audio.ctx.createBufferSource();
      src.buffer = buf;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = audio.ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      src.start(t);
    } catch {
      // Silence is always a safe fallback.
    }
  }

  return {
    ensure,
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
      return audio.muted;
    },
    get muted() {
      return audio.muted;
    },
    chop() { blip(190, 0.09, 'square', 0.16, 90); noiseBurst(0.05, 0.1, 1200); },
    pickup() { blip(660, 0.1, 'sine', 0.18, 990); },
    hit() { blip(120, 0.12, 'sawtooth', 0.2, 60); noiseBurst(0.08, 0.14, 900); },
    kill() { blip(320, 0.22, 'triangle', 0.2, 70); },
    craft() { blip(440, 0.08, 'sine', 0.16); setTimeout(() => blip(660, 0.1, 'sine', 0.16), 70); },
    cook() { blip(520, 0.12, 'sine', 0.15, 780); },
    eat() { blip(300, 0.1, 'sine', 0.14, 420); },
    hurt() { blip(140, 0.18, 'sawtooth', 0.22, 55); },
    night() { blip(196, 0.5, 'sine', 0.14, 98); blip(147, 0.7, 'sine', 0.1, 73); },
    dawn() { blip(262, 0.3, 'sine', 0.12, 392); blip(392, 0.4, 'sine', 0.1, 523); },
    gameOver() {
      blip(220, 0.5, 'triangle', 0.18, 110);
      setTimeout(() => blip(165, 0.7, 'triangle', 0.16, 82), 260);
    },
  };
}
