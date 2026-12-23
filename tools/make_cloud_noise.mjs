// Makes assets/cloud128.bin: a 128 x 128 x 128 block of tileable "cloudy" noise (Perlin mixed with Worley cells).
// Run once: node tools/make_cloud_noise.mjs
import { writeFileSync } from 'node:fs';
const N = 128;
let s = 99; const R = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
const perlin = (f) => { const g = new Float32Array(f * f * f * 3); for (let i = 0; i < g.length; i += 3) { let x, y, z, l; do { x = R() * 2 - 1; y = R() * 2 - 1; z = R() * 2 - 1; l = Math.hypot(x, y, z); } while (l > 1 || l < .1); g[i] = x / l; g[i + 1] = y / l; g[i + 2] = z / l; }
  const q = (x) => x * x * x * (x * (x * 6 - 15) + 10), m = (a) => ((a % f) + f) % f;
  return (x, y, z) => { x *= f; y *= f; z *= f; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z; let r = 0;
    for (let i = 0; i < 8; i++) { const a = i & 1, b = (i >> 1) & 1, c = i >> 2, k = (m(Z + c) * f * f + m(Y + b) * f + m(X + a)) * 3; r += (g[k] * (u - a) + g[k + 1] * (v - b) + g[k + 2] * (w - c)) * (a ? q(u) : 1 - q(u)) * (b ? q(v) : 1 - q(v)) * (c ? q(w) : 1 - q(w)); } return r; }; };
const worley = (f) => { const p = new Float32Array(f * f * f * 3).map(() => R()), m = (a) => ((a % f) + f) % f;
  return (x, y, z) => { x *= f; y *= f; z *= f; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let d = 9;
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const k = (m(Z + c) * f * f + m(Y + b) * f + m(X + a)) * 3, e = X + a + p[k] - x, g = Y + b + p[k + 1] - y, h = Z + c + p[k + 2] - z; d = Math.min(d, e * e + g * g + h * h); } return 1 - Math.min(1, Math.sqrt(d)); }; };
const P = [4, 8, 16, 32].map(perlin), W = [5, 10, 20, 40].map(worley);
const out = new Uint8Array(N * N * N * 2);
for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 2) {
  const a = (x + .5) / N, b = (y + .5) / N, c = (z + .5) / N;
  let p = 0, amp = 1; for (const f of P) { p += f(a, b, c) * amp; amp *= .55; } p = Math.min(1, Math.max(0, .5 + p * .75));
  const w0 = W[0](a, b, c) * .625 + W[1](a, b, c) * .25 + W[2](a, b, c) * .125, w1 = W[1](a, b, c) * .5 + W[2](a, b, c) * .3 + W[3](a, b, c) * .2;
  const pw = Math.min(1, Math.max(0, (p - (1 - w0) * .62) / (1 - (1 - w0) * .62)));   // Perlin, eaten into by the cells = billows
  out[i] = Math.round(255 * Math.min(1, pw * 1.25)); out[i + 1] = Math.round(255 * w1);
}
writeFileSync(new URL('../assets/cloud128.bin', import.meta.url), out);
let m = 0; for (let i = 0; i < out.length; i += 2) m += out[i]; console.log('mean', m / (N ** 3) / 255);
