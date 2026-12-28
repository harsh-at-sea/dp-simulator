// =============================================================
// secondScreen.js — console.html: the same panel in a window of its own, for a
// second monitor. In place of the ship window: TWO pages side by side, each with
// its own row of keys. So three pages can be seen at the same time.
// The ship view (index.html) must stay open: the simulator runs there.
// =============================================================
import { createLink } from '../wire/link.js';
import { createDeck } from './deck.js';
import { createScreen } from './screen.js';
import { el } from './parts.js';

const $ = (id) => document.getElementById(id), link = createLink(), deck = createDeck({ link, panel: $('panel'), strip: $('strip') });
let u = 1; const box = $('window'), panes = ['Status', 'Thrust'].map((first) => { const p = el('section', 'pane'), S = createScreen({ link, events: deck.events, history: deck.history, scale: () => u, openSheet: deck.sheet.open }); p.append(S.soft, S.glass); box.append(p); S.show(first); return S; });
const fit = () => { u = Math.max(0.6, Math.min(2, (box.clientWidth / 2 - 14) / 560)); box.style.setProperty('--p', u.toFixed(3)); }; fit(); addEventListener('resize', fit);
let k = 0; link.onState((s) => { if (k++ % 3 === 0) panes.forEach((p) => p.update(s)); });
window.dpPanel = { link, deck, panes };
