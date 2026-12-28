// =============================================================
// replay.js — watch the last minutes again.
//
// The link (wire/link.js) keeps a "tape": one snapshot for every half second of
// the last seven minutes. A replay sends those snapshots to the windows in place
// of the live ones, with the steps in between filled in. So EVERYTHING plays again:
// the ship, the waves, the thrusters, the panel, "How she holds". You can change the camera
// or the page while it runs. The simulator itself waits.
// Marks on the bar: red = the failure, amber = an alarm came, green = a right action.
// =============================================================
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function createReplay({ link, host, onChange }) {
  const bar = el('section', 'replay'); bar.hidden = true; host.append(bar);
  const play = el('button', 'pp', 'Pause'), rate = [1, 2, 4].map((x) => { const b = el('button', '', `${x}x`); b.onclick = () => { link.rate(x); show(); }; return b; }), line = el('div', 'line'), marks = el('div', 'marks'), slider = document.createElement('input'), time = el('time'), note = el('p'), shut = el('button', '', 'Back to live');
  Object.assign(slider, { type: 'range', min: 0, max: 1000, step: 1 }); slider.setAttribute('aria-label', 'Time in the replay'); line.append(marks, slider);
  bar.append(el('b', '', 'Replay'), play, ...rate, line, time, shut, note);
  let R = null, list = [];
  const at = (t) => (t - R.t0) / Math.max(1, R.t1 - R.t0);
  slider.oninput = () => link.seek(R.t0 + (slider.value / 1000) * (R.t1 - R.t0));
  play.onclick = () => { link.playing(!link.replayState().playing); show(); }; shut.onclick = () => close();
  const show = () => { const q = link.replayState(); if (!q) return; play.textContent = q.playing ? 'Pause' : 'Play'; rate.forEach((b, i) => b.classList.toggle('on', q.rate === [1, 2, 4][i])); };

  // result = the score of an exercise: then the replay covers just that exercise and marks its checks
  function open(result = null) {
    const tape = link.tape(); if (tape.length < 4) return; const t0 = Math.max(tape[0].t, result ? result.startT : -1), t1 = Math.min(tape.at(-1).t, result ? result.endT : Infinity); if (t1 - t0 < 2) return;
    list = []; const base = result ? result.failT ?? result.startT : 0;
    if (result?.failT) list.push([result.failT, 'fail', 'Something fails']);
    if (result) for (const c of result.checks) if (c.at !== null) list.push([base + c.at, c.state === 'done' ? 'good' : 'fail', c.state === 'done' ? c.text : `Missed: ${c.text}`]);
    const seen = new Set(tape.find((s) => s.t >= t0).alarms.map((a) => a.id + a.time)); for (const s of tape) if (s.t > t0 && s.t <= t1) for (const a of s.alarms) if (!seen.has(a.id + a.time)) { seen.add(a.id + a.time); list.push([a.time, 'alarm', a.text]); }
    list.sort((a, b) => a[0] - b[0]); R = { t0, t1 }; link.replay(t0, t1); marks.innerHTML = list.map(([t, c, w]) => `<i class="${c}" style="left:${(at(t) * 100).toFixed(1)}%" title="${w.replace(/"/g, '')}"></i>`).join('');
    bar.hidden = false; document.body.classList.add('replaying'); show(); onChange(true);
  }
  function close() { if (!R) return; R = null; link.stopReplay(); bar.hidden = true; document.body.classList.remove('replaying'); onChange(false); }
  return { open, close, get on() { return !!R; }, update(s) {
    if (!R || !s.replay) return; if (document.activeElement !== slider || s.replay.playing) slider.value = at(s.t) * 1000; time.textContent = `${mmss(s.t - R.t0)} of ${mmss(R.t1 - R.t0)}`; show();
    const last = list.filter(([t]) => t <= s.t + 0.3).at(-1); note.textContent = last && s.t - last[0] < 12 ? last[2] : '';
  } };
}
