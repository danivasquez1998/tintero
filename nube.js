// Tintero · copia en la nube del propio artefacto.
// Cada dibujo es una fila `dibujos/<id>`; cada capa, un PNG. Lo local sigue siendo lo primero:
// la nube se pone al día con el botón Guardar o en la galería, y nunca sustituye cambios sin guardar.
const nube = { ok: false, rows: null, use: null, t: 0, chain: Promise.resolve(), err: '' };
const ls = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
const again = async f => { try { return await f(); } catch (e) { if (!['unavailable', 'store_unavailable'].includes(e && e.code)) throw e; await new Promise(r => setTimeout(r, 900 + Math.random() * 900)); return f(); } };
const fila = id => nube.db.doc('dibujos/' + id);
const ver = (m, t) => (m.pv && m.pv[t]) || 'v0';
const texIds = m => m.layers.flatMap(l => l.mask ? [l.tex, l.mask] : [l.tex]);
const clGet = id => dbGet('px', 'cl/' + id).then(x => x || null);
const calma = async () => { while (S || busy()) await new Promise(r => setTimeout(r, 400)); };
const libre = () => document.body.dataset.scr === 'gal';       // fuera del lienzo se puede subir sin estorbar

async function rowGet(id) {        // null = no existe; lanza si no hay respuesta fiable
  const s = await again(() => fila(id).get()); if (s.exists) return JSON.parse(JSON.stringify(s.data())); if (s.metadata && s.metadata.fromCache) throw { code: 'unavailable' }; return null;
}
async function rowsLoad() {
  const q = await again(() => nube.db.collection('dibujos').get()); if (q.metadata.fromCache && q.empty) throw { code: 'unavailable' };
  nube.rows = new Map(q.docs.map(d => [d.id, d.data()])); return nube.rows;
}
async function pngOf(px, w, h) {
  const d = await unpack(px); if (!d || d.length !== w * h * 4) throw new Error('capa ilegible');
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(unpremul(d), w, h), 0, 0); const b = await toBlob(c, 'image/png'); c.width = c.height = 0; return b;
}
async function pxOf(asset, w, h) {
  const r = await fetch('/_blob/' + asset); if (!r.ok) throw new Error('falta una capa en la nube'); const im = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close();
  const d = x.getImageData(0, 0, w, h).data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 255) { d[i] = Math.round(d[i] * a / 255); d[i + 1] = Math.round(d[i + 1] * a / 255); d[i + 2] = Math.round(d[i + 2] * a / 255); } } c.width = c.height = 0; return pack(new Uint8Array(d.buffer));
}

