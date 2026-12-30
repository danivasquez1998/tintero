// Tintero · formas, granos y biblioteca de pinceles. Todo se genera por código.
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
function vnoise(seed) {           // ruido de valor repetible sin costuras
  const r = rng(seed), t = new Float32Array(65536); for (let i = 0; i < 65536; i++) t[i] = r();
  return (x, y, px, py = px) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const g = (a, b) => t[((((b % py) + py) % py) * 257 + ((a % px) + px) % px) & 65535];
    return lerp(lerp(g(xi, yi), g(xi + 1, yi), u), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), u), v); };
}
function fbm(n, u, v, p, oct) { let s = 0, a = .5, t = 0; for (let i = 0; i < oct; i++) { s += a * n(u * p, v * p, p); t += a; a *= .55; p *= 2; } return s / t; }

const GRAINS = {
  papel: ['Papel', (u, v, n) => clamp(.5 + (fbm(n, u, v, 40, 3) - .5) * 2.4)],
  rugoso: ['Papel rugoso', (u, v, n) => clamp(.5 + (fbm(n, u, v, 18, 4) - .5) * 3.2)],
  lienzo: ['Lienzo', (u, v, n) => { const a = Math.sin(u * Math.PI * 64), b = Math.sin(v * Math.PI * 64), k = (Math.floor(u * 32) + Math.floor(v * 32)) % 2; return clamp(.25 + .6 * Math.abs(k ? a : b) + (fbm(n, u, v, 30, 2) - .5) * .7); }],
  ruido: ['Ruido fino', (u, v, n, r) => r()],
  carbon: ['Carbón', (u, v, n) => clamp(.5 + (fbm(n, u, v * 1, 26, 4) - .47) * 4.2)],
  aguada: ['Aguada', (u, v, n) => clamp(.62 + (fbm(n, u, v, 4, 5) - .5) * 1.8)],
  cerdas: ['Cerdas', (u, v, n) => clamp(.5 + (n(u * 4, v * 90, 4, 90) * .6 + n(u * 8, v * 40, 8, 40) * .4 - .5) * 3)],
  puntos: ['Trama de puntos', (u, v) => { const a = (u * 16 % 1) - .5, b = (v * 16 % 1) - .5; return clamp(1.25 - Math.hypot(a, b) * 2.2); }],
  veta: ['Madera', (u, v, n) => clamp(.5 + .5 * Math.sin((v * 14 + n(u * 3, v * 6, 3, 6) * 2.2) * Math.PI * 2) * .8 + (fbm(n, u, v, 32, 2) - .5) * .8)],
  piedra: ['Piedra', (u, v, n) => clamp(Math.abs(fbm(n, u, v, 8, 5) - .5) * 7)],
  esponja: ['Esponja', (u, v, n) => smooth(.4, .56, fbm(n, u, v, 14, 3))],
  rayado: ['Rayado cruzado', (u, v, n) => { const w = n(u * 6, v * 6, 6) * .5; const a = Math.abs(((u + v) * 14 + w) % 1 - .5) * 2, b = Math.abs(((u - v + 1) * 14 + w) % 1 - .5) * 2; return clamp(Math.max(a, b) * 1.5 - .55); }]
};
const SHAPES = {
  redondo: ['Redondo', null],
  plano: ['Plano', (x, y) => smooth(1, .93, Math.abs(x)) * smooth(1, .93, Math.abs(y))],
  tiza: ['Tiza', (x, y, n) => { const d = Math.hypot(x, y); return smooth(1, .78, d + (n(x * 9 + 20, y * 9 + 20, 64) - .5) * .5) * smooth(.22, .55, n(x * 16 + 30, y * 16 + 30, 64) + .15); }],
  cerdas: ['Cerdas', dotsShape(90, .055, .13, 3)],
  abanico: ['Abanico', (x, y, n) => { const k = n(x * 26 + 40, 3.5, 128) ; return smooth(1, .8, Math.abs(x)) * smooth(1, .4, Math.abs(y) * (1.3 + k)) * smooth(.36, .6, k); }],
  salpicado: ['Salpicadura', dotsShape(46, .015, .15, 11)],
  rocio: ['Rocío', dotsShape(150, .01, .032, 5)],
  nube: ['Nube', (x, y, n) => { const d = Math.hypot(x, y); return clamp(smooth(1, .1, d) * clamp((fbm((a, b, p) => n(a + 9, b + 9, 256), x * .5 + .5, y * .5 + .5, 5, 4) - .28) * 2.2)); }],
  hoja: ['Hoja', (x, y) => { const w = .42 * Math.pow(Math.max(0, 1 - x * x), .8) * (1 - x * .35); const e = smooth(w, w - .05, Math.abs(y)); const vein = Math.min(Math.abs(y), Math.abs(((x * 5 + Math.abs(y) * 4) % 1 + 1) % 1 - .5) * .2 + .01); return e * (.55 + .45 * smooth(.0, .035, vein)); }],
  brizna: ['Brizna', (x, y) => { const c = (x * x - .4) * .35, w = .11 * (1 - (x + 1) / 2) + .008; return Math.abs(x) < 1 ? smooth(w, w * .5, Math.abs(y - c)) : 0; }],
  estrella: ['Estrella', (x, y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y), k = Math.abs(((a / (Math.PI * 2 / 5) + .25) % 1 + 1) % 1 - .5) * 2; const r = lerp(.4, .95, Math.pow(k, 1.25)); return smooth(r, r - .05, d); }],
  destello: ['Destello', (x, y) => { const d = Math.hypot(x, y); return clamp((.012 / (Math.abs(x * y) * 6 + .012)) * Math.pow(Math.max(0, 1 - d), 1.4) * 1.3 + smooth(.22, 0, d)); }],
  gota: ['Gota', (x, y) => { const t = (x + 1) / 2, w = .62 * Math.sqrt(Math.max(0, t * (1 - t))) * Math.pow(t, .7) * 1.7; return smooth(w, w - .06, Math.abs(y)); }],
  aro: ['Aro', (x, y) => { const d = Math.hypot(x, y); return smooth(.97, .9, d) * (.18 + .82 * smooth(.72, .86, d)); }],
  hexagono: ['Hexágono', (x, y) => { const q = Math.max(Math.abs(x) * .866 + Math.abs(y) * .5, Math.abs(y)); return smooth(.88, .84, q) * (.55 + .45 * smooth(.66, .82, q)); }],
  copo: ['Copo', (x, y) => { let a = Math.atan2(y, x), d = Math.hypot(x, y); a = Math.abs(((a / (Math.PI / 3)) % 1 + 1) % 1 - .5) * Math.PI / 3; const px = d * Math.cos(a), py = d * Math.sin(a); let v = py < .035 && px < .93 ? 1 : 0; for (const k of [.4, .62, .8]) if (Math.abs(py - (px - k) * 1.3) < .045 && px > k && px < k + .16) v = 1; return v; }],
  corazon: ['Corazón', (x, y) => { const X = x * 1.2, Y = -y * 1.2 + .15, q = X * X + Y * Y - 1; return smooth(.04, -.08, q * q * q - X * X * Y * Y * Y); }],
  borde: ['Borde irregular', (x, y, n) => { const a = Math.atan2(y, x), d = Math.hypot(x, y); return smooth(.03, -.03, d - .78 - (n(Math.cos(a) * 5 + 40, Math.sin(a) * 5 + 40, 128) - .5) * .4); }],
  ladrillo: ['Ladrillo', (x, y, n) => smooth(.94, .88, Math.abs(x) + (n(y * 6 + 9, 2, 64) - .5) * .06) * smooth(.46, .41, Math.abs(y) + (n(x * 8 + 9, 5, 64) - .5) * .05)],
  piel: ['Escama', (x, y) => { const d = Math.hypot(x, y); return smooth(.95, .9, d) * smooth(.62, .8, Math.hypot(x, y + .28)); }]
};
function dotsShape(n, a, b, seed) {
  const r = rng(seed), p = []; for (let i = 0; i < n; i++) { const t = r() * 6.283, d = Math.sqrt(r()) * (1 - b); p.push([Math.cos(t) * d, Math.sin(t) * d, lerp(a, b, r() ** 2), .5 + r() * .5]); }
  return (x, y) => { let v = 0; for (const [X, Y, R0, k] of p) { const d = Math.hypot(x - X, y - Y); if (d < R0) v = Math.max(v, k * smooth(R0, R0 * .55, d)); } return v; };
}
const shapeT = {}, grainT = {}, custom = {};   // custom: imágenes importadas por el usuario
function genTex(size, fn, seed, repeat) {
  const n = vnoise(seed), r = rng(seed + 1), d = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) { const v = repeat ? fn(x / size, y / size, n, r) : fn((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1, n, r); d[i] = d[i + 1] = d[i + 2] = d[i + 3] = clamp(v) * 255; }
  const t = tex(size, size, false, { mip: true, repeat }); upload(t, d); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D); return t;
}
function customTex(id, repeat) {
  const c = custom[id]; if (!c) return blank;
  if (!c.t) { const s = c.cv.width; c.t = tex(s, s, false, { mip: true, repeat }); upload(c.t, c.cv); gl.bindTexture(gl.TEXTURE_2D, c.t.t); gl.generateMipmap(gl.TEXTURE_2D); }
  return c.t;
}
const getShape = k => custom[k] ? customTex(k) : shapeT[k] || (shapeT[k] = SHAPES[k] && SHAPES[k][1] ? genTex(192, SHAPES[k][1], 7, false) : blank);
const getGrain = k => custom[k] ? customTex(k, true) : shapeG(k);
function shapeG(k) { return grainT[k] || (grainT[k] = GRAINS[k] ? genTex(256, GRAINS[k][1], 21, true) : blank); }

