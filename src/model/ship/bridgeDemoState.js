// =============================================================================
// DEMO STATE for the bridge screens (Claude, 20 Dec 2026) — used only by tools/ship-fit.html.
// It fakes a ship holding position in DP so the screens can be checked before the new ship is
// connected to the real simulator. In the simulator the same object is filled from
// nav.estimate(), the DP setpoint, the thruster model, the environment and the alarm list.
// =============================================================================

export function createDemoBridgeState() {
  const st = {
    time: 0, mode: 'AUTO POS', caOk: true,
    est: { north: 0, east: 0, headingDeg: 45 },
    setpoint: { north: 0, east: 0, headingDeg: 45 },
    footprint: [], refs: [], warnRadius: 3, alarmRadius: 5,
    thrusters: [
      { name: 'bowTunnel1', label: 'BOW TUNNEL 1', type: 'tunnel', rpmPercent: 0, ok: true },
      { name: 'bowTunnel2', label: 'BOW TUNNEL 2', type: 'tunnel', rpmPercent: 0, ok: true },
      { name: 'sternAzimuthPort', label: 'AZ PORT', type: 'azimuth', rpmPercent: 0, angleDeg: 0, ok: true },
      { name: 'sternAzimuthStbd', label: 'AZ STBD', type: 'azimuth', rpmPercent: 0, angleDeg: 0, ok: true },
    ],
    wind: { fromDeg: 20, speedKn: 22 }, current: { toDeg: 200, speedKn: 0.8 }, waves: { hs: 2.1, fromDeg: 30 },
    loadPercent: 0, alarms: [], platform: { north: 180, east: 60 }, speedKn: 0,
    gyros: [45, 45, 45], dgps: [true, true], fanbeamOk: true, cyscanOk: true, hprOk: true,
  };
  let fp = 0;
  st.step = (dt) => {
    st.time += dt;
    const t = st.time;
    st.est.north = 1.6 * Math.sin(t * 0.21) + 0.5 * Math.sin(t * 0.83);
    st.est.east = 1.2 * Math.sin(t * 0.17 + 1) + 0.4 * Math.sin(t * 0.71);
    st.est.headingDeg = 45 + 1.2 * Math.sin(t * 0.13);
    st.speedKn = Math.abs(0.12 * Math.cos(t * 0.21));
    fp += dt;
    if (fp > 0.5) { fp = 0; st.footprint.push([st.est.north, st.est.east]); if (st.footprint.length > 240) st.footprint.shift(); }
    st.refs = [
      { name: 'DGPS1', north: st.est.north + 0.3 * Math.sin(t * 3), east: st.est.east + 0.3 * Math.cos(t * 2.6), ok: true },
      { name: 'DGPS2', north: st.est.north - 0.25 * Math.cos(t * 2.2), east: st.est.east + 0.2 * Math.sin(t * 3.1), ok: true },
      { name: 'FANBEAM', north: st.est.north + 0.1, east: st.est.east - 0.15, ok: true },
    ];
    const [t1, t2, ap, as] = st.thrusters;
    t1.rpmPercent = 35 * Math.sin(t * 0.3); t1.cmdPercent = t1.rpmPercent + 4;
    t2.rpmPercent = 33 * Math.sin(t * 0.3 + 0.2); t2.cmdPercent = t2.rpmPercent + 3;
    ap.angleDeg = 200 + 25 * Math.sin(t * 0.1); ap.cmdAngleDeg = ap.angleDeg + 6; ap.rpmPercent = 45 + 10 * Math.sin(t * 0.4);
    as.angleDeg = 160 + 25 * Math.sin(t * 0.1 + 0.5); as.cmdAngleDeg = as.angleDeg - 5; as.rpmPercent = 42 + 10 * Math.sin(t * 0.37);
    st.loadPercent = 38 + 6 * Math.sin(t * 0.2);
    st.wind.speedKn = 22 + 4 * Math.sin(t * 0.5);
    st.gyros = [st.est.headingDeg, st.est.headingDeg + 0.1, st.est.headingDeg - 0.1];
    const d = Math.hypot(st.est.north, st.est.east);
    st.alarms = d > st.warnRadius ? [{ text: `Position warning ${d.toFixed(1)} m`, level: 'warning' }] : [];
  };
  return st;
}
