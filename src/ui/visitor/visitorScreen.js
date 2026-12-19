// =============================================================
// visitorScreen.js — Visitor mode (screen redesign, 19 Dec 2026).
// For judges and visitors who are not mariners. Over the full-screen 3D view:
//   status strip : DP on/off · metres from its spot · wind · safety (the DP-2 check)
//   4 big buttons: Make it stormy · Fail a thruster · Push the ship · Reset
//   caption      : one plain sentence about what is happening (caption.js)
// Every button uses the same calls as the Operator console and the Drills page.
// Like a real DP officer, Visitor mode keeps the bow pointing into the wind
// (read from the DP's own wind sensors), checking again about every 45 s.
// In this simulator's weather presets the wind, waves and current all come
// from about the same direction, so "into the wind" is "into the weather".
// =============================================================

import { CONFIG } from '../../config.js';
import { pickCaption } from './caption.js';

// New heading setpoint = present heading + the angle the wind comes from, off the bow
function faceWeather(d) {
  const w = d.nav.wind(), est = d.nav.estimate();
  if (!est.headingValid || w.speedKn < 5) return;                  // too little wind to tell
  const off = ((w.fromDeg + 540) % 360) - 180;                     // -180..180 deg off the bow
  if (Math.abs(off) > 10) d.dp.setHeading((est.headingDeg + off + 360) % 360);
}

