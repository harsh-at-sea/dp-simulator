// =============================================================
// secondScreen.js — console.html: the same panel in a window of its own, for a
// second monitor. The ship window is replaced by a large position plot.
// The ship view (index.html) must stay open: the simulator runs there.
// =============================================================
import { createLink } from '../wire/link.js';
import { createDeck } from './deck.js';
import { createPlot } from './plot.js';

const $ = (id) => document.getElementById(id), link = createLink(), deck = createDeck({ link, panel: $('panel'), strip: $('strip') });
const plot = createPlot($('window'), { start: 3, onPick: (n, e) => { deck.screen.show('Position'); deck.screen.propose(n, e); } });
let k = 0; link.onState((s) => { plot.track(s); if (k++ % 3 === 0) plot.draw(s); });
window.dpPanel = { link, deck };
