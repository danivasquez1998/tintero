// Tintero · del movimiento del lápiz a los sellos de pincel.
const guide = { on: false, kind: 'grid', size: 128, sym: 'v', rot: false, vps: [], ang: 0, cx: .5, cy: .5, op: .6 };
const SF = 12;          // floats por sello
let S = null;           // trazo en curso

function symList() {
  if (!guide.on || guide.kind !== 'sym' || !act().assist) return [[1, 0, 0, 1]];
  const m = guide.rot;
  if (guide.sym === 'v') return [[1, 0, 0, 1], m ? [-1, 0, 0, -1] : [-1, 0, 0, 1]];
  if (guide.sym === 'h') return [[1, 0, 0, 1], m ? [-1, 0, 0, -1] : [1, 0, 0, -1]];
  if (guide.sym === 'q') return m ? [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]] : [[1, 0, 0, 1], [-1, 0, 0, 1], [1, 0, 0, -1], [-1, 0, 0, -1]];
  const o = [];
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); if (m || i % 2 === 0) o.push([c, s, -s, c]); else { const q = (i + 1) * Math.PI / 4, C = Math.cos(q), Z = Math.sin(q); o.push([C, Z, Z, -C]); } }
  return o;
}
function strokeStart(b, o) {      // o: {size, op, color, erase, smudge, clone, pen, target}
  const l = act();
  const wetB = (o.smudge || b.wetOn) && !o.erase && !o.clone;
  const c = hexRgb(o.color || '#000000');
  if (b.kJ) { const h = rgbHsv(...c); h[0] = (h[0] + (Math.random() - .5) * b.kJ + 1) % 1; c.splice(0, 3, ...hsvRgb(...h)); }
  S = { b, o, l, wetB, c, pts: [], sm: null, last: null, prevMid: null, left: 0, dist: 0, n: 0, buf: new Float32Array(SF * 512), dd: [], sent: 0, rect: null, dabs: [], seen: symList(), off: [0, 0], roll: 0, total: 0, prev: null, pSm: null, t0: performance.now() };
  if (wetB) { copyRect(tgt(l), work('backup'), R.full()); if (sel.on) work('sel'); }
  else {
    Object.assign(live, { on: !o.fxMask, op: o.op * b.op, wet: o.erase ? 0 : b.wet, mode: o.erase || o.clone ? 0 : b.mode, erase: !!o.erase, clone: !!o.clone, off: o.off || [0, 0], noSel: false, raw: false });
  }
  if (o.bk === undefined) cacheBelow(); else belowOk = o.bk;
  return S;
}
function strokePoint(x, y, p = .6, alt = 1.57, az = 0, t = performance.now()) {
  if (!S) return;
  const P = { x, y, p, alt, az, t };
  S.pts.push(P);
  if (S.assist) [P.x, P.y] = S.assist(P.x, P.y);
  if (!S.sm) { S.sm = { ...P }; S.last = { ...P }; S.mid = { ...P }; S.fresh = true; return; }
  const k = 1 - S.b.str * .93, q = S.sm;
  const N = { x: lerp(q.x, P.x, k), y: lerp(q.y, P.y, k), p: lerp(q.p, p, .55), alt: lerp(q.alt, alt, .5), az, t };
  const dt = Math.max(1, t - q.t), v = Math.hypot(N.x - q.x, N.y - q.y) / dt; S.v = lerp(S.v || 0, v, .2);
  if (Math.hypot(N.x - q.x, N.y - q.y) < .25) { S.sm.p = N.p; return; }
  segment(q, N); S.sm = N;
}
function segment(a, b) {          // curva cuadrática entre puntos medios
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: (a.p + b.p) / 2, alt: (a.alt + b.alt) / 2, az: b.az };
  walk(S.mid, a, m); S.mid = m;
}
function walk(p0, c, p1) {
  const len = Math.hypot(c.x - p0.x, c.y - p0.y) + Math.hypot(p1.x - c.x, p1.y - c.y); if (len < 1e-3) return;
  const n = Math.max(2, Math.ceil(len / 1.5)); let px = p0.x, py = p0.y;
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t, x = u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, y = u * u * p0.y + 2 * u * t * c.y + t * t * p1.y;
    const d = Math.hypot(x - px, y - py); if (!d) continue; const ang = Math.atan2(y - py, x - px);
    if (S.fresh) { S.fresh = false; S.ang = ang; dab(p0.x, p0.y, p0.p, p0.alt, p0.az); }
    let da = ang - S.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); S.ang += da * .35;
    let s = S.left;
    while (s <= d) { const k = s / d; S.dist += S.step; dab(lerp(px, x, k), lerp(py, y, k), lerp(p0.p, p1.p, t), lerp(p0.alt, p1.alt, t), p1.az); s += S.step; }
    S.left = s - d; px = x; py = y;
  }
}
function dab(x, y, p, alt, az) {
  const b = S.b, o = S.o, pr = Math.pow(clamp(p), b.pC), tilt = clamp((1.05 - alt) / .8);
  let size = o.size * lerp(1, Math.max(.03, pr * 1.15), b.pS) * (1 + tilt * b.tS) / (1 + (S.v || 0) * b.vS);
  let al = b.flow * lerp(1, clamp(pr * 1.35), b.pO) * lerp(1, .35, tilt * b.tO);
  if (b.fade) al *= Math.max(0, 1 - b.fade * S.dist / (o.size * 40 + 1));
  const T = S.noTaper || o.pen ? 0 : 1, ti = b.ti * o.size * T;
  if (ti && S.dist < ti) { const k = S.dist / ti; size *= .06 + .94 * Math.sin(k * 1.57); }
  size = Math.max(.6, size);
  S.step = Math.max(S.wetB ? 1 : .5, size * b.sp * (b.shape === 'redondo' ? 1 : 1));
  if (S.wetB) return wet(x, y, size, al, az);
  for (let i = 0; i < b.count; i++) {
    const r1 = b.jit ? (Math.random() - .5) * 2 * b.jit * size : 0, r2 = b.jit ? (Math.random() - .5) * 2 * b.jit * size : 0;
    const a = b.rot + (b.follow ? S.ang : 0) + (b.az ? az : 0) + (b.scat ? (Math.random() - .5) * 6.283 * b.scat : 0);
    let c = S.c;
    if (b.hJ || b.sJ || b.vJ) { const h = rgbHsv(...c); c = hsvRgb((h[0] + (Math.random() - .5) * b.hJ + 1) % 1, clamp(h[1] + (Math.random() - .5) * b.sJ), clamp(h[2] + (Math.random() - .5) * b.vJ * 2)); }
    const s = b.jit && b.pS ? size * lerp(.55, 1, Math.random()) : size;
    for (const m of S.seen) {
      const cx = guide.cx * doc.w, cy = guide.cy * doc.h, X = x + r1 - cx, Y = y + r2 - cy, det = m[0] * m[3] - m[1] * m[2];
      put(cx + m[0] * X + m[2] * Y, cy + m[1] * X + m[3] * Y, s, det > 0 ? a + Math.atan2(m[1], m[0]) : Math.atan2(m[1], m[0]) - a, b.round, al, c);
    }
  }
}
function put(x, y, s, a, round, al, c) {
  if ((S.n + 1) * SF > S.buf.length) { const n = new Float32Array(S.buf.length * 2); n.set(S.buf); S.buf = n; }
  S.buf.set([x, y, s, a, round, c[0], c[1], c[2], S.b.gm ? S.dist * .06 : 0, 0, al, 0], S.n * SF);
  S.dd[S.n++] = S.dist;
  const h = s * .5 + 2, r = R.of(x - h, y - h, x + h, y + h); if (r) S.fr = R.join(S.fr, r);
}
function stampU(b, w, h) { return { uRes: [w, h], uShape: getShape(b.shape), uGrain: getGrain(b.grain), uTex: b.shape !== 'redondo', uMove: b.gm, uHard: b.hard, uGD: b.gd, uGS: 256 * b.gs * .5, uCore: b.core }; }
function drawStamps(b, t, data, n, erase) {
  if (!n) return;
  const P = prog('stamp', STAMP_VS, STAMP_FS), U = stampU(b, t.w, t.h); target(t); gl.useProgram(P.p); setU(P, U);
  gl.bindVertexArray(stVao); gl.bindBuffer(gl.ARRAY_BUFFER, stBuf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
  gl.enable(gl.BLEND);
  if (b.build) { gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else { gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); }
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
}
function wet(x, y, size, al, az) {
  const b = S.b, k = clamp((S.o.smudge ? .35 + .64 * S.o.op : b.k) * (S.o.smudge ? 1 : 1)), first = !S.prev;
  const ch = S.o.smudge ? 0 : b.ch * al * S.o.op * Math.exp(-S.dist / (S.o.size * 26));
  S.prev = S.prev || S.seen.map(() => null);
  const t = tgt(S.l), P = 'smear', cx = guide.cx * doc.w, cy = guide.cy * doc.h;
  S.seen.forEach((m, i) => {
    const X = x - cx, Y = y - cy, qx = cx + m[0] * X + m[2] * Y, qy = cy + m[1] * X + m[3] * Y, pv = S.prev[i] || [qx, qy]; S.prev[i] = [qx, qy];
    if (S.o.smudge && first) return;
    const h = size * .5 + 1, e = Math.max(Math.abs(qx - pv[0]), Math.abs(qy - pv[1])) + 2;
    const r = R.of(qx - h, qy - h, qx + h, qy + h), g = R.of(qx - h - e, qy - h - e, qx + h + e, qy + h + e); if (!r) return;
    copyRect(t, W.tmp, g);
    const a = b.rot + (b.follow ? S.ang || 0 : 0) + (b.az ? az : 0) + (b.scat ? Math.random() * 6.283 * b.scat : 0);
    pass(P, t, r, { uT: W.tmp, uRes: [doc.w, doc.h], uP: [qx, qy], uPrev: pv, uSize: size, uAng: a, uRound: b.round, uHard: b.hard, uTex: b.shape !== 'redondo', uShape: getShape(b.shape), uGrain: getGrain(b.grain), uGD: b.gd, uGS: 128 * b.gs, uK: S.o.smudge ? k * (.4 + .6 * al) : Math.max(k * al, ch), uCh: ch, uC: [...S.c, 1], uSel: sel.on ? W.sel : null, uHasSel: sel.on, uLock: S.l.alpha });
    S.fr = R.join(S.fr, r);
  });
}
function strokeFlush() {          // una vez por fotograma
  if (!S || !S.fr) return;
  if (!S.wetB && S.n > S.sent) { drawStamps(S.b, W.stroke, S.buf.subarray(S.sent * SF, S.n * SF), S.n - S.sent); S.sent = S.n; }
  S.rect = R.join(S.rect, S.fr);
  if (S.o.onRect) S.o.onRect(S.fr); else touch(S.fr);
  S.fr = null;
}
function strokeEnd(commit = true) {
  if (!S) return; const s = S;
  if (!commit) return strokeCancel();
  if (s.sm) {
    const e = s.pts[s.pts.length - 1];
    if (s.fresh) { s.noTaper = true; s.ang = 0; dab(e.x, e.y, e.p, e.alt, e.az); }
    else { if (Math.hypot(e.x - s.sm.x, e.y - s.sm.y) > .5 && s.b.str) segment(s.sm, { ...s.sm, x: e.x, y: e.y }); walk(s.mid, s.mid, s.sm.x === s.mid.x && s.sm.y === s.mid.y ? e : { ...s.sm, x: lerp(s.sm.x, e.x, s.b.str ? 1 : 0), y: lerp(s.sm.y, e.y, s.b.str ? 1 : 0) }); }
  }
  strokeFlush();
  const to = s.o.pen || s.noTaper ? 0 : Math.min(s.b.to * s.o.size, s.dist * .45);
  if (to > 2 && !s.wetB && s.n > 3) {   // el final afinado se conoce al levantar
    for (let i = 0; i < s.n; i++) { const d = s.dist - s.dd[i]; if (d < to) s.buf[i * SF + 2] *= .05 + .95 * Math.sin(d / to * 1.57); }
    clearTex(W.stroke, s.rect); drawStamps(s.b, W.stroke, s.buf.subarray(0, s.n * SF), s.n);
  }
  S = null;
  if (s.o.onEnd) return s.o.onEnd(s);
  if (s.rect) {
    if (s.wetB) { const t = tgt(s.l); t.rev++; pushH(pixelEntry(t, s.rect, W.backup)); }
    else { bakeStroke(s.rect, s.l); clearTex(W.stroke, s.rect); }
    touch(s.rect);
  }
  live.on = false; belowOk = false; s.done = true; lastStroke = s; frameSnap(); uiThumb();
}
let lastStroke = null;
function strokeCancel() {
  if (!S) return; const s = S; S = null; const r = R.join(s.rect, s.fr);
  if (r) { if (s.wetB) copyRect(W.backup, tgt(s.l), r); else if (!s.o.fxMask) clearTex(W.stroke, r); touch(r); }
  live.on = false; belowOk = false;
}
// Vuelve a dibujar el trazo en curso siguiendo otra trayectoria (formas rápidas).
function strokeRedo(pts) {
  const o = { ...S.o, bk: belowOk }, b = S.b, keep = S.raw || S.pts; strokeCancel(); strokeStart({ ...b, str: 0 }, o); S.noTaper = true; S.raw = keep;
  for (const p of pts) strokePoint(p.x, p.y, p.p, 1.57, 0, 0);
  const e = S.pts[S.pts.length - 1]; if (S.sm && !S.fresh) { walk(S.mid, S.mid, e); S.mid = { ...e }; S.sm = { ...e }; }
}

/* ---------- Formas rápidas ---------- */
function fitShape(P) {
  const n = P.length, a = P[0], z = P[n - 1]; let len = 0; for (let i = 1; i < n; i++) len += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
  if (len < 20) return null;
  const chord = Math.hypot(z.x - a.x, z.y - a.y); let dev = 0;
  for (const p of P) dev = Math.max(dev, Math.abs((z.x - a.x) * (a.y - p.y) - (a.x - p.x) * (z.y - a.y)) / (chord || 1));
  const pm = P.reduce((s, p) => s + p.p, 0) / n;
  if (chord > len * .8 && dev < chord * .09) return { kind: 'line', pts: [{ x: a.x, y: a.y }, { x: z.x, y: z.y }], p: pm };
  const closed = chord < len * .2, c = simplify(P, len * .035);
  if (closed) {
    let cx = 0, cy = 0; for (const p of P) { cx += p.x / n; cy += p.y / n; }
    let sxx = 0, syy = 0, sxy = 0; for (const p of P) { const x = p.x - cx, y = p.y - cy; sxx += x * x; syy += y * y; sxy += x * y; }
    const th = .5 * Math.atan2(2 * sxy, sxx - syy), C = Math.cos(th), Z = Math.sin(th); let rx = 0, ry = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of P) { const u = (p.x - cx) * C + (p.y - cy) * Z, v = -(p.x - cx) * Z + (p.y - cy) * C; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    rx = (x1 - x0) / 2; ry = (y1 - y0) / 2; const ox = (x0 + x1) / 2, oy = (y0 + y1) / 2; cx += ox * C - oy * Z; cy += ox * Z + oy * C;
    let err = 0; for (const p of P) { const u = (p.x - cx) * C + (p.y - cy) * Z, v = -(p.x - cx) * Z + (p.y - cy) * C; err += Math.abs(Math.hypot(u / rx, v / ry) - 1) / n; }
    const v = c.slice(0, -1);
    if (v.length >= 3 && v.length <= 6 && err > .055) {
      if (v.length === 4) { const ang = i => { const q = v[i], r = v[(i + 1) % 4], s = v[(i + 3) % 4]; return Math.abs(((r.x - q.x) * (s.x - q.x) + (r.y - q.y) * (s.y - q.y)) / (Math.hypot(r.x - q.x, r.y - q.y) * Math.hypot(s.x - q.x, s.y - q.y))); };
        if ([0, 1, 2, 3].every(i => ang(i) < .3)) { const t = Math.atan2(v[1].y - v[0].y, v[1].x - v[0].x), w = (Math.hypot(v[1].x - v[0].x, v[1].y - v[0].y) + Math.hypot(v[2].x - v[3].x, v[2].y - v[3].y)) / 4, h = (Math.hypot(v[2].x - v[1].x, v[2].y - v[1].y) + Math.hypot(v[3].x - v[0].x, v[3].y - v[0].y)) / 4;
          return { kind: 'rect', cx: (v[0].x + v[1].x + v[2].x + v[3].x) / 4, cy: (v[0].y + v[1].y + v[2].y + v[3].y) / 4, rx: w, ry: h, th: snapA(t, .09), p: pm }; } }
      return { kind: 'poly', pts: [...v, v[0]], p: pm };
    }
    return { kind: 'ell', cx, cy, rx, ry, th, p: pm };
  }
  if (c.length <= 3 && dev > chord * .08 && dev < chord * .8 && c.length !== 2 && arcErr(P) < .06) return { kind: 'arc', pts: arcPts(P), p: pm };
  return { kind: 'poly', pts: c, p: pm };
}
const snapA = (t, e) => { const q = Math.round(t / (Math.PI / 4)) * Math.PI / 4; return Math.abs(t - q) < e ? q : t; };
function circ3(a, b, c) { const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)); if (Math.abs(d) < 1e-6) return null; const A = a.x * a.x + a.y * a.y, B = b.x * b.x + b.y * b.y, C = c.x * c.x + c.y * c.y; const x = (A * (b.y - c.y) + B * (c.y - a.y) + C * (a.y - b.y)) / d, y = (A * (c.x - b.x) + B * (a.x - c.x) + C * (b.x - a.x)) / d; return { x, y, r: Math.hypot(a.x - x, a.y - y) }; }
function arcErr(P) { const c = circ3(P[0], P[P.length >> 1], P[P.length - 1]); if (!c) return 1; return P.reduce((s, p) => s + Math.abs(Math.hypot(p.x - c.x, p.y - c.y) / c.r - 1), 0) / P.length; }
function arcPts(P) { const m = P[P.length >> 1], a = P[0], z = P[P.length - 1], c = circ3(a, m, z), A = Math.atan2(a.y - c.y, a.x - c.x); let B = Math.atan2(z.y - c.y, z.x - c.x), M = Math.atan2(m.y - c.y, m.x - c.x); const w = t => ((t - A) % 6.28318 + 6.28318) % 6.28318; let sw = w(B); if (w(M) > sw) sw -= 6.28318; const o = []; for (let i = 0; i <= 60; i++) { const t = A + sw * i / 60; o.push({ x: c.x + Math.cos(t) * c.r, y: c.y + Math.sin(t) * c.r }); } return o; }
function simplify(P, e) { const go = (i, j) => { let m = 0, k = 0; const a = P[i], b = P[j], L = Math.hypot(b.x - a.x, b.y - a.y); for (let q = i + 1; q < j; q++) { const d = L < 1e-3 ? Math.hypot(P[q].x - a.x, P[q].y - a.y) : Math.abs((b.x - a.x) * (a.y - P[q].y) - (a.x - P[q].x) * (b.y - a.y)) / L; if (d > m) { m = d; k = q; } } return m > e ? [...go(i, k), ...go(k, j).slice(1)] : [a, b]; }; return go(0, P.length - 1).map(p => ({ x: p.x, y: p.y })); }
function shapePath(q) {           // figura → puntos
  const o = [], add = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3)); for (let i = 0; i < n; i++) o.push({ x: lerp(a.x, b.x, i / n), y: lerp(a.y, b.y, i / n), p: q.p }); };
  if (q.kind === 'ell') { const n = Math.ceil(clamp((q.rx + q.ry) * 1.2, 40, 900)); for (let i = 0; i <= n + 1; i++) { const t = i / n * 6.28318, x = Math.cos(t) * q.rx, y = Math.sin(t) * q.ry; o.push({ x: q.cx + x * Math.cos(q.th) - y * Math.sin(q.th), y: q.cy + x * Math.sin(q.th) + y * Math.cos(q.th), p: q.p }); } return o; }
  let v = q.pts;
  if (q.kind === 'rect') { const C = Math.cos(q.th), Z = Math.sin(q.th); v = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => ({ x: q.cx + a * q.rx * C - b * q.ry * Z, y: q.cy + a * q.rx * Z + b * q.ry * C })); }
  for (let i = 1; i < v.length; i++) { add(v[i - 1], v[i]); if (q.kind !== 'arc') { for (let k = 0; k < 3; k++) o.push({ ...v[i], p: q.p }); } }
  o.push({ ...v[v.length - 1], p: q.p }); return o;
}
function perfect(q) {
  if (q.kind === 'line') { const [a, b] = q.pts, L = Math.hypot(b.x - a.x, b.y - a.y), t = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 12)) * Math.PI / 12; return { ...q, pts: [a, { x: a.x + Math.cos(t) * L, y: a.y + Math.sin(t) * L }] }; }
  if (q.kind === 'ell' || q.kind === 'rect') { const r = (q.rx + q.ry) / 2; return { ...q, rx: r, ry: r, th: q.kind === 'rect' ? snapA(q.th, .4) : q.th }; }
  return q;
}

