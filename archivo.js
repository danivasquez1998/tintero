// Tintero · guardado, galería y exportación.
let dbp = null; const mem = { docs: new Map(), px: new Map() }; let dbOK = true;
function db() {
  return dbp = dbp || new Promise(r => { try { const q = indexedDB.open('tintero', 1); q.onupgradeneeded = () => { q.result.createObjectStore('docs', { keyPath: 'id' }); q.result.createObjectStore('px'); }; q.onsuccess = () => r(q.result); q.onerror = () => { dbOK = false; r(null); }; } catch { dbOK = false; r(null); } });
}
async function tx(store, mode, fn) { const d = await db(); if (!d) return null; return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); }
const dbPut = async (s, v, k) => { if (!await db()) return mem[s].set(k || v.id, v); return tx(s, 'readwrite', o => k ? o.put(v, k) : o.put(v)); };
const dbGet = async (s, k) => await db() ? tx(s, 'readonly', o => o.get(k)) : mem[s].get(k);
const dbDel = async (s, k) => await db() ? tx(s, 'readwrite', o => o.delete(k)) : mem[s].delete(k);
const dbAll = async () => await db() ? tx('docs', 'readonly', o => o.getAll()) : [...mem.docs.values()];
async function pack(u8) { if (!self.CompressionStream) return { raw: u8.buffer }; const b = await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer(); return { z: b }; }
async function unpack(o) { if (!o) return null; if (o.raw) return new Uint8Array(o.raw); return new Uint8Array(await new Response(new Blob([o.z]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }

// Nada se guarda mientras se dibuja: solo con el botón, al volver a la galería o al salir de la app.
let saving = null, docDirty = false;
function changed() { docDirty = true; uiSaved(false); }
async function save() {
  if (!doc) return true; if (saving) await saving; if (!doc || !docDirty && !film.dirty) return true;
  if (gl.isContextLost()) return false; docDirty = false; return saving = saveNow(doc).finally(() => saving = null);
}
async function saveNow(d) {
  try {
    if (dirty) { compose(dirty); dirty = null; needFrame = true; }
    const cv = document.createElement('canvas'); thumb(W.comp, cv, 640, 640); const th = await new Promise(r => cv.toBlob(r, 'image/webp', .85));
    const old = await dbGet('docs', d.id), pv = { ...(old && old.pv) }, meta = { pv, demo: !!d.demo, id: d.id, name: d.name, w: d.w, h: d.h, bg: d.bg, bgOn: d.bgOn, active: d.active, groups: JSON.parse(JSON.stringify(d.groups)), guide: JSON.parse(JSON.stringify(guide)), created: d.created, updated: Date.now(), strokes: d.strokes || 0, thumb: th && await th.arrayBuffer(), layers: d.layers.map(({ tex, mask, ...l }) => ({ ...l, tex: tex.id, mask: mask && mask.id })) };
    const list = d.layers.flatMap(l => l.mask ? [l.tex, l.mask] : [l.tex]);
    for (const t of list) if (!t.dead && t.saved !== t.rev) { const rev = t.rev, px = await readTexAsync(t); if (gl.isContextLost()) throw new Error('sin memoria gráfica'); await dbPut('px', await pack(px), t.id); pv[t.id] = uid(); t.saved = rev; }
    await dbPut('docs', meta);
    if (old) { const keep = new Set(list.map(t => t.id)); for (const l of old.layers) for (const k of [l.tex, l.mask]) if (k && !keep.has(k)) { const t = [...owned].find(t => t.id === k); if (t) t.saved = -1; await dbDel('px', k); } }
    if (film.dirty) { film.dirty = false; await dbPut('px', { film: film.list }, 'film/' + d.id); }
    if (!docDirty) uiSaved(true); if (!saveNow.p && navigator.storage && navigator.storage.persist) { saveNow.p = 1; navigator.storage.persist().catch(() => { }); } return true;
  } catch (e) { console.warn(e); docDirty = true; uiSaved(false, true); toast(e && e.name === 'QuotaExceededError' ? 'Sin espacio para guardar: exporta el proyecto' : 'No se pudo guardar. Exporta el proyecto por si acaso'); return false; }
}
function dropDoc() { if (!doc) return; docDirty = false; clearHist(); [...owned].forEach(freeTex); doc = null; sel.on = false; sel.cv = null; clone.src = null; solo = null; }
async function openDoc(id) {
  if (doc) { finishTools(); if (!await save()) return false; dropDoc(); }
  const m = await dbGet('docs', id); if (!m) return false;
  const px = {}; for (const l of m.layers) for (const k of [l.tex, l.mask]) if (k) px[k] = await unpack(await dbGet('px', k)).catch(() => null);
  doc = { id: m.id, name: m.name, w: m.w, h: m.h, bg: m.bg, bgOn: m.bgOn, active: m.active, groups: m.groups || {}, created: m.created, strokes: m.strokes, demo: m.demo, layers: [] }; reallocWork();
  const mk = (id, white) => { const t = layerTex(m.w, m.h), d = px[id]; t.id = id; if (d && d.length === m.w * m.h * 4) upload(t, d); else if (white) clearTex(t, null, [1, 1, 1, 1]); t.rev = 1; t.saved = 1; return t; };
  doc.layers = m.layers.map(l => ({ ...l, tex: mk(l.tex), mask: l.mask ? mk(l.mask, true) : null }));
  Object.assign(guide, { on: false }, m.guide || {}); const f = await dbGet('px', 'film/' + id); film.list = f ? f.film : []; film.dirty = false;
  selReset(); showPaint(); return true;
}
async function newDoc(w, h, name) {
  if (doc) { finishTools(); if (!await save()) throw new Error('No se pudo guardar el dibujo anterior'); dropDoc(); }
  doc = { id: uid(), name: name || 'Sin título', w, h, bg: '#fffdf8', bgOn: true, groups: {}, layers: [], created: Date.now(), strokes: 0 }; reallocWork();
  const l = newLayer('Capa 1'); doc.layers = [l]; doc.active = l.id; guide.on = false; film.list = []; selReset(); showPaint(); changed();
}
function showPaint() { document.body.dataset.scr = 'paint'; $('gal').hidden = true; resize(); fitView(); touch(); try { localStorage.setItem('tintero.ultimo', doc.id); } catch { } uiAll(); }

/* ---------- Cámara rápida ---------- */
const film = { list: [], dirty: false, on: true, t: 0 };
function frameSnap() {
  if (doc) doc.strokes = (doc.strokes || 0) + 1; if (!film.on) return; clearTimeout(film.t);
  film.t = setTimeout(async () => { if (!doc || S || busy() || solo !== null) return; if (dirty) { compose(dirty); dirty = null; needFrame = true; } const cv = document.createElement('canvas'); const L = film.list; await thumbAsync(W.comp, cv, 720, 720); if (film.list !== L || gl.isContextLost()) return; const x = cv.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); cv.toBlob(async b => { if (!b || film.list !== L) return; film.list.push(await b.arrayBuffer()); film.dirty = true; if (film.list.length > 900) film.list = film.list.filter((_, i) => i % 2 || i === film.list.length - 1); }, 'image/jpeg', .8); }, 160);
}
async function filmPlay(cv, bar, rec) {
  const x = cv.getContext('2d'), L = film.list, dur = clamp(L.length * 90, 3000, 24000), im = b => createImageBitmap(new Blob([b], { type: 'image/jpeg' })); const last = await im(L[L.length - 1]); cv.width = last.width & ~1; cv.height = last.height & ~1; let stop = false, mr, done;
  if (rec) { const ty = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), ch = []; mr = new MediaRecorder(cv.captureStream(30), { mimeType: ty, videoBitsPerSecond: 8e6 }); mr.ondataavailable = e => e.data.size && ch.push(e.data); done = new Promise(r => mr.onstop = () => r(new Blob(ch, { type: ty }))); mr.start(); }
  const t0 = performance.now(); let k = -1;
  while (!stop) { const t = (performance.now() - t0) / dur, i = Math.min(L.length - 1, Math.floor(t * L.length)); if (i !== k || rec) { k = i; const b = await im(L[i]); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); const s = Math.min(cv.width / b.width, cv.height / b.height); x.drawImage(b, (cv.width - b.width * s) / 2, (cv.height - b.height * s) / 2, b.width * s, b.height * s); b.close(); } bar.style.width = clamp(t) * 100 + '%'; if (t > (rec ? 1.06 : 1) || !cv.isConnected) stop = true; await new Promise(requestAnimationFrame); }
  if (mr) { mr.stop(); return done; }
}

