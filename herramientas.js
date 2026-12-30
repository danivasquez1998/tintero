// Tintero · vista, gestos y herramientas.
const view = { x: 0, y: 0, s: 1, r: 0, f: 1 };
const over = $('over'), ox = over.getContext('2d');
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
let vw = 0, vh = 0;
function resize() {
  const d = DPR(); vw = stage.clientWidth || innerWidth; vh = stage.clientHeight || innerHeight;
  stage.width = over.width = Math.round(vw * d); stage.height = over.height = Math.round(vh * d); needFrame = true;
}
function toDoc(sx, sy) { const a = (sx - view.x) / view.s, b = (sy - view.y) / view.s, c = Math.cos(view.r), s = Math.sin(view.r); return [(a * c + b * s) * view.f + doc.w / 2, -a * s + b * c + doc.h / 2]; }
function toScr(x, y) { const a = (x - doc.w / 2) * view.f, b = y - doc.h / 2, c = Math.cos(view.r), s = Math.sin(view.r); return [view.x + view.s * (a * c - b * s), view.y + view.s * (a * s + b * c)]; }
function fitView() {
  if (!doc || !vw) return; const full = document.body.classList.contains('clean'), m = full ? 0 : 70, sd = full ? 0 : vw < 600 ? 14 : 76;
  view.r = 0; view.s = Math.min((vw - sd * 2) / doc.w, (vh - m - (full ? 0 : 22)) / doc.h); view.x = vw / 2; view.y = full ? vh / 2 : (vh + m - 22) / 2; needFrame = true;
}
function present() {
  const P = prog('view', VIEW_VS, HEAD + FS.view), d = DPR(), c = Math.cos(view.r) * view.s, s = Math.sin(view.r) * view.s, f = view.f, cx = doc.w / 2, cy = doc.h / 2;
  // documento → pantalla → clip
  const a = c * f, b = s * f, e = -s, g = c, tx = view.x - a * cx - e * cy, ty = view.y - b * cx - g * cy, kx = 2 / vw, ky = -2 / vh;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, stage.width, stage.height); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  gl.clearColor(.125, .118, .125, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(P.p);
  setU(P, { uV: [a * kx, b * ky, 0, e * kx, g * ky, 0, tx * kx - 1, ty * ky + 1, 1], uRes: [doc.w, doc.h], uT: W.comp, uSel: sel.on ? W.sel : null, uScale: view.s * d, uHatch: sel.on && !xf ? (tool === 'select' ? .55 : .22) : 0, uTime: 0, uDpr: d, uCheck: !doc.bgOn });
  gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function frame() {
  requestAnimationFrame(frame);
  if (!doc || gl.isContextLost() || document.body.dataset.scr !== 'paint') return;
  strokeFlush();
  if (liqDirty) liqRender();
  if (dirty) { compose(dirty); dirty = null; needFrame = true; }
  if (needFrame) { needFrame = false; present(); overlay(); }
}

/* ---------- Capa de guías y manejadores ---------- */
const hover = { on: false, x: 0, y: 0 };
const line = (...p) => { ox.beginPath(); p.forEach(([x, y], i) => i ? ox.lineTo(x, y) : ox.moveTo(x, y)); ox.stroke(); };
const ACC = '#ff6a4d';
function overlay() {
  const d = DPR(); ox.setTransform(1, 0, 0, 1, 0, 0); ox.clearRect(0, 0, over.width, over.height); ox.setTransform(d, 0, 0, d, 0, 0);
  const P = (x, y) => toScr(x, y);
  if (guide.on) {
    ox.save(); ox.beginPath(); [[0, 0], [doc.w, 0], [doc.w, doc.h], [0, doc.h]].forEach(([x, y], i) => { const p = P(x, y); i ? ox.lineTo(...p) : ox.moveTo(...p); }); ox.closePath(); ox.clip();
    ox.globalAlpha = guide.op; ox.strokeStyle = '#2f8fd6'; ox.lineWidth = 1; const L = doc.w + doc.h, cx = guide.cx * doc.w, cy = guide.cy * doc.h;
    let g = guide.size; while (g * view.s < 7) g *= 2;
    if (guide.kind === 'grid') { for (let x = cx % g; x <= doc.w; x += g) line(P(x, 0), P(x, doc.h)); for (let y = cy % g; y <= doc.h; y += g) line(P(0, y), P(doc.w, y)); }
    if (guide.kind === 'iso') { const t = Math.tan(Math.PI / 6), hx = g * Math.cos(Math.PI / 6); for (let x = 0; x <= doc.w; x += hx) line(P(x, 0), P(x, doc.h)); for (let y = -doc.w * t; y <= doc.h + doc.w * t; y += g) { line(P(0, y), P(doc.w, y + doc.w * t)); line(P(0, y), P(doc.w, y - doc.w * t)); } }
    if (guide.kind === 'persp') for (const [i, v] of guide.vps.entries()) { ox.strokeStyle = ['#2f8fd6', '#d6652f', '#3aa66a'][i]; const x = v.x * doc.w, y = v.y * doc.h; for (let a = 0; a < 48; a++) { const t = a * Math.PI / 24; line(P(x, y), P(x + Math.cos(t) * L * 2, y + Math.sin(t) * L * 2)); } }
    if (guide.kind === 'sym') { ox.lineWidth = 1.5; const s = guide.sym, w = doc.w * 2, h = doc.h * 2; if (s !== 'h') line(P(cx, -h), P(cx, h)); if (s !== 'v') line(P(-w, cy), P(w, cy)); if (s === 'r') { line(P(cx - L, cy - L), P(cx + L, cy + L)); line(P(cx - L, cy + L), P(cx + L, cy - L)); } }
    ox.restore();
    if (guideEdit) { const dots = guide.kind === 'persp' ? guide.vps.map(v => [v.x, v.y]) : [[guide.cx, guide.cy]]; dots.forEach(([x, y]) => knob(...P(x * doc.w, y * doc.h))); }
  }
  if (tool === 'select' && lasso) {
    ox.strokeStyle = '#fff'; ox.lineWidth = 3; const q = lasso.pts.map(p => P(...p)); if (q.length > 1) { line(...q, ...(lasso.box ? [q[0]] : [])); ox.strokeStyle = '#201e20'; ox.lineWidth = 1.5; ox.setLineDash([5, 5]); line(...q, ...(lasso.box ? [q[0]] : [])); ox.setLineDash([]); }
    if (lasso.poly && q[0]) knob(...q[0]);
  }
  if (xf) {
    const c = xf.c.map(p => P(...p)); ox.strokeStyle = ACC; ox.lineWidth = 1.5;
    if (xf.mode === 'warp') { for (let i = 0; i < 4; i++) { line(...[0, 1, 2, 3].map(j => P(...xf.w[i * 4 + j]))); line(...[0, 1, 2, 3].map(j => P(...xf.w[j * 4 + i]))); } xf.w.forEach(p => knob(...P(...p))); }
    else { line(...c, c[0]); const k = xfRot(); line(k.a, k.b); knob(...k.b, true); c.forEach(p => knob(...p)); for (let i = 0; i < 4; i++) knob((c[i][0] + c[(i + 1) % 4][0]) / 2, (c[i][1] + c[(i + 1) % 4][1]) / 2, false, 4.5); }
    ox.strokeStyle = '#f7c948'; for (const l of xf.snaps || []) line(P(...l[0]), P(...l[1]));
  }
  if (adj && adj.def.center && !adj.pencil) knob(...P(adj.cx * doc.w, adj.cy * doc.h));
  if (tool === 'clone' && clone.src) { const [x, y] = P(...(clone.now || clone.src)); ox.lineWidth = 3; ox.strokeStyle = '#201e20'; ox.beginPath(); ox.arc(x, y, 15, 0, 7); ox.stroke(); ox.lineWidth = 1.5; ox.strokeStyle = '#fff'; ox.stroke(); line([x - 5, y], [x + 5, y]); line([x, y - 5], [x, y + 5]); }
  if (hover.on && !drop && !xf && !(adj && !adj.pencil) && tool !== 'select') { const r = Math.max(2, (adj && adj.def.liq ? adj.v.size : curSize()) * view.s / 2); ox.lineWidth = 2.5; ox.strokeStyle = 'rgba(0,0,0,.35)'; ox.beginPath(); ox.arc(hover.x, hover.y, r, 0, 7); ox.stroke(); ox.lineWidth = 1; ox.strokeStyle = 'rgba(255,255,255,.9)'; ox.stroke(); }
}
function knob(x, y, solid, r = 7) { ox.beginPath(); ox.arc(x, y, r, 0, 7); ox.fillStyle = solid ? ACC : '#fff'; ox.fill(); ox.lineWidth = 2; ox.strokeStyle = solid ? '#fff' : ACC; ox.stroke(); }

/* ---------- Estado de herramientas ---------- */
let tool = 'brush', prevTool = 'brush', guideEdit = false, liqDirty = null;
const T = {   // cada herramienta recuerda su pincel, tamaño y opacidad
  brush: { b: 'Entintado/Tinta de estudio', sz: {}, op: {} }, smudge: { b: 'Retoque/Arrastre de cerdas', sz: {}, op: {} }, erase: { b: 'Retoque/Borrador limpio', sz: {}, op: {} }
};
const paintTool = () => tool === 'clone' ? 'brush' : T[tool] ? tool : 'brush';
const curBrush = (k = paintTool()) => brushes.find(b => b.id === T[k].b) || brushes[0];
const curSize = () => { const b = curBrush(), t = T[paintTool()]; return t.sz[b.id] ?? b.size; };
const curOp = () => { const b = curBrush(), t = T[paintTool()]; return t.op[b.id] ?? (paintTool() === 'smudge' ? .7 : 1); };
const color = { cur: '#d8452e', prev: '#1f1c22', hist: [] };
const set = { finger: 'auto', pen: false, hold: 450, press: 1, left: false, eyeHold: true };
let xf = null, adj = null, drop = null, lasso = null;
const clone = { src: null, now: null };
const busy = () => !!(xf || adj || drop);
function finishTools(cancel = false) {
  if (S) strokeEnd(!cancel);
  if (xf) xfEnd(!cancel); if (adj) adjEnd(!cancel); if (drop) dropEnd(!cancel);
  lasso = null; needFrame = true;
}
function setTool(t) {
  if (tool === t && t !== 'brush' && t !== 'smudge' && t !== 'erase') t = prevTool;
  finishTools(); if (T[tool]) prevTool = tool; tool = t; guideEdit = false;
  if (t === 'xform' && !xfStart()) tool = prevTool;
  uiTool(); needFrame = true;
}
function canPaint() {
  const l = act(); if (!shown(l)) { toast('La capa está oculta'); return false; } if (l.lock) { toast('La capa está bloqueada'); return false; } return true;
}

/* ---------- Transformar ---------- */
function xfStart(ready) {
  const l = act(); if (!canPaint()) return false; l.editMask = false;
  copyRect(l.tex, work('backup'), R.full()); freeTex(W.fl); W.fl = tex(doc.w, doc.h, false, { mip: true });
  if (sel.on) { pass('selcut', W.fl, null, { uL: W.backup, uSel: W.sel }); pass('selcut', l.tex, null, { uL: W.backup, uSel: W.sel, uInv: true }); }
  else { copyRect(l.tex, W.fl, R.full()); clearTex(l.tex); }
  const B = bounds(W.fl); if (!B) { copyRect(W.backup, l.tex, R.full()); toast('No hay nada que transformar en esta capa'); return false; }
  gl.bindTexture(gl.TEXTURE_2D, W.fl.t); gl.generateMipmap(gl.TEXTURE_2D);
  xf = { l, B, mode: 'uniform', c: boxC(B), w: null, rect: B, snap: true, moved: false };
  Object.assign(live, { on: true, op: 1, wet: 0, mode: 0, erase: false, clone: false, noSel: true, raw: true }); cacheBelow(); xfDraw(); touch(); return true;
}
const boxC = B => [[B.x, B.y], [B.x + B.w, B.y], [B.x + B.w, B.y + B.h], [B.x, B.y + B.h]];
function homog(c) {
  const [p0, p1, p2, p3] = c, sx = p0[0] - p1[0] + p2[0] - p3[0], sy = p0[1] - p1[1] + p2[1] - p3[1], ax = p1[0] - p2[0], ay = p1[1] - p2[1], bx = p3[0] - p2[0], by = p3[1] - p2[1], D = ax * by - bx * ay || 1e-6;
  const g = (sx * by - bx * sy) / D, h = (ax * sy - sx * ay) / D, a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + h * p3[0], d = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + h * p3[1];
  return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + p0[0]) / w, (d * u + e * v + p0[1]) / w]; };
}
function xfMap() {
  if (xf.mode !== 'warp') return homog(xf.c);
  const b = t => { const u = 1 - t; return [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; };
  return (u, v) => { const U = b(u), V = b(v); let x = 0, y = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const k = V[i] * U[j]; x += k * xf.w[i * 4 + j][0]; y += k * xf.w[i * 4 + j][1]; } return [x, y]; };
}
function xfDraw() {
  const N = 24, f = xfMap(), g = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const p = f(j / N, i / N); g.push(p); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const d = new Float32Array(N * N * 24), B = xf.B; let k = 0;
  const v = (i, j) => { const p = g[i * (N + 1) + j]; d[k++] = p[0]; d[k++] = p[1]; d[k++] = (B.x + B.w * j / N) / doc.w; d[k++] = (B.y + B.h * i / N) / doc.h; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { v(i, j); v(i, j + 1); v(i + 1, j); v(i + 1, j); v(i, j + 1); v(i + 1, j + 1); }
  clearTex(W.stroke); const P = prog('mesh', MESH_VS, MESH_FS); target(W.stroke); gl.useProgram(P.p); setU(P, { uRes: [doc.w, doc.h], uT: W.fl, uNear: xf.near });
  gl.disable(gl.BLEND); gl.bindVertexArray(meshVao); gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, N * N * 6);
  const r = R.of(x0 - 2, y0 - 2, x1 + 2, y1 + 2); touch(R.join(xf.rect, r)); xf.rect = r;
}
function xfEnd(ok) {
  const x = xf; xf = null;
  if (ok && x.moved) { const r = R.join(R.of(x.B.x, x.B.y, x.B.x + x.B.w, x.B.y + x.B.h), x.rect); bakeStroke(r, x.l, W.backup); if (sel.on) selReset(); }
  else copyRect(W.backup, x.l.tex, R.full());
  clearTex(W.stroke); live.on = live.raw = live.noSel = false; belowOk = false; freeTex(W.fl); delete W.fl; touch(); uiTool(); uiThumb();
}
const xfMid = c => [(c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4];
function xfRot() { const a = toScr(...xf.c[0]), b = toScr(...xf.c[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = toScr(...xfMid(xf.c)); let dx = m[0] - c[0], dy = m[1] - c[1], L = Math.hypot(dx, dy) || 1; return { a: m, b: [m[0] + dx / L * 34, m[1] + dy / L * 34] }; }
function xfApply(fn) { xf.c = xf.c.map(fn); if (xf.w) xf.w = xf.w.map(fn); xf.moved = true; xfDraw(); }
function xfAct(k) {
  const m = xfMid(xf.c);
  if (k === 'fh') xfApply(p => [2 * m[0] - p[0], p[1]]);
  if (k === 'fv') xfApply(p => [p[0], 2 * m[1] - p[1]]);
  if (k === 'r45') { const c = Math.SQRT1_2; xfApply(p => [m[0] + (p[0] - m[0]) * c - (p[1] - m[1]) * c, m[1] + (p[0] - m[0]) * c + (p[1] - m[1]) * c]); }
  if (k === 'fit') { const s = Math.min(doc.w / xf.B.w, doc.h / xf.B.h), w = xf.B.w * s / 2, h = xf.B.h * s / 2, X = doc.w / 2, Y = doc.h / 2; xf.c = [[X - w, Y - h], [X + w, Y - h], [X + w, Y + h], [X - w, Y + h]]; xf.w = null; if (xf.mode === 'warp') xf.mode = 'uniform'; xf.moved = true; xfDraw(); }
  if (k === 'reset') { xf.c = boxC(xf.B); xf.w = null; if (xf.mode === 'warp') xf.mode = 'uniform'; xfDraw(); }
  if (k === 'snap') xf.snap = !xf.snap; if (k === 'near') { xf.near = !xf.near; xfDraw(); }
  uiTool();
}
function xfMode(m) { if (m === 'warp') { const f = homog(xf.c); xf.w = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) xf.w.push(f(j / 3, i / 3)); } else if (xf.mode === 'warp') { xf.c = [xf.w[0], xf.w[3], xf.w[15], xf.w[12]]; xf.w = null; } xf.mode = m; xfDraw(); uiTool(); }
function xfDrag(sx, sy) {
  const st = toDoc(sx, sy), c0 = xf.c.map(p => [...p]), w0 = xf.w && xf.w.map(p => [...p]), near = (p, r = 26) => Math.hypot(p[0] - sx, p[1] - sy) < r; let k = null;
  if (xf.mode === 'warp') { let bd = 30; xf.w.forEach((p, i) => { const q = toScr(...p), d = Math.hypot(q[0] - sx, q[1] - sy); if (d < bd) { bd = d; k = { t: 'w', i }; } }); }
  else if (near(xfRot().b)) k = { t: 'r' };
  else { xf.c.forEach((p, i) => { if (near(toScr(...p))) k = { t: 'c', i }; }); if (!k) for (let i = 0; i < 4; i++) { const a = xf.c[i], b = xf.c[(i + 1) % 4]; if (near(toScr((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), 20)) k = { t: 'e', i }; } }
  k = k || { t: 'm' }; const m0 = xfMid(c0);
  return {
    move(x, y) {
      const p = toDoc(x, y); let dx = p[0] - st[0], dy = p[1] - st[1]; xf.snaps = [];
      if (k.t === 'm') {
        if (xf.snap) { const e = 9 / view.s, xs = c0.map(q => q[0]), ys = c0.map(q => q[1]); const cand = (v, list, max) => { for (const a of list) for (const t of [0, max / 2, max]) if (Math.abs(a + v - t) < e) return [t - a, t]; return null; }; const X = cand(dx, [m0[0], Math.min(...xs), Math.max(...xs)], doc.w), Y = cand(dy, [m0[1], Math.min(...ys), Math.max(...ys)], doc.h); if (X) { dx = X[0]; xf.snaps.push([[X[1], 0], [X[1], doc.h]]); } if (Y) { dy = Y[0]; xf.snaps.push([[0, Y[1]], [doc.w, Y[1]]]); } }
        xf.c = c0.map(q => [q[0] + dx, q[1] + dy]); if (w0) xf.w = w0.map(q => [q[0] + dx, q[1] + dy]);
      } else if (k.t === 'w') { xf.w[k.i] = [w0[k.i][0] + dx, w0[k.i][1] + dy]; }
      else if (k.t === 'r') { let a = Math.atan2(p[1] - m0[1], p[0] - m0[0]) - Math.atan2(st[1] - m0[1], st[0] - m0[0]); if (xf.snap) { const q = Math.round(a / (Math.PI / 12)) * Math.PI / 12; if (Math.abs(a - q) < .035) a = q; } const c = Math.cos(a), s = Math.sin(a); xf.c = c0.map(q => [m0[0] + (q[0] - m0[0]) * c - (q[1] - m0[1]) * s, m0[1] + (q[0] - m0[0]) * s + (q[1] - m0[1]) * c]); xf.deg = Math.round(a * 180 / Math.PI); }
      else if (xf.mode === 'distort') { xf.c = c0.map(q => [...q]); for (const i of k.t === 'c' ? [k.i] : [k.i, (k.i + 1) % 4]) xf.c[i] = [c0[i][0] + dx, c0[i][1] + dy]; }
      else {
        // base local: esquina opuesta + dos lados
        const i = k.i, o = k.t === 'c' ? c0[(i + 2) % 4] : c0[(i + 3) % 4], u = k.t === 'c' ? c0[(i + 1) % 4] : c0[(i + 2) % 4], v = k.t === 'c' ? c0[(i + 3) % 4] : c0[i];
        const U = [u[0] - o[0], u[1] - o[1]], V = [v[0] - o[0], v[1] - o[1]], D = U[0] * V[1] - U[1] * V[0] || 1e-6, solve = q => [(q[0] * V[1] - q[1] * V[0]) / D, (U[0] * q[1] - U[1] * q[0]) / D];
        const e = solve([dx, dy]); let a = 1, b = 1;
        if (k.t === 'c') { a = 1 + e[0]; b = 1 + e[1]; if (xf.mode === 'uniform') { const w = Math.hypot(...U), h = Math.hypot(...V), s = 1 + (e[0] * w * w + e[1] * h * h) / (w * w + h * h); a = b = s; } } else { b = 1 + e[1]; if (xf.mode === 'uniform') a = b; }
        const lim = z => Math.abs(z) < .005 ? .005 : z; a = lim(a); b = lim(b);
        const O = k.t === 'e' && xf.mode === 'uniform' ? [o[0] + U[0] / 2, o[1] + U[1] / 2] : o;
        xf.c = c0.map(q => { const l = solve([q[0] - O[0], q[1] - O[1]]); return [O[0] + U[0] * l[0] * a + V[0] * l[1] * b, O[1] + U[1] * l[0] * a + V[1] * l[1] * b]; });
      }
      xf.moved = true; xfDraw();
    }, up() { xf.snaps = []; needFrame = true; }, cancel() { xf.c = c0; xf.w = w0; xfDraw(); }
  };
}

/* ---------- Ajustes ---------- */
const P_ = (k, label, min, max, def, unit = '%') => ({ k, label, min, max, def, unit });
const ADJ = [
  { id: 'hsb', g: 'Color', name: 'Tono, saturación, brillo', ps: [P_('h', 'Tono', -180, 180, 0, '°'), P_('s', 'Saturación', -100, 100, 0), P_('v', 'Brillo', -100, 100, 0)], run: v => fx(0, [v.h / 360, v.s / 100, v.v / 100, 0]) },
  { id: 'bal', g: 'Color', name: 'Balance de color', bal: true, ps: [P_('r', 'Cian – Rojo', -100, 100, 0), P_('g', 'Magenta – Verde', -100, 100, 0), P_('b', 'Amarillo – Azul', -100, 100, 0)], run: v => { const z = q => [v[q].r / 100, v[q].g / 100, v[q].b / 100, 0]; fx(1, z('lo'), z('mid'), z('hi')); } },
  { id: 'cur', g: 'Color', name: 'Curvas', curves: true, ps: [], run: v => fx(2, [0, 0, 0, 0], 0, 0, { uLut: lutTex(curveLut(v.c)) }) },
  { id: 'gmap', g: 'Color', name: 'Mapa de degradado', gmap: true, ps: [P_('a', 'Cantidad', 0, 100, 100)], run: v => fx(3, [v.a / 100, 0, 0, 0], 0, 0, { uLut: lutTex(gradLut(GRADS[v.g][1])) }) },
  { id: 'bc', g: 'Color', name: 'Brillo y contraste', ps: [P_('b', 'Brillo', -100, 100, 0), P_('c', 'Contraste', -100, 100, 0)], run: v => fx(14, [v.b / 100, v.c / 100, 0, 0]) },
  { id: 'foto', g: 'Color', name: 'Revelado', ps: [P_('t', 'Temperatura', -100, 100, 0), P_('m', 'Blanco y negro', 0, 100, 0), P_('v', 'Viñeta', 0, 100, 0)], run: v => fx(18, [v.m / 100, v.t / 100, v.v / 100, 0]) },
  { id: 'gau', g: 'Desenfoque', name: 'Desenfoque gaussiano', ps: [P_('r', 'Radio', 0, 100, 0)], run: v => v.r ? blur(W.backup, W.fx, .3 + (v.r / 100) ** 1.7 * doc.w * .05) : copyRect(W.backup, W.fx, R.full()) },
  { id: 'mov', g: 'Desenfoque', name: 'Desenfoque de movimiento', dir: true, ps: [P_('r', 'Distancia', 0, 100, 0), P_('a', 'Ángulo', -90, 90, 0, '°')], run: v => { const d = (v.r / 100) ** 1.4 * doc.w * .3, a = v.a * Math.PI / 180; fx(5, [Math.cos(a) * d, Math.sin(a) * d, 0, 0]); } },
  { id: 'per', g: 'Desenfoque', name: 'Desenfoque de perspectiva', center: true, ps: [P_('r', 'Fuerza', 0, 100, 0)], run: v => fx(6, [v.r / 100 * .6, 0, adj.cx, adj.cy]) },
  { id: 'noi', g: 'Efectos', name: 'Ruido', ps: [P_('r', 'Cantidad', 0, 100, 0), P_('s', 'Escala', 1, 12, 1, 'px'), P_('c', 'Color', 0, 1, 0, '')], run: v => fx(7, [v.r / 100, v.s, v.c, 0]) },
  { id: 'sha', g: 'Efectos', name: 'Enfocar', ps: [P_('r', 'Cantidad', 0, 100, 0)], run: v => fx(8, [v.r / 100, 0, 0, 0]) },
  { id: 'blo', g: 'Efectos', name: 'Resplandor', ps: [P_('r', 'Intensidad', 0, 100, 0), P_('u', 'Umbral', 0, 100, 55), P_('s', 'Tamaño', 1, 100, 35)], run: v => { fx(9, [0, v.u / 100, 0, 0]); copyRect(W.fx, work('tmp'), R.full()); blur(W.tmp, W.tmp, 2 + v.s / 100 * doc.w * .035); fx(10, [v.r / 100, 0, 0, 0], 0, 0, { uT2: W.tmp }); } },
  { id: 'gli', g: 'Efectos', name: 'Interferencia', ps: [P_('r', 'Cantidad', 0, 100, 0), P_('s', 'Bloque', 2, 80, 22, 'px'), P_('z', 'Variación', 0, 50, 7, '')], run: v => fx(11, [v.r / 100, v.s, v.z, 0]) },
  { id: 'hal', g: 'Efectos', name: 'Semitono', ps: [P_('r', 'Punto', 3, 60, 12, 'px'), P_('m', 'Tipo: color, gris, tinta', 0, 2, 0, '')], run: v => fx(12, [v.r, v.m, 0, 0]) },
  { id: 'cro', g: 'Efectos', name: 'Aberración cromática', ps: [P_('r', 'Cantidad', 0, 100, 0), P_('m', 'Desplazar en paralelo', 0, 1, 0, '')], run: v => fx(13, v.m ? [v.r / 100 * doc.w * .02, v.r / 100 * doc.w * .008, 1, 0] : [v.r / 100, 0, 0, 0]) },
  { id: 'pos', g: 'Efectos', name: 'Posterizar', ps: [P_('n', 'Niveles', 2, 16, 6, '')], run: v => fx(16, [v.n, 0, 0, 0]) },
  { id: 'pix', g: 'Efectos', name: 'Pixelar', ps: [P_('n', 'Tamaño', 2, 120, 16, 'px')], run: v => fx(17, [v.n, 0, 0, 0]) },
  { id: 'liq', g: 'Deformar', name: 'Licuar', liq: true, ps: [P_('size', 'Tamaño', 10, 1000, 240, 'px'), P_('k', 'Fuerza', 1, 100, 60), P_('amt', 'Resultado', 0, 100, 100)] }
];
const LIQ = ['Empujar', 'Girar a la derecha', 'Girar a la izquierda', 'Pellizcar', 'Expandir', 'Cristales', 'Reconstruir'];
const GRADS = [['Brasa', ['#170b1f', '#7a1f3d', '#e8542f', '#ffe3a1']], ['Marea', ['#071a2c', '#17587a', '#6fc3bd', '#f4f1d8']], ['Bosque', ['#10180f', '#37552d', '#a5b357', '#f7f0c6']], ['Malva', ['#1b1330', '#6b3f86', '#e58fae', '#ffeede']], ['Cianotipo', ['#0a2145', '#2c62a0', '#a9cbe4', '#ffffff']], ['Sepia', ['#1d120a', '#76502f', '#cfa877', '#fbf1df']], ['Risografía', ['#2a3fbd', '#ff5b6e', '#ffd84a']], ['Noche', ['#05060d', '#28306b', '#9a5fc0', '#ffd0c2']], ['Blanco y negro', ['#000000', '#ffffff']], ['Negativo', ['#ffffff', '#000000']]];
function fx(k, a, b, c, t = {}) { pass('fx', work('fx'), null, { uT: W.backup, uRes: [doc.w, doc.h], uK: k, a, b: b || [0, 0, 0, 0], c: c || [0, 0, 0, 0], ...t }); }
let lutT = null;
function lutTex(d) { lutT = lutT || tex(256, 1); upload(lutT, d); return lutT; }
function gradLut(cs) { const d = new Uint8Array(1024); for (let i = 0; i < 256; i++) { const t = i / 255 * (cs.length - 1), k = Math.min(cs.length - 2, t | 0), a = hexRgb(cs[k]), b = hexRgb(cs[k + 1]); for (let j = 0; j < 3; j++) d[i * 4 + j] = lerp(a[j], b[j], t - k) * 255; d[i * 4 + 3] = 255; } return d; }
function curveFn(p) {             // cúbica monótona por los puntos
  p = [...p].sort((a, b) => a[0] - b[0]); const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-4, p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, a = t * t, b = a * t; return clamp((2 * b - 3 * a + 1) * p[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * p[i + 1][1] + (b - a) * h * m[i + 1]); };
}
function curveLut(c) { const f = c.map(curveFn), d = new Uint8Array(1024); for (let i = 0; i < 256; i++) for (let j = 0; j < 4; j++) d[i * 4 + j] = j === 3 ? 255 : f[0](f[j + 1](i / 255)) * 255; return d; }
function adjStart(id) {
  finishTools(); if (!canPaint()) return; const def = ADJ.find(a => a.id === id), l = act();
  if (def.liq && !HF) return toast('Este dispositivo no admite licuar');
  copyRect(tgt(l), work('backup'), R.full()); work('fx');
  const v = {}; def.ps.forEach(p => v[p.k] = p.def);
  if (def.bal) { v.zone = 'mid'; for (const z of ['lo', 'mid', 'hi']) v[z] = { r: 0, g: 0, b: 0 }; }
  if (def.curves) { v.ch = 0; v.c = [0, 1, 2, 3].map(() => [[0, 0], [1, 1]]); const d = readTex(l.tex); v.hist = new Float32Array(256); let m = 1; for (let i = 0; i < d.length; i += 64) if (d[i + 3]) { const q = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) * 255 / d[i + 3] | 0; if (++v.hist[Math.min(q, 255)] > m) m = v.hist[Math.min(q, 255)]; } v.hist = v.hist.map(x => Math.sqrt(x / m)); }
  if (def.gmap) v.g = 0;
  adj = { def, l, v, cx: .5, cy: .5, pencil: false, kind: 0, used: false };
  if (def.liq) { adj.pencil = true; const w = Math.ceil(doc.w / 2), h = Math.ceil(doc.h / 2); adj.m = tex(w, h, true); adj.mt = tex(w, h, true); clearTex(adj.m); }
  else adjRun(); uiTool(); closePanel();
}
let adjReq = false;
function adjSet(k, val) { if (adj.def.bal) adj.v[adj.v.zone][k] = val; else adj.v[k] = val; adjLater(); }
function adjLater() { if (adjReq) return; adjReq = true; requestAnimationFrame(() => { adjReq = false; if (adj) adj.def.liq ? (liqDirty = R.full(), needFrame = true) : adjRun(); }); }
function adjRun() { adj.used = true; adj.def.run(adj.v); adjMix(R.full()); }
function adjMix(r) { const t = tgt(adj.l); pass('mixfx', t, r, { uA: W.backup, uF: W.fx, uS: W.stroke, uSel: sel.on ? W.sel : null, uHasSel: sel.on, uPencil: adj.pencil && !adj.def.liq, uLock: adj.l.alpha && !adj.l.editMask }); touch(r); }
function adjPencil(on) { adj.pencil = on; clearTex(W.stroke); adjMix(R.full()); uiTool(); }
function adjEnd(ok) {
  const a = adj, t = tgt(a.l); if (a.def.liq && liqDirty) liqRender(); adj = null; liqDirty = null;
  if (ok && a.used) { t.rev++; pushH(pixelEntry(t, R.full(), W.backup)); frameSnap(); } else copyRect(W.backup, t, R.full());
  if (a.m) { freeTex(a.m); freeTex(a.mt); } clearTex(W.stroke); touch(); uiTool(); uiThumb();
}
function adjPeek(on) { if (!adj) return; if (on) { copyRect(W.backup, tgt(adj.l), R.full()); touch(); } else if (adj.def.liq) { liqDirty = R.full(); needFrame = true; } else adjMix(R.full()); }
function liqDab(x, y, vx, vy, pr) {
  const s = adj.v.size, k = adj.v.k / 100 * pr, h = s / 2, r = R.of(x - h, y - h, x + h, y + h); if (!r) return; adj.used = true;
  const q = R.of(r.x / 2 - 1, r.y / 2 - 1, (r.x + r.w) / 2 + 1, (r.y + r.h) / 2 + 1, adj.m.w, adj.m.h), e = Math.ceil(Math.hypot(vx, vy) / 2 + s * .04 + 3), g = R.of(q.x - e, q.y - e, q.x + q.w + e, q.y + q.h + e, adj.m.w, adj.m.h);
  copyRect(adj.m, adj.mt, g); pass('liq', adj.m, q, { uT: adj.mt, uRes: [doc.w, doc.h], uP: [x, y], uV: [vx * k, vy * k], uSize: s, uK: k, uKind: adj.kind }); liqDirty = R.join(liqDirty, r);
}
function liqRender() { const r = liqDirty; liqDirty = null; if (!adj || !adj.m) return; pass('liqshow', W.fx, r, { uT: W.backup, uM: adj.m, uRes: [doc.w, doc.h], uAmt: adj.v.amt / 100 }); adjMix(r); }

/* ---------- Relleno arrastrando el color ---------- */
let fillTol = .12;
function dropAt(x, y) {
  x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return false;
  finishTools(); if (!canPaint()) return false;
  const l = act(), src = doc.layers.find(q => q.ref) || l;
  drop = { l, d: readTex(src === l ? tgt(l) : src.tex), x, y }; Object.assign(live, { on: true, op: 1, wet: 0, mode: 0, erase: false, clone: false, noSel: false, raw: false }); cacheBelow(); dropRun(); uiTool(); return true;
}
function dropRun() { maskToStroke(flood(drop.d, doc.w, doc.h, drop.x, drop.y, fillTol), hexRgb(color.cur)); touch(); }
function dropEnd(ok) { const d = drop; drop = null; if (ok) { bakeStroke(R.full(), d.l); useColor(); frameSnap(); } clearTex(W.stroke); live.on = false; belowOk = false; touch(); uiTool(); uiThumb(); }
function fillAll(l = act(), hex = color.cur) { const t = tgt(l), e = pixelEntry(t, R.full(), t); if (sel.on) pass('fill', t, null, { uSel: W.sel, uC: [...hexRgb(hex), 1] }, true); else clearTex(t, null, [...hexRgb(hex), 1]); t.rev++; pushH(e); touch(); uiThumb(); }
function clearLayer(l = act()) { if (l.lock) return toast('La capa está bloqueada'); const t = tgt(l), e = pixelEntry(t, R.full(), t); if (sel.on) { copyRect(t, W.tmp, R.full()); pass('selcut', t, null, { uL: W.tmp, uSel: W.sel, uInv: true }); } else clearTex(t, null, t === l.mask ? [1, 1, 1, 1] : [0, 0, 0, 0]); t.rev++; pushH(e); touch(); uiThumb(); }

/* ---------- Copiar y pegar ---------- */
let clip = null;
function copySel(cut, all) {
  const l = act(), src = all ? W.comp : l.tex; freeTex(clip); clip = tex(doc.w, doc.h);
  if (sel.on) pass('selcut', clip, null, { uL: src, uSel: W.sel }); else copyRect(src, clip, R.full());
  if (cut) clearLayer(l); toast(cut ? 'Cortado' : 'Copiado');
}
function paste() { if (!clip) return toast('No hay nada copiado'); if (!roomFor()) return; const c = clip; struct(() => { const l = newLayer('Pegado'); pass('copy', l.tex, null, { uT: c }); l.tex.rev = 1; insertLayer(l); }); setTool('xform'); }
function dupSel() { if (!sel.on) return; copySel(false); if (!roomFor()) return; struct(() => { const l = newLayer('Desde selección'); copyRect(clip, l.tex, R.full()); l.tex.rev = 1; insertLayer(l); }); selReset(); }

/* ---------- Cuentagotas ---------- */
function pick(x, y) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return null; const d = readTex(W.comp, { x, y, w: 1, h: 1 }); return d[3] ? rgbHex(d[0] / d[3], d[1] / d[3], d[2] / d[3]) : null; }
function eyedrop(sx, sy) {
  const el = $('loupe'); const go = (x, y) => { const c = pick(...toDoc(x, y)); el.hidden = false; el.style.transform = `translate(${x - 62}px,${y - 62 - 50}px)`; el.style.setProperty('--a', c || color.cur); el.style.setProperty('--b', color.cur); el.c = c; }; go(sx, sy);
  return { move: go, up() { el.hidden = true; if (el.c) setColor(el.c); }, cancel() { el.hidden = true; } };
}

/* ---------- Entradas: lápiz, dedos y ratón ---------- */
const ptr = new Map(); let A = null, G = null, space = false, eyeNext = false, fillTap = false;
const fingerOK = () => set.finger === 'on' || (set.finger === 'auto' && !set.pen);
const alt = e => e.altitudeAngle ?? (e.tiltX || e.tiltY ? Math.PI / 2 - Math.atan(Math.hypot(Math.tan(e.tiltX * Math.PI / 180), Math.tan(e.tiltY * Math.PI / 180))) : 1.57);
const azi = e => e.azimuthAngle ?? (e.tiltX || e.tiltY ? Math.atan2(Math.tan(e.tiltY * Math.PI / 180), Math.tan(e.tiltX * Math.PI / 180)) : 0);
const pres = e => e.pointerType === 'pen' ? Math.pow(e.pressure || .02, set.press) : .62;
function begin(e) {
  const x = e.clientX, y = e.clientY;
  if (eyeNext) { eyeNext = false; uiTool(); return eyedrop(x, y); }
  if (guideEdit) return guideDrag(x, y);
  if (xf) return xfDrag(x, y);
  if (adj && adj.def.liq) return liqAct(x, y, e);
  if (adj && !adj.pencil) return adjDrag(x, y);
  if (drop) { if (!fillTap) { dropEnd(true); return { move() { }, up() { }, cancel() { } }; } }
  if (fillTap && (tool === 'brush' || drop)) { const p = toDoc(x, y); return { move() { }, up() { dropAt(...p); }, cancel() { } }; }
  if (tool === 'select') return selDrag(x, y);
  if (tool === 'clone' && !clone.src) { clone.src = toDoc(x, y); needFrame = true; toast('Origen fijado. Pinta donde quieras clonar'); return { move(x, y) { clone.src = toDoc(x, y); needFrame = true; }, up() { }, cancel() { } }; }
  if (tool === 'clone' && Math.hypot(toScr(...clone.src)[0] - x, toScr(...clone.src)[1] - y) < 20) return { move(x, y) { clone.src = toDoc(x, y); needFrame = true; }, up() { }, cancel() { } };
  return paintAct(e);
}
function paintAct(e) {
  if (!canPaint()) return null;
  const b = curBrush(), [x, y] = toDoc(e.clientX, e.clientY), o = { size: curSize(), op: curOp(), color: color.cur, pen: e.pointerType === 'pen', erase: tool === 'erase', smudge: tool === 'smudge' };
  if (tool === 'clone') { copyRect(tgt(act()), work('backup'), R.full()); o.clone = true; o.off = [(clone.src[0] - x) / doc.w, (clone.src[1] - y) / doc.h]; }
  if (adj) Object.assign(o, { fxMask: true, erase: false, smudge: false, onRect: r => adjMix(r), onEnd: () => { live.on = false; belowOk = false; adj.used = true; } });
  strokeStart(adj ? { ...b, wetOn: 0 } : b, o); S.assist = assistFor(x, y);
  strokePoint(x, y, pres(e), alt(e), azi(e), e.timeStamp);
  let hx = e.clientX, hy = e.clientY, timer = 0, q = null, q0 = null, base = null, moved = 0, last = [x, y];
  const arm = () => { clearTimeout(timer); timer = setTimeout(hold, set.hold); };
  const hold = () => {
    if (!S || adj || S.assist || moved < 24 || tool === 'smudge' || tool === 'clone') return; const f = fitShape(S.pts); if (!f) return;
    q = q0 = f; base = last; strokeRedo(shapePath(q)); needFrame = true; toast({ line: 'Línea', ell: 'Elipse', rect: 'Rectángulo', poly: 'Polígono', arc: 'Arco' }[f.kind] + ' · otro dedo la hace perfecta');
  };
  const adapt = ([X, Y]) => {
    if (q0.kind === 'line') q = { ...q0, pts: [q0.pts[0], { x: X, y: Y }] };
    else { const c = q0.pts ? q0.pts.reduce((a, p) => [a[0] + p.x / q0.pts.length, a[1] + p.y / q0.pts.length], [0, 0]) : [q0.cx, q0.cy], r0 = Math.hypot(base[0] - c[0], base[1] - c[1]) || 1, k = Math.hypot(X - c[0], Y - c[1]) / r0, t = Math.atan2(Y - c[1], X - c[0]) - Math.atan2(base[1] - c[1], base[0] - c[0]), C = Math.cos(t) * k, Z = Math.sin(t) * k;
      q = q0.pts ? { ...q0, pts: q0.pts.map(p => ({ x: c[0] + (p.x - c[0]) * C - (p.y - c[1]) * Z, y: c[1] + (p.x - c[0]) * Z + (p.y - c[1]) * C })) } : { ...q0, rx: q0.rx * k, ry: q0.ry * k, th: q0.th + t }; }
    strokeRedo(shapePath(self.perfect ? perfect(q) : q));
  };
  const self = {
    paint: true, perfect: false,
    move(X, Y, evs) {
      const d = Math.hypot(X - hx, Y - hy); if (d > 4) { moved += d; hx = X; hy = Y; if (!q) arm(); }
      last = toDoc(X, Y);
      if (q) { if (d > 4) adapt(last); return; }
      for (const v of evs) { const p = toDoc(v.clientX, v.clientY); strokePoint(p[0], p[1], pres(v), alt(v), azi(v), v.timeStamp); }
      if (tool === 'clone') { clone.now = [clone.src[0] + last[0] - x, clone.src[1] + last[1] - y]; needFrame = true; }
    },
    second() { if (q) { self.perfect = true; adapt(last); return true; } return false; },
    up() { clearTimeout(timer); clone.now = null; strokeEnd(); if (!adj && !o.clone) useColor(); if (q) shapeChip(self.perfect ? perfect(q) : q); },
    cancel() { clearTimeout(timer); clone.now = null; strokeCancel(); if (adj) adjMix(R.full()); }
  };
  return self;
}
function redoShape(q, raw) {      // sustituye la última forma por otra versión
  const s = lastStroke; if (!s || !hist.at) return; hist.list[--hist.at].undo();
  strokeStart(raw ? curBrush(s.o.erase ? 'erase' : 'brush') : s.b, { ...s.o, bk: undefined });
  if (raw) for (const p of raw) strokePoint(p.x, p.y, p.p, p.alt, p.az, p.t); else { S.noTaper = true; for (const p of shapePath(q)) strokePoint(p.x, p.y, p.p, 1.57, 0, 0); }
  strokeEnd();
}
function adjDrag(x, y) {
  const p = adj.def.ps[0], v = adj.def.bal ? adj.v[adj.v.zone] : adj.v;
  if (adj.def.center) { const c = toScr(adj.cx * doc.w, adj.cy * doc.h); if (Math.hypot(c[0] - x, c[1] - y) < 34) return { move(X, Y) { const d = toDoc(X, Y); adj.cx = clamp(d[0] / doc.w); adj.cy = clamp(d[1] / doc.h); adjLater(); }, up() { }, cancel() { } }; }
  if (!p) return null; const s = v[p.k];
  return { move(X, Y) { if (adj.def.dir) { const dx = X - x, dy = Y - y, a = Math.atan2(dy, dx) * 180 / Math.PI; adj.v.a = Math.round(a > 90 ? a - 180 : a < -90 ? a + 180 : a); adj.v.r = clamp(Math.round(Math.hypot(dx, dy) / 4), 0, 100); } else v[p.k] = clamp(Math.round(s + (X - x) / vw * (p.max - p.min) * 1.2), p.min, p.max); adjLater(); uiAdjVals(); }, up() { }, cancel() { } };
}
function liqAct(x, y, e) {
  let l = toDoc(x, y), pr = pres(e) * 1.4, on = true; const tick = () => { if (!on || !adj) return; if (adj.kind) liqDab(l[0], l[1], 0, 0, pr); requestAnimationFrame(tick); }; tick();
  return { move(X, Y, evs) { const ev = evs[evs.length - 1]; pr = pres(ev) * 1.4; const p = toDoc(X, Y), d = Math.hypot(p[0] - l[0], p[1] - l[1]); if (!adj.kind) { const n = Math.max(1, Math.ceil(d / (adj.v.size * .06))); for (let i = 1; i <= n; i++) liqDab(lerp(l[0], p[0], i / n), lerp(l[1], p[1], i / n), (p[0] - l[0]) / n, (p[1] - l[1]) / n, pr); } l = p; }, up() { on = false; }, cancel() { on = false; } };
}
const selo = { kind: 'free', op: 'add', tol: .15 };
function selDrag(x, y) {
  const p0 = toDoc(x, y), sub = selo.op === 'sub';
  if (selo.kind === 'auto') {
    const px = p0.map(Math.floor); if (px[0] < 0 || px[1] < 0 || px[0] >= doc.w || px[1] >= doc.h) return null;
    const src = doc.layers.find(l => l.ref) || act(), d = readTex(src.tex), base = document.createElement('canvas'); base.width = doc.w; base.height = doc.h; base.getContext('2d').drawImage(selCanvas(), 0, 0); const t0 = selo.tol; let busyF = false;
    const run = () => { const c = selCanvas().getContext('2d'); c.clearRect(0, 0, doc.w, doc.h); c.drawImage(base, 0, 0); selFromMask(flood(d, doc.w, doc.h, px[0], px[1], selo.tol), sub); }; run();
    return { move(X) { if (Math.abs(X - x) < 8 || busyF) return; busyF = true; requestAnimationFrame(() => { busyF = false; selo.tol = clamp(t0 + (X - x) / vw, 0, 1); toast('Umbral ' + Math.round(selo.tol * 100) + ' %'); run(); }); }, up() { }, cancel() { } };
  }
  if (selo.kind === 'free') {
    if (lasso && lasso.poly) { const s = toScr(...lasso.pts[0]); if (Math.hypot(s[0] - x, s[1] - y) < 24 && lasso.pts.length > 2) { lassoClose(sub); return null; } } else lasso = { pts: [], poly: true };
    lasso.pts.push(p0); needFrame = true; let far = 0;
    return { move(X, Y, evs) { far = Math.max(far, Math.hypot(X - x, Y - y)); if (far > 5) for (const v of evs) lasso.pts.push(toDoc(v.clientX, v.clientY)); needFrame = true; }, up() { const s = toScr(...lasso.pts[0]), z = toScr(...lasso.pts[lasso.pts.length - 1]); if (far > 40 && Math.hypot(s[0] - z[0], s[1] - z[1]) < 50) lassoClose(sub); needFrame = true; }, cancel() { lasso = null; needFrame = true; } };
  }
  lasso = { pts: [p0], box: true }; let q = p0; const self = {
    sq: false, move(X, Y) { q = toDoc(X, Y); let w = q[0] - p0[0], h = q[1] - p0[1]; if (self.sq) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; } self.r = [p0[0], p0[1], w, h]; lasso.pts = selo.kind === 'rect' ? [p0, [p0[0] + w, p0[1]], [p0[0] + w, p0[1] + h], [p0[0], p0[1] + h]] : Array.from({ length: 64 }, (_, i) => [p0[0] + w / 2 + Math.cos(i / 32 * Math.PI) * w / 2, p0[1] + h / 2 + Math.sin(i / 32 * Math.PI) * h / 2]); needFrame = true; },
    second() { self.sq = true; return true; }, up() { const r = self.r; const pts = lasso.pts; lasso = null; if (r && Math.abs(r[2]) > 2 && Math.abs(r[3]) > 2) selPath(c => pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)), sub); needFrame = true; }, cancel() { lasso = null; needFrame = true; }
  }; return self;
}
function lassoClose(sub = selo.op === 'sub') { const p = lasso && lasso.pts; lasso = null; if (p && p.length > 2) selPath(c => p.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)), sub); needFrame = true; }
function guideDrag(x, y) {
  let v = guide, kx = 'cx', ky = 'cy';
  if (guide.kind === 'persp') { v = guide.vps.find(p => { const s = toScr(p.x * doc.w, p.y * doc.h); return Math.hypot(s[0] - x, s[1] - y) < 30; }); if (!v) { if (guide.vps.length > 2) return null; const d = toDoc(x, y); v = { x: d[0] / doc.w, y: d[1] / doc.h }; guide.vps.push(v); } kx = 'x'; ky = 'y'; }
  const go = (X, Y) => { const d = toDoc(X, Y); v[kx] = d[0] / doc.w; v[ky] = d[1] / doc.h; needFrame = true; }; go(x, y); return { move: go, up() { changed(); }, cancel() { } };
}

