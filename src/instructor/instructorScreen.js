// =============================================================
// instructorScreen.js — instructor.html: the instructor's own window, for a second
// screen the student cannot see.
//   left   : exercises with a score, the running checks, results of the day
//   middle : the plot, the truth next to what the DP believes, alarms
//   right  : weather and failures
// The ship view (index.html) must stay open: the simulator runs there.
// Names and results stay in this browser window. Nothing is sent anywhere.
// =============================================================
import { createLink } from '../wire/link.js';
import { createPlot } from '../panel/plot.js';
import { createControls } from './controls.js';
import { checkRows } from './drillCard.js';

const $ = (id) => document.getElementById(id), link = createLink(), results = [], safe = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const C = createControls({ link, root: $('right') }), plot = createPlot($('plot'), { start: 3, onPick: () => {} });
C.exercises($('list'), () => $('student').value.trim()); C.weather($('right')); C.failures($('right')); C.shipSection($('right'));
$('stop').onclick = () => link.send('stopDrill');
$('save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([results.map((r) => [`${new Date(r.wall).toLocaleString('en-GB')}   ${r.student || 'No name'}   ${r.name}   ${r.score} of 100, ${r.pass ? 'passed' : 'not passed'}`, ...r.checks.map((c) => `   ${c.state === 'done' ? 'Yes' : 'No '}  ${c.text}${c.at && c.state === 'done' ? `, after ${Math.round(c.at)} s` : ''}  (${c.state === 'done' ? c.points : 0} of ${c.points})`), `   Farthest from the start: ${r.maxOff.toFixed(1)} m`, ''].join('\r\n')).join('\r\n') + '\r\nTraining exercise on a student-built simulator. Not a certificate.\r\n'], { type: 'text/plain' })); a.download = 'dp-exercise-results.txt'; a.click(); };

let k = 0, seen = 0, old = '', oldNow = '';
link.onState((s) => {
  seen = performance.now(); plot.track(s); if (k++ % 3 === 0) plot.draw(s); if (k % 10) return;
  C.update(s); const r = s.drill.running, q = s.drill.result; $('stop').hidden = !r;
  if (q && !results.some((x) => x.wall === q.wall)) results.unshift(q);
  const now = r ? `<h3>${r.name}${r.student ? `, ${safe(r.student)}` : ''}</h3><p>${r.failed ? 'The failure has started.' : 'Running. Nothing has failed yet.'} ${Math.floor(r.seconds)} s.</p><table>${checkRows(r.checks)}</table>` : q ? `<h3>${q.name}${q.student ? `, ${safe(q.student)}` : ''}: ${q.score} of 100</h3><table>${checkRows(q.checks)}</table>` : '<p>Choose an exercise. The student sees only the task, not the checks.</p>'; if (now !== oldNow) $('now').innerHTML = oldNow = now;
  const day = results.map((x) => `<tr class="${x.pass ? 'done' : 'missed'}"><td>${x.score}<td>${safe(x.student || 'No name')}<td>${x.name}</tr>`).join(''); if (day !== old) { old = day; $('results').innerHTML = day; $('save').hidden = !day; }
  const err = Math.hypot(s.true.north - s.est.wave.north - s.est.north, s.true.east - s.est.wave.east - s.est.east), names = { STANDBY: 'Standby', MANUAL: 'Levers', JOYSTICK: 'Joystick', JS_HDG: 'Joystick + heading', AUTO: 'Auto position' };
  $('facts').innerHTML = [['Mode', names[s.mode]], ['Status light', s.status.level.toLowerCase()], ['Off position', s.mode === 'AUTO' ? `${s.dp.error.dist.toFixed(1)} m` : '–'], ['DP is wrong by', `${err.toFixed(1)} m`], ['Wind', `${s.env.windKn.toFixed(0)} kn`], ['Thrusters ready', `${s.thrusters.filter((t) => t.status === 'OK').length} of 4`]].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  $('alarms').innerHTML = s.alarms.filter((a) => a.active).map((a) => `<li class="${a.level}">${a.text}${a.acked ? '' : ' <em>not acknowledged</em>'}</li>`).join('') || '<li>No alarms.</li>';
});
setInterval(() => { $('lost').hidden = seen && performance.now() - seen < 3000; }, 1000);
window.instructor = { link };