/* ---------- Dibujo asistido ---------- */
function assistFor(x0, y0) {
  if (!guide.on || !act().assist || guide.kind === 'sym') return null;
  let dir = null;
  return (x, y) => {
    const dx = x - x0, dy = y - y0;
    if (!dir) {
      if (Math.hypot(dx, dy) < 7 / view.s) return [x0, y0];
      const c = []; const A = t => c.push([Math.cos(t), Math.sin(t)]);
      if (guide.kind === 'grid') { A(0); A(Math.PI / 2); } else if (guide.kind === 'iso') { A(Math.PI / 2); A(Math.PI / 6); A(-Math.PI / 6); }
      else { for (const v of guide.vps) { const a = v.x * doc.w - x0, b = v.y * doc.h - y0, L = Math.hypot(a, b) || 1; c.push([a / L, b / L]); } if (guide.vps.length < 3) A(Math.PI / 2); if (guide.vps.length < 2) A(0); }
      dir = c.reduce((m, d) => Math.abs(d[0] * dx + d[1] * dy) > Math.abs(m[0] * dx + m[1] * dy) ? d : m);
    }
    const k = dir[0] * dx + dir[1] * dy; return [x0 + dir[0] * k, y0 + dir[1] * k];
  };
}

/* ---------- Muestra de un pincel ---------- */
function brushPreview(b, cv, w = 260, h = 60, col = '#ece7dd', k = null) {
  const dpr = 2, Wd = w * dpr, H = h * dpr, keep = [S, doc && doc.w, doc && doc.h, guide.on];
  const t = tex(Wd, H); clearTex(t);
  const od = doc; doc = { w: Wd, h: H }; guide.on = false;
  const size = k || clamp(Math.sqrt(b.size) * 5.2, 5, H * .62);
  const bb = { ...b, str: 0, gs: b.gs * .75, jit: Math.min(b.jit, .7), tS: 0 };
  S = { b: bb, o: { size, op: 1 }, c: hexRgb(col), pts: [], sm: null, left: 0, dist: 0, n: 0, buf: new Float32Array(SF * 512), dd: [], seen: [[1, 0, 0, 1]], wetB: false };
  for (let i = 0; i <= 60; i++) { const u = i / 60; strokePoint(Wd * (.09 + .82 * u), H * (.5 + .2 * Math.sin(u * 6.283)), .12 + .88 * Math.sin(u * Math.PI) ** .8, 1.57, 0, i * 8); }
  if (S.sm) walk(S.mid, S.mid, S.sm);
  drawStamps(bb, t, S.buf.subarray(0, S.n * SF), S.n);
  const d = readTex(t); S = keep[0]; doc = od; guide.on = keep[3]; freeTex(t);
  cv.width = Wd; cv.height = H; cv.getContext('2d').putImageData(new ImageData(unpremul(d), Wd, H), 0, 0);
}
