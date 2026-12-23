// bridgeFeed.js — fills the screens inside the 3D wheelhouse with live DP data (from the snapshot).
import { CONFIG } from '../config.js';
const MODES = { STANDBY: 'DP STANDBY', MANUAL: 'MANUAL', JOYSTICK: 'JOYSTICK', JS_HDG: 'AUTO HDG', AUTO: 'AUTO POS' };
const LABELS = { bowTunnel1: 'BOW TUNNEL 1', bowTunnel2: 'BOW TUNNEL 2', sternAzimuthPort: 'AZ PORT', sternAzimuthStbd: 'AZ STBD' };
export function createBridgeFeed() {
  const st = { footprint: [], platform: { north: CONFIG.platform.north, east: CONFIG.platform.east } }; let next = 0;
  return (s) => {
    const e = s.est, sp = s.mode === 'AUTO' ? s.dp.setpoint : e, ok = (n) => !!s.refs.find((r) => r.name === n)?.weight;
    if (s.t >= next) { next = s.t + 1; st.footprint.push([e.north, e.east]); if (st.footprint.length > 240) st.footprint.shift(); }
    let used = 0, max = 0;
    return Object.assign(st, {
      mode: s.mode === 'AUTO' && s.dp.vane ? 'AUTO VANE' : MODES[s.mode], caOk: s.ca.status !== 'FAILED', est: { north: e.north, east: e.east, headingDeg: e.headingDeg }, setpoint: { north: sp.north, east: sp.east, headingDeg: sp.headingDeg },
      refs: s.refs.filter((r) => r.pos).map((r) => ({ name: r.name, north: r.pos.north, east: r.pos.east, ok: r.weight > 0 })), warnRadius: s.radii.warn, alarmRadius: s.radii.alarm,
      thrusters: s.thrusters.map((t) => { used += Math.abs(t.thrust); max += t.max; return { name: t.name, label: LABELS[t.name], type: t.type, rpmPercent: t.rpm, angleDeg: t.angle, cmdPercent: (t.cmdThrust / t.max) * 100, cmdAngleDeg: t.type === 'azimuth' ? t.cmdAngle : undefined, ok: t.status === 'OK' }; }),
      wind: { fromDeg: (e.headingDeg + s.vote.wind.fromDeg) % 360, speedKn: s.vote.wind.speedKn }, current: e.current, waves: { hs: s.env.now.waveHs }, loadPercent: (used / max) * 100, speedKn: e.speedKn,
      alarms: s.alarms.filter((a) => a.active).map((a) => ({ text: a.text, level: a.level })), gyros: ['gyro1', 'gyro2', 'gyro3'].map((n) => s.sensors.find((q) => q.name === n)?.reading?.headingDeg ?? NaN),
      dgps: [ok('dgps1'), ok('dgps2')], fanbeamOk: ok('fanbeam'), cyscanOk: ok('cyscan'), hprOk: ok('hpr'),
    });
  };
}
