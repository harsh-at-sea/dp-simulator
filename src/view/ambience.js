// =============================================================
// ambience.js — what you hear: sea, wind, engines and thrusters.
//
// No sound files. Everything is noise and simple tones shaped by the browser:
//   sea       low noise that swells slowly, louder with higher waves
//   wind      hissing noise, higher and louder with more wind
//   thrusters a deep hum with water noise. Louder and higher when they work harder
//   engines   a quiet steady hum while generators run
// Inside the bridge it is muffled. Under water the thrusters are loud and
// the wind is gone.
// =============================================================
import { audio } from '../panel/sound.js';

const LEVEL = { off: 0, low: 0.35, high: 1 };
export function createAmbience() {
  let level = 'low', G = null; try { level = localStorage.getItem('dpsim2.sound') || level; } catch { /* private window */ }
  function build(c) {
    const len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { b = 0.985 * b + 0.15 * (Math.random() * 2 - 1); d[i] = b; } for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[len - 4000 + i] * (1 - i / 4000);       // joins without a click
    const out = c.createGain(), muffle = c.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 16000; out.gain.value = 0; muffle.connect(out).connect(c.destination);
    const noise = (type, f, q) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(muffle); s.start(0, Math.random() * 3); return { f: k.frequency, g: g.gain }; };
    const tone = (type, f) => { const o = c.createOscillator(), k = c.createBiquadFilter(), g = c.createGain(); o.type = type; o.frequency.value = f; k.type = 'lowpass'; k.frequency.value = 180; g.gain.value = 0; o.connect(k).connect(g).connect(muffle); o.start(); return { f: o.frequency, g: g.gain }; };
    G = { out, muffle, sea: noise('lowpass', 420, 0.3), wash: noise('bandpass', 900, 0.5), wind: noise('bandpass', 500, 1.4), hum: tone('sawtooth', 46), hum2: tone('sawtooth', 61), engine: tone('triangle', 75) };
  }
  let swell = 0;
  return {
    get level() { return level; },
    next() { level = { off: 'low', low: 'high', high: 'off' }[level]; try { localStorage.setItem('dpsim2.sound', level); } catch { /* fine */ } return level; },
    update(s, { inside, under, quiet }) {
      const c = audio(); if (!c || c.state !== 'running') return; if (!G) build(c);
      const now = c.currentTime, set = (p, v) => p.setTargetAtTime(v, now, 0.4), E = s.env, hs = E.now.waveHs, wind = E.windKn; swell += 0.03;
      let use = 0, max = 0, spin = 0; for (const t of s.thrusters) { use += Math.abs(t.thrust); max += t.max; spin = Math.max(spin, Math.abs(t.rpm) / 100); } const load = use / max, engines = s.power.gens.filter((g) => g.online).length;
      set(G.out.gain, quiet || document.hidden || s.paused ? 0 : LEVEL[level] * 0.6); set(G.muffle.frequency, under ? 500 : inside ? 700 : 16000);
      set(G.sea.g, under ? 0.1 : (0.1 + Math.min(0.5, hs * 0.09)) * (0.8 + 0.2 * Math.sin(swell))); set(G.sea.f, 300 + hs * 90);
      set(G.wind.g, under ? 0 : Math.min(0.55, (wind / 50) ** 1.5 * 0.5)); set(G.wind.f, 320 + wind * 14);
      set(G.wash.g, load * (under ? 0.8 : 0.35)); set(G.wash.f, 500 + load * 900);
      set(G.hum.g, spin * (under ? 0.3 : 0.1)); set(G.hum.f, 32 + spin * 38); set(G.hum2.g, load * (under ? 0.25 : 0.08)); set(G.hum2.f, 44 + load * 50); set(G.engine.g, engines * 0.012);
    },
  };
}