/* ---------- Subir ---------- */
async function subir(id, mano) {
  const m = await dbGet('docs', id); if (!m || (m.demo && !m.strokes)) return;
  let cl = await clGet(id); if (cl && cl.local === m.updated) return;
  const rem = await rowGet(id), clash = rem && (!cl || cl.at !== rem.updated);
  if (clash) {                    // otro dispositivo lo cambió: su versión se conserva aparte
    const map = {}, re = k => k && (map[k] = map[k] || uid()), n = { ...rem, name: rem.name + ' (otro dispositivo)', layers: rem.layers.map(l => ({ ...l, tex: re(l.tex), mask: re(l.mask) })), updated: Date.now() }; n.px = {}; for (const k in rem.px) if (map[k]) n.px[map[k]] = rem.px[k];
    await again(() => fila(uid()).set(n)); toast('Había cambios en otro dispositivo: guardé las dos versiones');
  }
  if (clash || !rem) cl = null;
  const old = cl ? [...Object.values(cl.px).map(p => p.a), cl.th].filter(Boolean) : [], px = {}, fresh = [];
  try {
    for (const t of texIds(m)) {
      const v = ver(m, t), c = cl && cl.px[t]; if (c && c.v === v) { px[t] = c; continue; }
      await calma(); if (!mano && !libre()) throw { code: 'pausa' }; const raw = await dbGet('px', t); if (!raw) throw new Error('capa ilegible'); const up = await again(async () => nube.as.upload(await pngOf(raw, m.w, m.h), { type: 'image/png' })); fresh.push(up.id); px[t] = { a: up.id, v };
    }
    let th = null; if (m.thumb) { const ty = new Uint8Array(m.thumb)[0] === 0x89 ? 'image/png' : 'image/webp'; th = (await again(() => nube.as.upload(new Blob([m.thumb], { type: ty }), { type: ty }))).id; fresh.push(th); }
    const at = Date.now(), { thumb: _t, pv: _p, demo: _d, ...meta } = m, row = JSON.parse(JSON.stringify({ ...meta, px: Object.fromEntries(Object.entries(px).map(([k, p]) => [k, p.a])), th, updated: at, edited: m.updated }));
    await again(() => fila(id).set(row)); await dbPut('px', { at, local: m.updated, px, th }, 'cl/' + id); if (nube.rows) nube.rows.set(id, row);
    const keep = new Set([...Object.values(px).map(p => p.a), th]); basura(old.filter(a => !keep.has(a)));
  } catch (e) { if (e.code !== 'unavailable') basura(fresh); throw e; }
}
/* Archivos que ya no usa ningún dibujo */
function basura(ids) { if (ids.length) ls('tintero.sobra', [...(ls('tintero.sobra') || []), ...ids]); }
async function limpiar() {
  for (const id of ls('tintero.borrados') || []) { const r = await rowGet(id); if (r) { await again(() => fila(id).delete()); basura([...Object.values(r.px || {}), r.th].filter(Boolean)); nube.rows && nube.rows.delete(id); } ls('tintero.borrados', (ls('tintero.borrados') || []).filter(x => x !== id)); }
  for (const a of ls('tintero.sobra') || []) { await nube.as.delete(a); ls('tintero.sobra', (ls('tintero.sobra') || []).filter(x => x !== a)); }
}
async function nubeBorrar(id) { await dbDel('px', 'cl/' + id); if (!self.claude) return; ls('tintero.borrados', [...(ls('tintero.borrados') || []), id]); if (nube.rows) nube.rows.delete(id); nubeYa(); }

/* ---------- Bajar ---------- */
async function bajar(id, row) {
  row = row || await rowGet(id); if (!row) return false; const m = await dbGet('docs', id), cl = await clGet(id), pv = {}, px = {};
  for (const t of texIds(row)) { const a = row.px[t], c = cl && cl.px[t]; if (m && c && c.a === a && c.v === ver(m, t)) { pv[t] = c.v; px[t] = c; continue; } pv[t] = uid(); px[t] = { a, v: pv[t] }; await dbPut('px', await pxOf(a, row.w, row.h), t); }
  let thumb = null; if (row.th) thumb = await fetch('/_blob/' + row.th).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  const { px: _x, th, edited, ...meta } = row, local = edited || row.updated; await dbPut('docs', { ...meta, updated: local, thumb, pv }); await dbPut('px', { at: row.updated, local, px, th }, 'cl/' + id); return true;
}
// Antes de abrir: si la nube tiene algo más nuevo y aquí no hay cambios pendientes, se baja.
async function nubeAntes(id) {
  if (!nube.ok) return; const m = await dbGet('docs', id), cl = await clGet(id); if (m && (!cl || cl.local !== m.updated)) return;
  const row = await Promise.race([rowGet(id), new Promise((_, n) => setTimeout(() => n({ code: 'unavailable' }), 6000))]).catch(() => null); if (row && (!m || row.updated !== cl.at)) { toast('Bajando la última versión…'); await bajar(id, row); }
}