/* ---------- Exportar ---------- */
function flatCanvas(transparent) {
  const on = doc.bgOn, wasSolo = solo; if (transparent) doc.bgOn = false; solo = null; compose(R.full()); const d = readTex(W.comp); doc.bgOn = on; solo = wasSolo; touch();
  const cv = document.createElement('canvas'); cv.width = doc.w; cv.height = doc.h; cv.getContext('2d').putImageData(new ImageData(unpremul(d), doc.w, doc.h), 0, 0); return cv;
}
function texCanvas(t) { const cv = document.createElement('canvas'); cv.width = t.w; cv.height = t.h; cv.getContext('2d').putImageData(new ImageData(unpremul(readTex(t)), t.w, t.h), 0, 0); return cv; }
const toBlob = (cv, ty, q) => new Promise(r => cv.toBlob(r, ty, q));
const fname = ext => (doc.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'dibujo') + '.' + ext;
const PSDM = ['norm', 'mul ', 'dark', 'idiv', 'lbrn', 'dkCl', 'lite', 'scrn', 'div ', 'lddg', 'lgCl', 'over', 'sLit', 'hLit', 'vLit', 'lLit', 'pLit', 'hMix', 'diff', 'smud', 'fsub', 'fdiv', 'hue ', 'sat ', 'colr', 'lum '];
function packRow(s, o, e, out) { let i = o; while (i < e) { let r = 1; while (i + r < e && r < 128 && s[i + r] === s[i]) r++; if (r > 1) { out.push(257 - r & 255, s[i]); i += r; } else { let j = i + 1; while (j < e && j - i < 128 && !(j + 1 < e && s[j] === s[j + 1])) j++; out.push(j - i - 1); for (let k = i; k < j; k++) out.push(s[k]); i = j; } } }
function rle(plane, w, h) { const len = new Uint8Array(h * 2), parts = []; for (let y = 0; y < h; y++) { const o = []; packRow(plane, y * w, y * w + w, o); len[y * 2] = o.length >> 8; len[y * 2 + 1] = o.length & 255; parts.push(Uint8Array.from(o)); } return [len, ...parts]; }
function psd() {                  // archivo de Photoshop con capas, legible por la mayoría de apps de dibujo
  const u16 = v => Uint8Array.of(v >> 8 & 255, v & 255), u32 = v => Uint8Array.of(v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255), str = s => Uint8Array.from(s, c => c.charCodeAt(0)), size = a => a.reduce((s, x) => s + x.length, 0);
  const recs = [], data = [], add = (name, d, w, h, x0, y0, o) => {
    const ch = [3, 0, 1, 2].map(k => { const p = new Uint8Array(w * h); for (let i = 0; i < p.length; i++) p[i] = d[i * 4 + k]; return [u16(1), ...rle(p, w, h)]; }), nm = str(name.normalize('NFD').replace(/[^\x20-\x7e]/g, '').slice(0, 30)), pas = new Uint8Array(Math.ceil((nm.length + 1) / 4) * 4); pas[0] = nm.length; pas.set(nm, 1);
    const uni = [u32(name.length), ...[...Array(name.length).keys()].map(i => u16(name.charCodeAt(i)))]; if (name.length % 2) uni.push(u16(0)); const ex = [u32(0), u32(0), pas, str('8BIMluni'), u32(size(uni)), ...uni];
    recs.push(u32(y0), u32(x0), u32(y0 + h), u32(x0 + w), u16(4), ...ch.flatMap((c, i) => [u16([65535, 0, 1, 2][i]), u32(size(c))]), str('8BIM' + PSDM[o.mode]), Uint8Array.of(Math.round(o.op * 255), o.clip ? 1 : 0, o.vis ? 0 : 2, 0), u32(size(ex)), ...ex); data.push(...ch.flat());
  };
  let n = 0; if (doc.bgOn) { const c = hexRgb(doc.bg).map(v => v * 255), d = new Uint8Array(doc.w * doc.h * 4); for (let i = 0; i < d.length; i += 4) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } add('Fondo', d, doc.w, doc.h, 0, 0, { mode: 0, op: 1, vis: true }); n++; }
  for (const l of doc.layers) { let t = l.tex; if (l.mask) { t = work('tmp'); pass('selcut', t, null, { uL: l.tex, uSel: l.mask }); } const b = bounds(t) || { x: 0, y: 0, w: 1, h: 1 }; add(l.name, unpremul(readTex(t, b)), b.w, b.h, b.x, b.y, { mode: l.mode, op: opac(l), vis: shown(l), clip: l.clip }); n++; }
  let li = [u16(n), ...recs, ...data]; if (size(li) % 2) li.push(new Uint8Array(1)); const lm = [u32(size(li)), ...li, u32(0)];
  const f = flatCanvas().getContext('2d').getImageData(0, 0, doc.w, doc.h).data, lens = [], rows = []; for (let k = 0; k < 3; k++) { const p = new Uint8Array(doc.w * doc.h); for (let i = 0; i < p.length; i++) p[i] = f[i * 4 + k] * f[i * 4 + 3] / 255 + 255 - f[i * 4 + 3]; const [a, ...b] = rle(p, doc.w, doc.h); lens.push(a); rows.push(...b); }
  return new Blob([str('8BPS'), u16(1), new Uint8Array(6), u16(3), u32(doc.h), u32(doc.w), u16(8), u16(3), u32(0), u32(0), u32(size(lm)), ...lm, u16(1), ...lens, ...rows]);
}
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; t[i] = c; } return d => { let c = -1; for (let i = 0; i < d.length; i++) c = t[(c ^ d[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; }; })();
function zip(files) {
  const te = new TextEncoder(), out = [], cen = []; let off = 0;
  for (const [n, d] of files) { const nm = te.encode(n), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), crc = CRC(d); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 2048, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 2048, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true); out.push(h.buffer, nm, d); cen.push(c.buffer, nm); off += 30 + nm.length + d.length; }
  const cs = cen.reduce((a, b) => a + (b.byteLength), 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true); return new Blob([...out, ...cen, e.buffer], { type: 'application/zip' });
}
function unzip(buf) { const v = new DataView(buf), o = {}; let p = 0; const td = new TextDecoder(); while (p + 30 < buf.byteLength && v.getUint32(p, true) === 0x04034b50) { const n = v.getUint32(p + 18, true), a = v.getUint16(p + 26, true), b = v.getUint16(p + 28, true); if (v.getUint16(p + 8, true)) throw new Error('Archivo comprimido por otra app'); o[td.decode(new Uint8Array(buf, p + 30, a))] = new Uint8Array(buf, p + 30 + a + b, n); p += 30 + a + b + n; } return o; }
async function projectZip() {
  const files = [], meta = { app: 'tintero', v: 1, name: doc.name, w: doc.w, h: doc.h, bg: doc.bg, bgOn: doc.bgOn, groups: doc.groups, active: doc.active, layers: [] };
  for (const [i, l] of doc.layers.entries()) { const { tex, mask, ...m } = l, f = `capas/${i + 1}.png`; files.push([f, new Uint8Array(await (await toBlob(texCanvas(tex), 'image/png')).arrayBuffer())]); m.file = f; if (mask) { m.mfile = `capas/${i + 1}-mascara.png`; files.push([m.mfile, new Uint8Array(await (await toBlob(texCanvas(mask), 'image/png')).arrayBuffer())]); } meta.layers.push(m); }
  files.unshift(['proyecto.json', new TextEncoder().encode(JSON.stringify(meta))]); return zip(files);
}
async function importProject(file) {
  const z = unzip(await file.arrayBuffer()); if (!z['proyecto.json']) throw new Error('No es un proyecto de Tintero'); const m = JSON.parse(new TextDecoder().decode(z['proyecto.json']));
  const w = Math.round(+m.w), h = Math.round(+m.h); if (!(w > 0 && h > 0 && w <= 8192 && h <= 8192) || !Array.isArray(m.layers)) throw new Error('Proyecto dañado');
  await newDoc(w, h, String(m.name || 'Importado')); const ls = [];
  for (const q of m.layers) { const l = newLayer(String(q.name || 'Capa')); for (const k of ['op', 'mode', 'vis', 'lock', 'alpha', 'clip', 'assist', 'group', 'ref']) if (q[k] !== undefined) l[k] = q[k]; l.op = clamp(+l.op || 0); l.mode = clamp(l.mode | 0, 0, 25); l.id = String(q.id || l.id); const im = async f => createImageBitmap(new Blob([z[f]], { type: 'image/png' }), { premultiplyAlpha: 'premultiply' }); if (z[q.file]) { upload(l.tex, await im(q.file)); l.tex.rev = 1; } if (q.mfile && z[q.mfile]) { l.mask = layerTex(w, h); upload(l.mask, await im(q.mfile)); l.mask.rev = 1; } ls.push(l); }
  if (ls.length) doc.layers = ls; doc.groups = {}; for (const k in m.groups || {}) doc.groups[k] = { name: String(m.groups[k].name), op: clamp(+m.groups[k].op), vis: !!m.groups[k].vis, open: true };
  doc.active = ls.some(l => l.id === m.active) ? m.active : doc.layers[doc.layers.length - 1].id; doc.bg = /^#[0-9a-f]{6}$/i.test(m.bg) ? m.bg : '#ffffff'; doc.bgOn = !!m.bgOn; clearHist(); gcTex(); touch(); uiAll(); changed();
}
async function insertImage(src, name = 'Imagen') {
  if (!roomFor()) return; const im = src instanceof HTMLCanvasElement ? src : await createImageBitmap(src).catch(() => null); if (!im) return toast('No se pudo leer la imagen');
  const s = Math.min(1, doc.w / im.width, doc.h / im.height), cv = document.createElement('canvas'); cv.width = doc.w; cv.height = doc.h; const w = im.width * s, h = im.height * s, x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, (doc.w - w) / 2, (doc.h - h) / 2, w, h);
  finishTools(); struct(() => { const l = newLayer(name); upload(l.tex, cv); l.tex.rev = 1; insertLayer(l); }); tool = 'brush'; setTool('xform');
}
