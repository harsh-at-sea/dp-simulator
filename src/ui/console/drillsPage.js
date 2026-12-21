// =============================================================
// drillsPage.js — DP console DRILLS page (Level 11).
// Buttons that inject failures (see src/dp/failures.js). A red button is a
// drill that is running; press it again to end that drill. The DP is not
// told about any of them: watch the alarms, voting and Position page react.
// =============================================================

export function createDrillsPage(container, { failures, model, power, resetShip }) {
  const thr = model.list.map((t) => `<button data-d="trip" data-n="${t.name}">Trip ${t.label}</button>`).join('');
  const gens = power.state.gens.map((g) => `<button data-d="gen" data-n="${g.name}">Trip ${g.name} (bus ${g.bus})</button>`).join('');
  container.innerHTML = `
    <div class="dr-hint">A red button is a drill in progress. Press it again to end it.</div>
    <div class="pp-head">THRUSTERS</div>
    <div class="dr-grid">${thr}</div>
    <div class="dr-grid"><button data-d="driveOff">Drive-off: port azimuth stuck at full</button></div>
    <div class="pp-head">POWER</div>
    <div class="dr-grid"><button data-d="blackout" data-n="A">Blackout bus A</button><button data-d="blackout" data-n="B">Blackout bus B</button></div>
    <div class="dr-grid">${gens}</div>
    <div class="pp-head">SENSORS</div>
    <div class="dr-grid">
      <button data-d="dgps1Drift">DGPS 1 drifts slowly</button>
      <button data-d="gyro2Freeze">Gyro 2 freezes</button>
      <button data-d="wind1Zero">Wind sensor 1 reads zero</button>
      <button data-d="allRefsLost">All position references lost</button>
    </div>
    <div class="pp-head">POSITION REFERENCE GROUPS</div>
    <div class="dr-grid">
      <button data-d="gnssOutage">Satellite outage (both DGPS)</button>
      <button data-d="laserVisibility">Bad visibility (both lasers)</button>
      <button data-d="hprLost">HPR lost (acoustic noise)</button>
      <button data-d="cyscanDrift">CyScan drifts (wrong target)</button>
    </div>
    <div class="dr-grid"><button data-d="reset" class="dr-reset">RESET ALL DRILLS</button></div>
    <div class="dr-grid"><button data-d="resetShip" class="dr-ship">Put the ship back at the start (DP off)</button></div>
    <div class="dr-hint">What to watch: DGPS 1 is voted out after a few metres of drift (MEDIAN);
      gyro 2 after 4 s (FROZEN); the wind pair disagrees; with no references the DP dead-reckons for 30 s,
      then POSITION LOST; after a drive-off the DPO must trip the runaway thruster.
      The reference groups show the DP-2 idea: three different principles (satellite, laser, sound),
      so losing a whole group still leaves two others to check each other.</div>`;

  const keyOf = (b) => {
    const d = b.dataset.d, n = b.dataset.n;
    return d === 'trip' ? `trip_${n}` : d === 'gen' ? `gen_${n}` : d === 'blackout' ? `blackout_${n}` : d;
  };
  container.querySelectorAll('button[data-d]').forEach((b) => b.addEventListener('click', () => {
    const d = b.dataset.d, n = b.dataset.n;
    if (d === 'reset') { failures.resetAll(); return; }
    if (d === 'resetShip') { resetShip(); return; }
    const on = !failures.active[keyOf(b)];
    if (d === 'trip') failures.tripThruster(n, on);
    else if (d === 'gen') failures.tripGenerator(n, on);
    else if (d === 'blackout') failures.blackout(n, on);
    else failures[d](on);
  }));

  let timer = 0;
  function update(dt, visible) {
    if (!visible) return;
    timer += dt;
    if (timer < 0.2) return;
    timer = 0;
    container.querySelectorAll('button[data-d]').forEach((b) => {
      if (!b.dataset.d.startsWith('reset')) b.classList.toggle('drill-on', !!failures.active[keyOf(b)]);
    });
  }

  return { update };
}
