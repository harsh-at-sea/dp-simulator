// =============================================================
// demo.js — Demo mode (Level 12): a self-running story of about 3.5 minutes.
// One button (top bar, both modes) starts it; ANY key or click stops it and
// hands control back. Every step uses the same calls as the buttons and
// drills — the demo only presses them for you, on a timer.
//
//   1 Calm sea, DP holds           5 Recovery: bus A back on
//   2 Weather builds (Moderate)    6 Rough, weather 50° on the bow: the
//   3 DP holds; thrusters working    consequence analysis turns RED
//   4 Bus A blackout               7 Head into weather (time-lapse x4,
//                                    because a 5,000 t ship turns only 18°/min)
//                                  8 Consequence analysis GREEN again
// =============================================================

import { CONFIG } from '../config.js';

export function createDemo(d) {
  // d = { env, dp, nav, failures, consequence, cams, events, getMode, opConsole, resetShip, setAuto, setTimeScale }
  const bar = document.createElement('div');
  bar.id = 'demoBar';
  bar.hidden = true;
  bar.innerHTML = '<div class="db-top"><span class="db-step"></span><span class="db-hint">DEMO · press any key or click to take control</span></div><div class="db-text"></div><div class="db-prog"><div></div></div>';
  document.body.appendChild(bar);
  const $ = (q) => bar.querySelector(q);

  let running = false, step = -1, t = 0, stepT = 0, ramp = null;
  const P = CONFIG.weather.presets;

  // Blend the weather from one preset to another over some seconds
  function rampWeather(from, to, seconds) { ramp = { a: P[from], b: P[to], t: 0, seconds }; }
  function windHeading() {                         // heading that puts the bow into the measured wind
    const w = d.nav.wind(), est = d.nav.estimate();
    return (est.headingDeg + (((w.fromDeg + 540) % 360) - 180) + 360) % 360;
  }
  const tab = (name) => { if (d.getMode() === 'OPERATOR') d.opConsole.showPage(name); };

  // ---------- The story ----------
  // each step: enter() once, then it ends after `seconds` (real time) or when done() is true
  const STEPS = [
    { seconds: 16, view: 0, text: 'Calm sea. This supply ship holds one spot next to the platform using only its thrusters: no anchor, no ropes.',
      enter() { d.failures.resetAll(); d.resetShip(); d.env.applyPreset('Calm'); tab('Position'); } },
    { seconds: 20, view: 3, text: 'The weather builds. Wind, waves and current start pushing the ship off its spot.',
      enter() { rampWeather('Calm', 'Moderate', 18); } },
    { seconds: 20, view: 7, text: 'The DP computer measures the position with GPS and a laser ten times a second and turns the thrusters to push back.',
      enter() { tab('Thrusters'); } },
    { seconds: 30, view: 7, text: 'Bus A blackout! Bow tunnel 1 and the port azimuth stop. Bow tunnel 2 and the starboard azimuth carry on alone.',
      enter() { d.failures.blackout('A', true); tab('Power'); } },
    { seconds: 16, view: 0, text: 'Power is back on bus A. Its thrusters restart and the DP shares the work out between all four again.',
      enter() { d.failures.blackout('A', false); } },
    { seconds: 45, view: 2, text: 'Rough weather, about 50° on the bow: far too much from the side. The consequence analysis turns RED: one more failure and the ship would drift off.',
      enter() { d.env.applyPreset('Rough'); tab('Power'); } },
    { seconds: 90, view: 0, text: 'The DP officer presses Head into weather. The ship turns her bow into the wind, slowly, as a 5,000 t ship must (time-lapse ×4).',
      enter() { d.dp.setHeading(windHeading()); d.setTimeScale(4); tab('Position'); },
      done: () => d.consequence.result.status === 'OK' && stepT > 20 },
    { seconds: 18, view: 0, text: 'Bow into the weather: the consequence analysis is GREEN again. Head-to-weather is how a DP officer keeps a DP-2 ship safe.',
      enter() { d.setTimeScale(1); tab('Power'); } },
  ];

  function enterStep(i) {
    step = i; stepT = 0;
    const s = STEPS[i];
    s.enter();
    d.cams.setView(s.view);
    $('.db-step').textContent = `Step ${i + 1} of ${STEPS.length}`;
    $('.db-text').textContent = s.text;
    d.events.add('INFO', `Demo step ${i + 1}: ${s.text}`);
  }

  // Any key or click (after the start click) takes control back
  const stopOnInput = (e) => { if (running) { e.stopPropagation(); e.preventDefault(); stop('Demo stopped: you have control.'); } };

  function start() {
    if (running) return;
    running = true; t = 0;
    document.body.classList.add('demo-running');
    bar.hidden = false;
    d.events.add('INFO', 'Demo started');
    enterStep(0);
    setTimeout(() => {                             // let the click that started it finish first
      window.addEventListener('pointerdown', stopOnInput, true);
      window.addEventListener('keydown', stopOnInput, true);
    }, 0);
  }

  function stop(msg = 'Demo finished: you have control.') {
    if (!running) return;
    running = false; ramp = null;
    d.setTimeScale(1);
    window.removeEventListener('pointerdown', stopOnInput, true);
    window.removeEventListener('keydown', stopOnInput, true);
    document.body.classList.remove('demo-running');
    d.events.add('INFO', msg);
    $('.db-step').textContent = '';
    $('.db-text').textContent = msg;
    setTimeout(() => { if (!running) bar.hidden = true; }, 2500);
  }

  // Every frame (real time)
  function update(dt) {
    if (!running) return;
    t += dt; stepT += dt;
    // DP on as soon as the sensors are ready after the reset
    if (step === 0 && d.dp.state.mode === 'OFF' && d.nav.estimate().valid && stepT > 2) d.setAuto();
    if (ramp) {
      ramp.t = Math.min(ramp.seconds, ramp.t + dt);
      const k = ramp.t / ramp.seconds, mix = (key) => ramp.a[key] + (ramp.b[key] - ramp.a[key]) * k;
      d.env.set({ windKn: mix('windKn'), currentKn: mix('currentKn'), waveHs: mix('waveHs'), gusts: ramp.b.gusts });
      if (k >= 1) { d.env.applyPreset('Moderate'); ramp = null; }
    }
    const s = STEPS[step];
    $('.db-prog div').style.width = `${Math.min(100, (stepT / s.seconds) * 100)}%`;
    if (stepT >= s.seconds || (s.done && s.done())) {
      if (step + 1 < STEPS.length) enterStep(step + 1);
      else stop();
    }
  }

  return { start, stop, update, running: () => running };
}