/* Parámetros de un pincel (los mismos que enseña el Taller):
 size/min/max  tamaño            sp espaciado       jit dispersión lateral   scat giro al azar
 follow gira con el trazo        rot ángulo fijo    round aplastamiento      count sellos por punto
 hard dureza   shape/grain/gs/gd/gm forma, grano, escala, profundidad, grano móvil
 flow flujo    build acumula     wet borde húmedo   mode fusión              core núcleo de luz
 pS/pO presión→tamaño/opacidad   tS/tO inclinación→tamaño/opacidad   vS velocidad→tamaño  az gira con el lápiz
 str estabilización              ti/to afinado al inicio/final (px×tamaño)   fade agotamiento
 hJ/sJ/vJ variación de color por sello   kJ por trazo   mix: mezcla húmeda {k arrastre, ch carga} */
const BASE = { size: 24, min: 1, max: 400, op: 1, sp: .06, jit: 0, scat: 0, follow: 0, rot: 0, round: 1, count: 1, hard: .95, shape: 'redondo', grain: 'papel', gs: 1, gd: 0, gm: 0, flow: 1, build: 0, wet: 0, mode: 0, core: 0, pS: .8, pO: 0, pC: 1, tS: 0, tO: 0, vS: 0, az: 0, str: .35, ti: 0, to: 0, fade: 0, hJ: 0, sJ: 0, vJ: 0, kJ: 0, wetOn: 0, k: .7, ch: .3 };
const LIB = [
  ['Bocetos', [
    ['Lápiz HB', { size: 9, max: 60, gd: .85, gs: 1.1, hard: .6, flow: .75, pS: .35, pO: .75, tS: 4, tO: .55, build: 1, sp: .12, str: .1 }],
    ['Lápiz 6B', { size: 18, max: 110, gd: .9, gs: 1.4, grain: 'rugoso', hard: .45, flow: .8, pS: .5, pO: .8, tS: 4, tO: .5, build: 1, sp: .1, str: .1 }],
    ['Portaminas', { size: 4, max: 24, gd: .5, hard: .85, flow: .9, pS: .25, pO: .6, sp: .1, str: .2 }],
    ['Lápiz azul', { size: 10, max: 70, gd: .8, hard: .6, flow: .55, pS: .3, pO: .8, build: 1, sp: .12, tS: 3, mode: 1 }],
    ['Lápiz de color', { size: 16, max: 100, gd: .95, grain: 'rugoso', gs: 1, hard: .5, flow: .6, pS: .3, pO: .8, build: 1, sp: .1, tS: 3, vJ: .05 }],
    ['Lápiz graso', { size: 22, max: 120, gd: .7, grain: 'rugoso', shape: 'borde', scat: 1, flow: .9, pS: .5, pO: .5, sp: .08 }],
    ['Sanguina', { size: 26, max: 160, gd: .9, grain: 'carbon', gs: 1.2, shape: 'tiza', scat: 1, flow: .8, pS: .4, pO: .7, tS: 2, sp: .07 }]]],
  ['Entintado', [
    ['Plumilla fina', { size: 10, max: 80, pS: 1, pC: 1.5, str: .55, ti: 2, to: 3, sp: .035, hard: 1 }],
    ['Tinta de estudio', { size: 18, max: 160, pS: .85, str: .7, ti: 1.5, to: 3, sp: .03, hard: 1 }],
    ['Línea técnica', { size: 6, max: 80, pS: 0, str: .5, sp: .04, hard: 1 }],
    ['Pincel japonés', { size: 38, max: 260, pS: 1, pC: 1.7, str: .5, ti: 2, to: 4, sp: .025, gd: .55, grain: 'cerdas', gm: 1, gs: 1.6, hard: .97, fade: .15 }],
    ['Tinta seca', { size: 28, max: 200, pS: .9, str: .35, ti: 1, to: 2, sp: .03, gd: .9, grain: 'carbon', gs: 1.4, flow: .9, pO: .4 }],
    ['Sangrado', { size: 16, max: 140, pS: .8, shape: 'borde', scat: 1, sp: .09, str: .4 }],
    ['Estilógrafo', { size: 14, max: 90, round: .35, rot: .8, pS: .3, sp: .025, hard: 1, str: .45 }],
    ['Gel', { size: 8, max: 50, pS: .15, hard: .97, flow: .95, sp: .04, str: .35 }]]],
  ['Caligrafía', [
    ['Monolínea', { size: 14, max: 160, pS: 0, str: .85, sp: .03, hard: 1 }],
    ['Cinta', { size: 34, max: 220, round: .14, rot: -.78, pS: .15, sp: .012, hard: 1, str: .7 }],
    ['Letra viva', { size: 34, max: 240, pS: 1, pC: 2, str: .85, ti: 2, to: 2.5, sp: .025, hard: 1 }],
    ['Cálamo', { size: 32, max: 200, round: .22, rot: .5, pS: .3, sp: .014, hard: 1, str: .55, gd: .35, grain: 'papel' }],
    ['Rotulador pincel', { size: 36, max: 220, pS: .95, pC: 1.5, str: .7, ti: 1.5, to: 2.5, gd: .4, grain: 'cerdas', gm: 1, sp: .025, gs: 1.3 }],
    ['Tiza de pizarra', { size: 24, max: 180, pS: .3, str: .7, shape: 'tiza', scat: 1, gd: .8, grain: 'carbon', sp: .06 }]]],
  ['Pintura', [
    ['Redondo opaco', { size: 40, max: 400, hard: .9, pS: .7, pO: .3, sp: .04, str: .2 }],
    ['Óleo cargado', { size: 60, max: 400, shape: 'cerdas', follow: 1, sp: .035, gd: .35, grain: 'lienzo', gs: 1.4, wetOn: 1, k: .8, ch: .55, vJ: .05, pS: .3, pO: .5 }],
    ['Óleo plano', { size: 64, max: 400, shape: 'plano', round: .28, rot: 1.57, follow: 1, sp: .04, gd: .4, grain: 'cerdas', wetOn: 1, k: .82, ch: .5, pS: .1, pO: .6 }],
    ['Gouache', { size: 56, max: 400, hard: .86, gd: .45, grain: 'rugoso', gs: 1.8, pS: .5, pO: .45, sp: .04, vJ: .02 }],
    ['Acrílico', { size: 60, max: 400, shape: 'plano', round: .4, rot: 1.57, follow: 1, gd: .6, grain: 'cerdas', gm: 1, gs: 1.7, sp: .025, pS: .25, pO: .35, vJ: .04 }],
    ['Témpera seca', { size: 70, max: 400, shape: 'tiza', scat: 1, gd: .9, grain: 'lienzo', gs: 1.7, sp: .06, pS: .3, pO: .7 }],
    ['Abanico', { size: 100, max: 500, shape: 'abanico', rot: 1.57, follow: 1, sp: .02, pS: .3, pO: .5, flow: .8 }],
    ['Mezclador húmedo', { size: 70, max: 400, hard: .4, wetOn: 1, k: .85, ch: .12, sp: .05, pS: .3, pO: .5 }]]],
  ['Acuarela', [
    ['Aguada', { size: 110, max: 600, hard: .72, wet: 1, gd: .5, grain: 'aguada', gs: 2.6, flow: .8, op: .7, pS: .5, pO: .3, sp: .03, mode: 1 }],
    ['Redondo húmedo', { size: 46, max: 300, hard: .66, wet: 1, gd: .35, grain: 'rugoso', gs: 1.7, flow: .85, op: .75, pS: .85, pC: 1.3, sp: .025, mode: 1, to: 1 }],
    ['Mancha viva', { size: 150, max: 700, shape: 'nube', scat: 1, wet: .7, flow: .3, build: 1, sp: .12, op: .8, mode: 1, pO: .4, pS: .4 }],
    ['Pigmento granulado', { size: 90, max: 500, hard: .5, gd: .95, grain: 'piedra', gs: 1.7, flow: .7, op: .7, mode: 1, pO: .4, sp: .04 }],
    ['Salpicado de agua', { size: 170, max: 700, shape: 'salpicado', scat: 1, wet: .8, sp: .7, jit: .5, op: .75, mode: 1, pS: .6 }],
    ['Borde de charco', { size: 80, max: 500, shape: 'borde', scat: .3, wet: 1, sp: .05, op: .6, mode: 1, gd: .4, grain: 'aguada', gs: 2 }]]],
  ['Aerógrafo', [
    ['Difuso suave', { size: 160, max: 900, hard: 0, flow: .16, build: 1, pS: .1, pO: .8, sp: .06 }],
    ['Difuso medio', { size: 120, max: 800, hard: .35, flow: .2, build: 1, pS: .2, pO: .8, sp: .05 }],
    ['Difuso duro', { size: 90, max: 700, hard: .8, flow: .3, build: 1, pS: .3, pO: .7, sp: .05 }],
    ['Definido', { size: 60, max: 600, hard: .98, pS: .4, sp: .03 }],
    ['Niebla granulada', { size: 180, max: 900, hard: 0, gd: 1, grain: 'ruido', gs: 1, flow: .35, build: 1, pO: .8, pS: .1, sp: .08 }],
    ['Bruma', { size: 260, max: 1000, shape: 'nube', scat: 1, flow: .12, build: 1, sp: .1, pO: .7, pS: .2 }]]],
  ['Carboncillo', [
    ['Carbón de vid', { size: 20, max: 140, gd: 1, grain: 'carbon', hard: .5, flow: .8, pS: .4, pO: .8, tS: 4, tO: .4, build: 1, sp: .08, str: .1 }],
    ['Barra de carbón', { size: 80, max: 400, shape: 'plano', round: .35, az: 1, gd: 1, grain: 'carbon', gs: 1.6, flow: .75, pO: .8, pS: .1, sp: .04 }],
    ['Carbón compacto', { size: 44, max: 260, shape: 'tiza', scat: 1, gd: .8, grain: 'rugoso', gs: 1.3, flow: .95, pO: .6, pS: .4, sp: .06 }],
    ['Pastel blando', { size: 70, max: 400, shape: 'tiza', scat: 1, gd: .75, grain: 'papel', gs: 2, flow: .85, pO: .6, pS: .3, sp: .06, vJ: .04 }],
    ['Cera', { size: 40, max: 240, shape: 'borde', scat: 1, gd: .95, grain: 'esponja', gs: .8, pO: .5, pS: .3, sp: .06 }],
    ['Difumino', { size: 70, max: 400, hard: .1, wetOn: 1, k: .8, ch: 0, gd: .4, grain: 'papel', sp: .06, pO: .6, pS: .2 }]]],
  ['Rotuladores', [
    ['Punta biselada', { size: 44, max: 240, shape: 'plano', round: .3, rot: -.6, op: .7, mode: 1, pS: 0, sp: .02, str: .4 }],
    ['Alcohol', { size: 46, max: 260, hard: .9, op: .6, mode: 1, pS: .25, sp: .03, wet: .25 }],
    ['Resaltador', { size: 48, max: 220, shape: 'plano', round: .45, rot: 1.57, op: .5, mode: 1, pS: 0, sp: .02, str: .5 }],
    ['Fieltro gastado', { size: 28, max: 180, gd: .75, grain: 'cerdas', gm: 1, gs: 1.2, pS: .4, sp: .025, op: .92 }],
    ['Marcador de pintura', { size: 30, max: 200, hard: .97, pS: .1, sp: .03, str: .4 }]]],
  ['Aerosoles', [
    ['Lata fina', { size: 90, max: 500, hard: .15, gd: .85, grain: 'ruido', flow: .5, build: 1, pO: .5, sp: .07 }],
    ['Lata gruesa', { size: 180, max: 800, hard: .1, gd: .9, grain: 'ruido', gs: 1.4, flow: .6, build: 1, pO: .5, sp: .07 }],
    ['Salpicado', { size: 160, max: 800, shape: 'salpicado', scat: 1, sp: .9, jit: .8, pS: .7 }],
    ['Rocío fino', { size: 200, max: 900, shape: 'rocio', scat: 1, sp: .35, jit: .4, pS: .5 }],
    ['Cepillo de dientes', { size: 240, max: 900, shape: 'rocio', scat: 1, sp: .8, jit: 1, count: 2, pS: .8 }]]],
  ['Texturas', [
    ['Lienzo', { size: 200, max: 900, hard: .2, gd: 1, grain: 'lienzo', gs: 1.8, flow: .7, sp: .05, pO: .6, pS: .1 }],
    ['Trama', { size: 200, max: 900, hard: .9, gd: 1, grain: 'puntos', gs: 1.6, flow: .75, sp: .05, pO: .6, pS: .1 }],
    ['Rayado cruzado', { size: 180, max: 900, hard: .3, gd: 1, grain: 'rayado', gs: 1.8, flow: .75, sp: .05, pO: .7, pS: .1 }],
    ['Madera', { size: 220, max: 900, hard: .3, gd: 1, grain: 'veta', gs: 2.6, flow: .65, sp: .05, pO: .6, pS: .1 }],
    ['Piedra', { size: 220, max: 900, hard: .2, gd: 1, grain: 'piedra', gs: 2, flow: .7, sp: .05, pO: .6, pS: .1 }],
    ['Esponja', { size: 160, max: 800, shape: 'nube', scat: 1, gd: 1, grain: 'esponja', gs: 1.4, flow: .7, sp: .15, pO: .6, pS: .2 }],
    ['Óxido', { size: 200, max: 900, shape: 'nube', scat: 1, gd: .9, grain: 'carbon', gs: 2.4, flow: .5, build: 1, sp: .15, hJ: .03, vJ: .12, pO: .6 }]]],
  ['Naturaleza', [
    ['Follaje', { size: 60, max: 400, shape: 'hoja', scat: 1, sp: .45, jit: .9, count: 2, pS: .5, hJ: .04, vJ: .2, sJ: .1 }],
    ['Hierba', { size: 110, max: 500, shape: 'brizna', rot: -1.57, scat: .12, sp: .12, jit: .2, pS: .5, vJ: .22, hJ: .03 }],
    ['Nubes', { size: 260, max: 1000, shape: 'nube', scat: 1, flow: .22, build: 1, sp: .1, jit: .25, pO: .6, pS: .3 }],
    ['Nieve', { size: 60, max: 400, shape: 'copo', scat: 1, sp: 1.6, jit: 2, pS: .8 }],
    ['Lluvia', { size: 90, max: 500, shape: 'gota', rot: 1.57, sp: .9, jit: 2, round: .12, pS: .6, op: .7 }],
    ['Escamas', { size: 60, max: 300, shape: 'piel', follow: 1, sp: .62, pS: .3, vJ: .08 }],
    ['Muro', { size: 90, max: 400, shape: 'ladrillo', follow: 1, sp: 1.02, pS: 0, vJ: .12, gd: .3, grain: 'piedra' }]]],
  ['Luz', [
    ['Neón', { size: 40, max: 300, hard: .22, core: 1, flow: .9, mode: 9, sp: .03, pS: .4, str: .6 }],
    ['Halo', { size: 200, max: 900, hard: 0, flow: .12, build: 1, mode: 9, sp: .06, pO: .7, pS: .1 }],
    ['Destellos', { size: 90, max: 500, shape: 'destello', sp: 1.1, jit: 1.4, mode: 9, pS: .9, vJ: .1 }],
    ['Bokeh', { size: 120, max: 600, shape: 'hexagono', sp: 1.2, jit: 1.6, op: .6, mode: 9, pS: .8, hJ: .06, vJ: .2 }],
    ['Polvo de estrellas', { size: 180, max: 800, shape: 'rocio', scat: 1, sp: .5, jit: .8, mode: 9, pS: .5, vJ: .3 }],
    ['Haz', { size: 120, max: 700, hard: 0, round: .08, follow: 1, flow: .35, build: 1, mode: 9, sp: .02, ti: 2, to: 2, pS: .6 }]]],
  ['Sellos', [
    ['Estrellas', { size: 70, max: 400, shape: 'estrella', scat: 1, sp: 1.3, jit: .5, pS: .6 }],
    ['Corazones', { size: 70, max: 400, shape: 'corazon', scat: .15, sp: 1.3, jit: .4, pS: .6 }],
    ['Burbujas', { size: 80, max: 400, shape: 'aro', sp: .9, jit: 1.2, pS: .8, op: .8 }],
    ['Confeti', { size: 34, max: 200, shape: 'plano', round: .55, scat: 1, sp: 1, jit: 3, count: 2, hJ: 1, pS: .4 }],
    ['Puntos', { size: 24, max: 200, hard: 1, sp: 1.8, pS: .3, str: .6 }],
    ['Costura', { size: 30, max: 200, round: .22, follow: 1, sp: 1.6, pS: 0, hard: 1, str: .6 }]]],
  ['Retoque', [
    ['Borrador limpio', { size: 50, max: 600, hard: .97, pS: .4, sp: .03 }],
    ['Suavizador', { size: 110, max: 700, hard: 0, wetOn: 1, k: .75, ch: 0, sp: .05, pO: .5, pS: .2 }],
    ['Arrastre de cerdas', { size: 90, max: 600, shape: 'cerdas', follow: 1, wetOn: 1, k: .93, ch: 0, sp: .03, pO: .3, pS: .2 }],
    ['Grano de piel', { size: 140, max: 700, hard: .2, gd: 1, grain: 'ruido', flow: .18, build: 1, sp: .1, pO: .6 }],
    ['Cabello', { size: 46, max: 300, shape: 'cerdas', follow: 1, sp: .02, pS: .7, ti: 2, to: 3, str: .5, flow: .8, pO: .3 }]]]
];
let brushes = [];   // {id,name,set,def,...params}
function loadBrushes() {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('tintero.pinceles') || '{}'); } catch { }
  brushes = LIB.flatMap(([set, l]) => l.map(([name, p]) => { const id = set + '/' + name, d = { ...BASE, ...p }; return { ...d, ...(saved.ed && saved.ed[id]), id, name, set, def: d }; }));
  for (const b of saved.own || []) brushes.push({ ...BASE, ...b, own: true });
}
function saveBrushes() {
  const ed = {}; for (const b of brushes) if (!b.own) { const d = {}; for (const k in BASE) if (b[k] !== b.def[k]) d[k] = b[k]; if (Object.keys(d).length) ed[b.id] = d; }
  const own = brushes.filter(b => b.own).map(({ def, prev, ...b }) => b);
  try { localStorage.setItem('tintero.pinceles', JSON.stringify({ ed, own })); } catch { }
}
const brushSets = () => [...(brushes.some(b => b.own) ? ['Míos'] : []), ...LIB.map(s => s[0])];
