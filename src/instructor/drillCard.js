// =============================================================
// drillCard.js — what the STUDENT sees of an exercise: the task while it runs,
// and the score with every check when it is over. The checks stay hidden until
// the end, so nobody can read off what will fail.
// =============================================================
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, safe = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const checkRows = (checks) => checks.map((c) => `<tr class="${c.state}"><td>${{ done: 'Yes', missed: 'No', open: 'Open' }[c.state]}<td>${c.text}${c.at && c.state === 'done' ? `, after ${Math.round(c.at)} s` : ''}<td>${c.state === 'done' ? c.points : 0} of ${c.points}</tr>`).join('');

export function createDrillCard({ link, host, onReplay }) {
  const box = document.createElement('section'); box.className = 'drillcard'; box.hidden = true; host.append(box); let last = '';
  box.onclick = (e) => { const a = e.target.dataset.do; if (a === 'replay') onReplay(link.state().drill.result); if (a === 'close') link.send('closeDrill'); if (a === 'again') { const r = link.state().drill.result; link.send('drill', r.id, r.student); } };
  return { update(s) {
    const { running: r, result: q } = s.replay ? {} : s.drill, html = r ? `<h2>${r.name}</h2><p>${r.brief}</p><time>${mmss(r.seconds)}</time>` : q ? `<h2>${q.name}: ${q.score} of 100, ${q.pass ? 'passed' : 'not passed'}</h2>${q.student ? `<p>${safe(q.student)}</p>` : ''}<table>${checkRows(q.checks)}</table><p>Farthest from the start: ${q.maxOff.toFixed(1)} m.</p><button data-do="replay">Watch the replay</button> <button data-do="again">Try again</button> <button data-do="close">Close</button>` : '';
    if (html === last) return; last = html; box.innerHTML = html; box.hidden = !html; box.classList.toggle('end', !!q && !r);
  } };
}
