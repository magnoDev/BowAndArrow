/* Efeitos sonoros sintetizados com Web Audio (sem arquivos externos). */
(function () {
  'use strict';
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem('flechaLigeira.muted') === '1'; } catch (e) { /* */ }

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(o) {
    if (muted) return;
    const a = ac(); if (!a) return;
    const t0 = a.currentTime + (o.delay || 0);
    const dur = o.dur || 0.15;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.freq || 440, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    g.gain.setValueAtTime(o.vol || 0.1, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, freq, delay) {
    if (muted) return;
    const a = ac(); if (!a) return;
    const t0 = a.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(a.sampleRate * dur));
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq || 2000;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t0);
  }

  window.Sfx = {
    unlock() { if (!muted) ac(); },
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem('flechaLigeira.muted', muted ? '1' : '0'); } catch (e) { /* */ }
      if (!muted) ac();
      return muted;
    },
    shoot() { noise(0.09, 0.25, 3000); tone({ freq: 700, to: 250, dur: 0.1, type: 'triangle', vol: 0.06 }); },
    pop() { noise(0.07, 0.35, 1500); tone({ freq: 1100, to: 180, dur: 0.08, vol: 0.05 }); },
    thud() { noise(0.06, 0.25, 500); tone({ freq: 180, to: 90, dur: 0.08, type: 'triangle', vol: 0.1 }); },
    hit() { tone({ freq: 260, to: 120, dur: 0.12, type: 'sawtooth', vol: 0.08 }); },
    squish() { tone({ freq: 140, to: 420, dur: 0.12, type: 'sine', vol: 0.15 }); },
    bonus() { [660, 880, 1320].forEach((f, i) => tone({ freq: f, dur: 0.1, delay: i * 0.07, vol: 0.07 })); },
    bad() { tone({ freq: 200, to: 80, dur: 0.3, type: 'square', vol: 0.08 }); },
    hurt() { tone({ freq: 320, to: 50, dur: 0.6, type: 'sawtooth', vol: 0.14 }); noise(0.3, 0.2, 400); },
    zap() { tone({ freq: 1500, to: 120, dur: 0.25, type: 'sawtooth', vol: 0.05 }); noise(0.18, 0.1, 4000); },
    boom() { noise(0.8, 0.5, 300); tone({ freq: 120, to: 30, dur: 0.8, type: 'sawtooth', vol: 0.15 }); },
    level() { [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.15, delay: i * 0.11, vol: 0.08, type: 'triangle' })); },
    clear() { [784, 988, 1175, 1568, 1175, 1568].forEach((f, i) => tone({ freq: f, dur: 0.12, delay: i * 0.09, vol: 0.07, type: 'square' })); },
    over() { [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, dur: 0.28, delay: i * 0.22, vol: 0.09, type: 'triangle' })); },
  };
})();
