// =============================================================
// bridgeScreenFeed.js — live data for the screens on the 3D bridge (20 Dec 2026).
//
// The bridge model (src/model/ship/bridgeScreens.js) draws its pages from one
// "state" object. This file fills that object from the REAL simulator, a few
// times a second, the same way the operator console does:
//   position, heading  -> nav.estimate()      (the DP's own estimate, not the truth)
//   setpoint, mode     -> dp.state
//   references         -> nav.references.list()
//   thrusters          -> thrusterModel (actual and commanded thrust / angle)
//   wind, current, Hs  -> env.settings     (what the weather is set to)
//   alarms             -> alarms.list,  consequence analysis -> consequence.result
// =============================================================

import { CONFIG } from '../config.js';

const LABELS = { bowTunnel1: 'BOW TUNNEL 1', bowTunnel2: 'BOW TUNNEL 2', sternAzimuthPort: 'AZ PORT', sternAzimuthStbd: 'AZ STBD' };
const MODES = { POSITION: 'AUTO POS', HEADING: 'AUTO HDG', OFF: 'DP OFF' };

export function createBridgeScreenFeed({ nav, dp, thrusterModel, env, alarms, consequence, sensors, platformNE }) {
  const st = {
    mode: 'DP OFF', caOk: true,
    est: { north: 0, east: 0, headingDeg: 0 }, setpoint: { north: 0, east: 0, headingDeg: 0 },
    footprint: [], refs: [], warnRadius: CONFIG.console.warningRadius, alarmRadius: CONFIG.console.alarmRadius,
    thrusters: [], wind: { fromDeg: 0, speedKn: 0 }, current: { toDeg: 0, speedKn: 0 }, waves: { hs: 0 },
    loadPercent: 0, alarms: [], platform: platformNE, speedKn: 0,
    gyros: [], dgps: [true, true], fanbeamOk: true, cyscanOk: true, hprOk: true,
  };
  let footT = 0, prev = null;

  // dt in seconds since the last call. Call it a few times a second.
  function refresh(dt) {
    const e = nav.estimate();
    const s = dp.state;
    st.est.north = e.north; st.est.east = e.east; st.est.headingDeg = e.headingDeg;
    st.mode = MODES[s.mode] || s.mode;
    const sp = s.mode === 'OFF' ? e : s.setpoint;
    st.setpoint.north = sp.north; st.setpoint.east = sp.east; st.setpoint.headingDeg = sp.headingDeg;

    // speed over ground from the estimate
    if (prev && dt > 0) st.speedKn = Math.hypot(e.north - prev.north, e.east - prev.east) / dt / 0.5144;
    prev = { north: e.north, east: e.east };

    // footprint: one point a second, last 4 minutes
    footT += dt;
    if (footT >= 1) { footT = 0; st.footprint.push([e.north, e.east]); if (st.footprint.length > 240) st.footprint.shift(); }

    st.refs = nav.references.list().filter((r) => r.pos).map((r) => ({ name: r.name, north: r.pos.north, east: r.pos.east, ok: !!r.accepted }));
    const byName = Object.fromEntries(nav.references.list().map((r) => [r.name, r]));
    st.dgps = ['dgps1', 'dgps2'].map((n) => !byName[n] || !!byName[n].accepted);
    st.fanbeamOk = !byName.fanbeam || !!byName.fanbeam.accepted;
    st.cyscanOk = !byName.cyscan || !!byName.cyscan.accepted;
    st.hprOk = !byName.hpr || !!byName.hpr.accepted;

    // thrusters: actual (rpm % from thrust, angle) and commanded
    let used = 0, max = 0;
    st.thrusters = thrusterModel.list.map((t) => {
      const v = thrusterModel.visualFor(t);
      used += Math.abs(t.thrust); max += t.maxThrust;
      return {
        name: t.name, label: LABELS[t.name] || t.name, type: t.type,
        rpmPercent: v.rpmPercent, angleDeg: v.angleDeg,
        cmdPercent: (t.cmdThrust / t.maxThrust) * 100, cmdAngleDeg: t.type === 'azimuth' ? t.cmdAngle : undefined,
        ok: t.status === 'OK',
      };
    });
    st.loadPercent = max > 0 ? (used / max) * 100 : 0;

    const w = env.settings;
    st.wind.fromDeg = w.windFromDeg; st.wind.speedKn = w.windKn;
    st.current.toDeg = w.currentToDeg; st.current.speedKn = w.currentKn;
    st.waves.hs = w.waveHs;
    st.gyros = ['gyro1', 'gyro2', 'gyro3'].map((n) => {
      const r = sensors && sensors.byName[n] && sensors.byName[n].reading;
      return r ? r.headingDeg : NaN;
    });

    st.alarms = alarms.list.filter((a) => a.active).map((a) => ({ text: a.text, level: a.level }));
    st.caOk = !consequence.result || consequence.result.status !== 'FAILED';
    return st;
  }

  return { state: st, refresh };
}