/* ---------- Pinceles, paletas y preferencias, por dispositivo ---------- */
const AJ = ['tintero.pinceles', 'tintero.ajustes'];
async function ajustesSubir() {
  const v = AJ.map(k => localStorage.getItem(k) || ''), img = Object.keys(custom), sig = v.join('|') + img.join(); if (!v.some(Boolean) || ls('tintero.ajsub') === sig.length + ':' + CRC(new TextEncoder().encode(sig))) return;
  let dev = ls('tintero.disp'); if (!dev) ls('tintero.disp', dev = uid()); const map = ls('tintero.ajimg') || {}; for (const k of img) if (!map[k]) map[k] = (await again(async () => nube.as.upload(await toBlob(custom[k].cv, 'image/png'), { type: 'image/png' }))).id; ls('tintero.ajimg', map);
  await again(() => nube.db.doc('ajustes/' + dev).set({ v, img: map, updated: Date.now() })); ls('tintero.ajsub', sig.length + ':' + CRC(new TextEncoder().encode(sig)));
}
async function ajustesBajar() {
  const q = await again(() => nube.db.collection('ajustes').get()), r = q.docs.map(d => d.data()).sort((a, b) => b.updated - a.updated)[0]; if (!r) return;
  AJ.forEach((k, i) => r.v[i] && localStorage.setItem(k, r.v[i])); for (const k in r.img || {}) { const b = await fetch('/_blob/' + r.img[k]); if (!b.ok) continue; const m = await createImageBitmap(await b.blob()), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').drawImage(m, 0, 0); custom[k] = { cv: c }; } ls('tintero.ajimg', r.img || {}); if (Object.keys(custom).length) await saveCustom(); leerAjustes(); loadBrushes(); if (doc) uiAll();
}

/* ---------- Ritmo ---------- */
function nubePronto(ms = 9000) { if (!nube.ok) return; clearTimeout(nube.t); nube.t = setTimeout(nubeYa, ms); }
function nubeYa(mano) {                // mano = id del dibujo que se guarda con el botón
  if (!nube.ok || !mano && !libre()) return Promise.resolve(false); clearTimeout(nube.t);
  return nube.chain = nube.chain.then(async () => {
    try {
      if (mano) await subir(mano, true); const dead = new Set(ls('tintero.borrados') || []); if (!mano) for (const d of (await dbAll()).sort((a, b) => b.updated - a.updated)) if (!dead.has(d.id)) { if (!libre()) throw { code: 'pausa' }; await subir(d.id); }
      await ajustesSubir(); await limpiar().catch(() => { }); nube.err = ''; nube.use = (await nube.as.list().catch(() => null))?.usage || nube.use;
    } catch (e) {
      console.warn('nube', e && e.code, e && e.message); const c = e && e.code; if (c === 'pausa') return false;
      nube.err = c === 'quota_or_state' || c === 'quota_exceeded' ? 'La nube está llena. Elimina dibujos o exporta y borra los viejos' : c === 'too_large' ? 'Una capa es demasiado grande para la nube' : 'La nube no responde. Se reintenta sola';
      if (!mano && nube.err !== nube.said) toast(nube.said = nube.err); clearTimeout(nube.t); nube.t = setTimeout(nubeYa, c === 'quota_or_state' || c === 'quota_exceeded' || c === 'too_large' ? 300000 : 45000);
    }
    await nubeUI(); return !nube.err;
  });
}
async function nubeUI() {
  if (!doc && document.body.dataset.scr !== 'gal') return;
  if (doc && !docDirty) { const m = await dbGet('docs', doc.id), cl = m && await clGet(doc.id); if (doc && m && !docDirty) uiSaved(true, false, !!cl && cl.local === m.updated); }
  if (document.body.dataset.scr === 'gal') galNota();
}
const nubeLista = (async () => {
  try {
    if (!self.claude || !claude.use) return false; const [d, a] = await Promise.all([claude.use('db'), claude.use('assets')]); if (!d || !a) return false; nube.db = d; nube.as = a; await rowsLoad(); return nube.ok = true;
  } catch (e) { console.warn('nube', e && e.code); if (nube.db && nube.as) { nube.ok = true; nube.err = 'La nube no responde. Se reintenta sola'; } return nube.ok; }
})();
addEventListener('online', () => nubePronto(1500));

/* ---------- Botón Guardar ---------- */
let guardando = false;
async function guardar() {
  if (!doc || S || guardando) return; if (busy()) { finishTools(); if (tool === 'xform') setTool(prevTool); }
  const id = doc.id; guardando = true; uiSaved(false); let msg = '', mal = false;
  try {
    if (!await save()) return;
    
    const up = nube.ok && await nubeYa(id); mal = nube.ok && !up; msg = !nube.ok ? 'Guardado en este dispositivo' : up ? 'Guardado en el iPad y en la nube' : 'Guardado en este dispositivo. ' + (!nube.ok ? 'La nube no está disponible' : /llena|grande/.test(nube.err) ? nube.err : 'La nube no responde: prueba otra vez');
  } finally { guardando = false; uiSaved(!docDirty); await nubeUI(); if (msg) toast(msg, mal ? 4000 : 1800); }
}