function down(e) {
  e.preventDefault(); closePanel(); hideChip(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (e.pointerType === 'touch') {
    if (Math.max(e.width || 0, e.height || 0) > 90) return;   // la palma
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (A && A.pen) return;                                  // palma apoyada mientras dibuja el lápiz
    if (G) { gestAdd(); return; }
    if (ptr.size >= 2) {
      if (A && A.act && A.act.second && A.act.second()) return;
      if (A && performance.now() - A.t > 500 && A.dist > 60) return;
      if (A) { clearTimeout(A.eye); A.act && A.act.cancel(); A = null; } gestStart(); return;
    }
    if (!fingerOK() && !xf && !(adj && !adj.pencil) && tool !== 'select' && !guideEdit && !eyeNext) { A = { id: e.pointerId, t: performance.now(), dist: 0, act: null, x: e.clientX, y: e.clientY }; armEye(e); return; }
  } else if (e.pointerType === 'pen') {
    if (!set.pen) { set.pen = true; saveSet(); if (set.finger === 'auto') toast('Lápiz detectado: los dedos ahora solo mueven el lienzo'); }
    if (A && A.act) A.act.cancel(); A = null; G = null; ptr.clear();
  } else if (e.button === 1 || space) { const v0 = { ...view }, x = e.clientX, y = e.clientY; A = { id: e.pointerId, t: 0, dist: 0, act: { move(X, Y) { view.x = v0.x + X - x; view.y = v0.y + Y - y; needFrame = true; }, up() { }, cancel() { } } }; stage.setPointerCapture(e.pointerId); return; }
  else if (e.button) return;
  if (A) return; try { stage.setPointerCapture(e.pointerId); } catch { }
  A = { id: e.pointerId, pen: e.pointerType === 'pen', t: performance.now(), dist: 0, x: e.clientX, y: e.clientY, act: null };
  if (e.altKey) A.act = eyedrop(e.clientX, e.clientY); else { A.act = begin(e); if (e.pointerType === 'touch') armEye(e); }
  hover.x = e.clientX; hover.y = e.clientY; if (e.pointerType === 'touch') hover.on = false;
}
function armEye(e) { const a = A, x = e.clientX, y = e.clientY; if (!set.eyeHold || xf || adj || drop || guideEdit || tool === 'select') return; a.eye = setTimeout(() => { if (A !== a || a.dist > 8 || G) return; a.act && a.act.cancel(); a.act = eyedrop(x, y); }, 520); }
function move(e) {
  const p = ptr.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
  if (G) { if (p) gestMove(); return; }
  if (!A || A.id !== e.pointerId) { if (e.pointerType !== 'touch' && !e.buttons) { hover.on = true; hover.x = e.clientX; hover.y = e.clientY; needFrame = true; } return; }
  e.preventDefault(); A.dist = Math.max(A.dist, Math.hypot(e.clientX - A.x, e.clientY - A.y));
  let ev = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!ev || !ev.length) ev = [e];
  hover.x = e.clientX; hover.y = e.clientY; if (hover.on) needFrame = true;
  A.act && A.act.move(e.clientX, e.clientY, ev);
}
let lastPen = -1e4;
function up(e) {
  if (e.pointerType === 'pen') lastPen = performance.now();
  ptr.delete(e.pointerId); if (G) { gestUp(); return; }
  if (!A || A.id !== e.pointerId) return; const a = A; A = null; clearTimeout(a.eye);
  if (a.act) e.type === 'pointercancel' ? a.act.cancel() : a.act.up();
}
function gestStart() { G = { t: performance.now(), n: 0, moved: false, v: null, k: 0, rev: 0, dir: 0, sum: 0 }; gestAdd(); }
function gestAdd() {
  G.n = Math.max(G.n, ptr.size); gestBase(); clearInterval(G.iv); clearTimeout(G.to); const g = G;
  g.to = setTimeout(() => { if (G !== g || g.moved || ptr.size < 2 || g.n > 3) return; g.held = true; const f = g.n === 2 ? undo : redo; f(); g.iv = setInterval(f, 130); }, 650);
}
function gestBase() { const q = [...ptr.values()]; G.pts = q.map(p => ({ x: p.x, y: p.y })); G.v0 = { ...view }; const a = q[0], b = q[1]; if (a && b) { G.d0 = Math.hypot(a.x - b.x, a.y - b.y); G.a0 = Math.atan2(b.y - a.y, b.x - a.x); G.m0 = [(a.x + b.x) / 2, (a.y + b.y) / 2]; } G.lx = q[0] && q[0].x; }
function gestMove() {
  const q = [...ptr.values()]; if (!G.moved && q.some(p => Math.hypot(p.x - p.x0, p.y - p.y0) > 9)) { G.moved = true; clearTimeout(G.to); if (!G.held) gestBase(); }
  if (!G.moved || G.held) return;
  if (G.n === 2 && q.length === 2) {
    const [a, b] = q, d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), m = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    let k = d / (G.d0 || 1), r = an - G.a0; const s = clamp(G.v0.s * k, .02, 40); k = s / G.v0.s; let R1 = G.v0.r + r; const sn = Math.round(R1 / (Math.PI / 2)) * Math.PI / 2; if (Math.abs(R1 - sn) < .045) R1 = sn; r = R1 - G.v0.r;
    const dx = G.v0.x - G.m0[0], dy = G.v0.y - G.m0[1], c = Math.cos(r) * k, z = Math.sin(r) * k; view.s = s; view.r = R1; view.x = m[0] + dx * c - dy * z; view.y = m[1] + dx * z + dy * c; G.k = k; needFrame = true;
  } else if (G.n === 3 && q[0]) { const dx = q[0].x - G.lx; if (Math.abs(dx) > 14) { const dir = Math.sign(dx); if (G.dir && dir !== G.dir) G.rev++; G.dir = dir; G.lx = q[0].x; } G.dy = q[0].y - G.pts[0].y; }
}
function gestUp() {
  clearInterval(G.iv); clearTimeout(G.to); if (ptr.size) { if (ptr.size === 1 && G.n === 2) return; return; } const g = G, dt = performance.now() - g.t; G = null;
  if (g.held) return;
  if (performance.now() - lastPen < 350) return;
  if (!g.moved && dt < 420) { if (g.n === 2) undo(); else if (g.n === 3) redo(); else if (g.n >= 4) cleanUI(); }
  else if (g.n === 2 && dt < 260 && g.k && g.k < .8) fitView();
  else if (g.n === 3) { if (g.rev >= 2) { clearLayer(); toast('Capa vaciada'); } else if (g.dy > 70) clipMenu(); }
}
for (const [t, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) stage.addEventListener(t, f);
stage.addEventListener('pointerleave', () => { hover.on = false; needFrame = true; });
for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dblclick']) stage.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
stage.addEventListener('wheel', e => {
  e.preventDefault(); if (e.ctrlKey || e.metaKey || !e.shiftKey && Math.abs(e.deltaY) >= 50 && !e.deltaX) { const k = Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .002)), s = clamp(view.s * k, .02, 40), q = s / view.s; view.x = e.clientX + (view.x - e.clientX) * q; view.y = e.clientY + (view.y - e.clientY) * q; view.s = s; } else { view.x -= e.deltaX; view.y -= e.deltaY; } needFrame = true;
}, { passive: false });
