// =============================================================
// startScreen.js — the title screen (Level 12). Shows while the 3D world
// loads behind it. Its first click also unlocks the alarm sound (browsers
// only allow sound after the user has clicked on the page).
// =============================================================

export function createStartScreen({ onVisitor, onDemo, onOperator }) {
  const el = document.createElement('div');
  el.id = 'startScreen';
  el.innerHTML = `
    <div class="ss-box">
      <div class="ss-kicker">TRANSTECH 2027</div>
      <h1>DP-2 Simulator</h1>
      <div class="ss-sub">Dynamic positioning of an 80 m platform supply vessel</div>
      <div class="ss-name">Harsh Shukla</div>
      <div class="ss-school">Anglo-Eastern Maritime Academy</div>
      <div class="ss-how">
        <div><b>What you see</b>A supply ship holding one spot next to an oil platform with no anchor:
          GPS, a laser and compasses measure where it is, and a computer steers four thrusters to stay there.</div>
        <div><b>How to use it</b>Press the big buttons on the right: make it stormy, fail a thruster, push the ship.
          The bar at the bottom explains what happens. Drag to look around, scroll to zoom.</div>
      </div>
      <div class="ss-buttons">
        <button data-k="visitor" disabled>Loading…</button>
        <button data-k="demo" disabled>▶ Watch the demo (3½ minutes)</button>
        <button data-k="operator" disabled>Operator mode (full DP console)</button>
      </div>
      <div class="ss-note">Model values, not a real vessel's data.</div>
    </div>`;
  document.body.appendChild(el);
  const go = (fn) => () => { el.remove(); fn(); };
  el.querySelector('[data-k="visitor"]').addEventListener('click', go(onVisitor));
  el.querySelector('[data-k="demo"]').addEventListener('click', go(onDemo));
  el.querySelector('[data-k="operator"]').addEventListener('click', go(onOperator));

  // Called when the 3D world has drawn its first frames
  function ready() {
    el.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    el.querySelector('[data-k="visitor"]').textContent = 'START';
  }
  return { ready, isOpen: () => el.isConnected };
}