export function createVisitorScreen(root, d) {
  // d = { dp, nav, env, model, failures, disturbance, consequence, events, weatherPanel, resetShip, setAuto }
  const U = CONFIG.ui;
  root.innerHTML = `
    <div class="vs-strip">
      <span class="vs-dp"></span><span class="vs-dist"></span><span class="vs-wind"></span><span class="vs-safe"></span>
    </div>
    <div class="vs-buttons">
      <button data-k="storm">MAKE IT STORMY<small></small></button>
      <button data-k="fail">FAIL A THRUSTER<small></small></button>
      <button data-k="push">PUSH THE SHIP<small>a shove from the side</small></button>
      <button data-k="reset">RESET<small>start again</small></button>
    </div>
    <div class="vs-caption"></div>`;
  const $ = (q) => root.querySelector(q);

  let stormIndex = Math.max(0, U.visitorStormSteps.indexOf(CONFIG.weather.start));
  let failed = null, lastFailed = null, failTime = -1e9, pushTime = -1e9, pushSide = -1;
  let headTimer = 10, autoTimer = 0, time = 0;

  // ---------- Buttons ----------
  $('[data-k="storm"]').addEventListener('click', () => {
    stormIndex = (stormIndex + 1) % U.visitorStormSteps.length;
    const name = U.visitorStormSteps[stormIndex];
    d.env.applyPreset(name);
    d.weatherPanel.refresh();
    d.events.add('INFO', `Visitor: weather set to ${name}`);
    if (d.dp.state.mode === 'POSITION') faceWeather(d);           // start turning into it at once
    headTimer = U.visitorHeadIntoWeatherEvery;
  });
  $('[data-k="fail"]').addEventListener('click', () => {
    if (failed) {                                       // press again = repair
      d.failures.tripThruster(failed, false);
      failed = null;
      return;
    }
    // the next thruster in the list that is still working
    const order = U.visitorFailOrder;
    const start = (order.indexOf(lastFailed) + 1) % order.length;
    for (let i = 0; i < order.length; i++) {
      const name = order[(start + i) % order.length];
      if (!d.model.byName[name].tripped) { failed = name; lastFailed = name; break; }
    }
    if (failed) { d.failures.tripThruster(failed, true); failTime = time; }
  });
  $('[data-k="push"]').addEventListener('click', () => {
    pushSide = -pushSide;                               // port, then starboard, then port ...
    d.disturbance.push(pushSide);
    pushTime = time;
    d.events.add('DRILL', `Visitor: ship pushed to ${pushSide > 0 ? 'starboard' : 'port'}`);
  });
  $('[data-k="reset"]').addEventListener('click', () => reset());

  function reset() {
    d.failures.resetAll();
    failed = null;
    d.resetShip();
    stormIndex = Math.max(0, U.visitorStormSteps.indexOf('Moderate'));
    d.env.applyPreset(U.visitorStormSteps[stormIndex]);
    d.weatherPanel.refresh();
    autoTimer = 3;                                      // DP back on after 3 s (sensors and filter restart first)
    headTimer = 20;
  }

  // ---------- Every frame ----------
  let tText = 0;
  function update(dt) {
    time += dt;
    const s = d.dp.state;
    const paused = d.paused && d.paused();             // the demo is running: it drives the ship, not us
    // DP back on after Reset, or if something switched it off
    if (!paused && s.mode !== 'POSITION') {
      autoTimer = autoTimer > 0 ? autoTimer - dt : 0;
      if (autoTimer === 0 && d.nav.estimate().valid) { d.setAuto(); headTimer = 3; }
    }
    // keep the bow into the weather
    if (!paused && s.mode === 'POSITION') {
      headTimer -= dt;
      if (headTimer <= 0) { faceWeather(d); headTimer = U.visitorHeadIntoWeatherEvery; }
    }
    // a thruster failed or repaired elsewhere (Operator drills) stays in step
    if (failed && !d.model.byName[failed].tripped) failed = null;

    tText -= dt;
    if (tText > 0) return;
    tText = 0.25;
    const dpOn = s.mode === 'POSITION';
    const err = dpOn ? s.error.dist : 0;
    const est = d.nav.estimate();
    const maxThrust = Math.max(...d.model.list.map((t) => Math.abs(t.thrust) / t.maxThrust * 100));
    const ws = d.env.settings, ca = d.consequence.result.status;
    const sincePush = time - pushTime;

    $('.vs-dp').innerHTML = dpOn ? '<b class="ok">● DP ON</b>' : '<b class="dim">○ DP OFF</b>';
    $('.vs-dist').textContent = dpOn ? `${err.toFixed(1)} m from its spot` : '—';
    $('.vs-dist').className = `vs-dist ${err > 5 ? 'alarm' : err > 3 ? 'warn' : ''}`;
    $('.vs-wind').textContent = `Wind ${ws.windKn.toFixed(0)} kn · waves ${ws.waveHs.toFixed(1)} m`;
    const safe = $('.vs-safe');
    safe.textContent = ca === 'OK' ? 'Safety: OK' : ca === 'FAILED' ? 'Safety: WARNING — one more failure would make it drift' : 'Safety: checking…';
    safe.className = `vs-safe ${ca === 'OK' ? 'ok' : ca === 'FAILED' ? 'alarm' : 'dim'}`;

    $('[data-k="storm"] small').textContent = `now: ${U.visitorStormSteps[stormIndex].replace('North Sea storm', 'Storm')}`;
    const fb = $('[data-k="fail"]');
    fb.firstChild.textContent = failed ? 'REPAIR THRUSTER' : 'FAIL A THRUSTER';
    fb.querySelector('small').textContent = failed ? `${d.model.byName[failed].label} is failed` : 'one stops working';
    fb.classList.toggle('vs-active', !!failed);

    const turning = est.headingValid ? ((s.setpoint.headingDeg - est.headingDeg + 540) % 360) - 180 : 0;
    $('.vs-caption').textContent = pickCaption({
      dpOn, err, pushing: d.disturbance.active(), sincePush,
      failedLabel: failed ? d.model.byName[failed].label : null, sinceFail: time - failTime,
      maxThrust, windKn: ws.windKn, waveHs: ws.waveHs, turningDeg: turning, caStatus: ca,
      drifting: dpOn && err > 10 && maxThrust > 95 && sincePush > 60,
    });
  }

  return { update, reset };
}
