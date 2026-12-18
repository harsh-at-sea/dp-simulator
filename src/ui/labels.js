// =============================================================
// labels.js — key L shows name tags with leader lines pointing at
// each DP sensor and each thruster position.
//
// How it works: every frame, each labelled 3D object's position is
// "projected" onto the screen (3D -> 2D pixel position). The tag is
// drawn to the left or right of that point, and an SVG line joins them.
// Tags on the same side are pushed apart so they do not overlap.
// =============================================================

import * as THREE from 'three';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GAP = 24;          // px, minimum vertical gap between tags on one side
const OFFSET_X = 70;     // px, how far the tag sits from its point

export function createLabels(container, objects) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'label-lines');
  container.appendChild(svg);

  const items = objects.map((obj) => {
    const tag = document.createElement('div');
    tag.className = 'label-tag' + (obj.name.startsWith('thr_') ? ' thruster' : '');
    tag.textContent = obj.userData.label || obj.name;
    container.appendChild(tag);
    const line = document.createElementNS(SVG_NS, 'line');
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('r', '3');
    svg.append(line, dot);
    return { obj, tag, line, dot, sx: 0, sy: 0, ty: 0, show: false };
  });

  let visible = false;
  container.hidden = true;
  const v = new THREE.Vector3();

  function setVisible(on) {
    visible = on;
    container.hidden = !on;
  }

  function update(camera) {
    if (!visible) return;
    const W = container.clientWidth, H = container.clientHeight;   // the 3D area (not the console)
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);

    // 1. Where is each point on the screen?
    for (const it of items) {
      it.obj.getWorldPosition(v).project(camera);       // -> -1..1 screen coordinates
      it.show = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      it.sx = ((v.x + 1) / 2) * W;
      it.sy = ((1 - v.y) / 2) * H;
      it.right = it.sx > W / 2;                         // tags go outwards from the screen centre
    }

    // 2. Stack tags on each side so they do not overlap
    for (const side of [true, false]) {
      const list = items.filter((it) => it.show && it.right === side).sort((a, b) => a.sy - b.sy);
      let lastY = -Infinity;
      for (const it of list) {
        it.ty = Math.max(it.sy - 14, lastY + GAP);
        lastY = it.ty;
      }
    }

    // 3. Draw
    for (const it of items) {
      it.tag.style.display = it.show ? 'block' : 'none';
      it.line.style.display = it.dot.style.display = it.show ? 'inline' : 'none';
      if (!it.show) continue;
      const tx = it.right ? it.sx + OFFSET_X : it.sx - OFFSET_X;
      it.tag.style.transform = `translate(${it.right ? tx : tx - it.tag.offsetWidth}px, ${it.ty - 10}px)`;
      it.line.setAttribute('x1', it.sx); it.line.setAttribute('y1', it.sy);
      it.line.setAttribute('x2', tx);    it.line.setAttribute('y2', it.ty);
      it.dot.setAttribute('cx', it.sx);  it.dot.setAttribute('cy', it.sy);
    }
  }

  return { update, toggle: () => setVisible(!visible), isVisible: () => visible };
}

// Find every object marked as labelled inside a group (DP parts set userData.isLabelled)
export function findLabelled(root) {
  const list = [];
  root.traverse((o) => { if (o.userData && o.userData.isLabelled) list.push(o); });
  return list;
}
