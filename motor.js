// Tintero · motor de pintura en WebGL2.
// Todas las texturas del documento guardan color premultiplicado y la fila 0 es la de arriba.
const $ = id => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const stage = $('stage');
const gl = stage.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
let HF = false;
if (gl) {
  HF = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  gl.disable(gl.DEPTH_TEST);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
}

const MODES = ['Normal', 'Multiplicar', 'Oscurecer', 'Subexponer color', 'Subexposición lineal', 'Color más oscuro',
  'Aclarar', 'Trama', 'Sobreexponer color', 'Añadir', 'Color más claro', 'Superponer', 'Luz suave', 'Luz fuerte',
  'Luz intensa', 'Luz lineal', 'Luz focal', 'Mezcla definida', 'Diferencia', 'Exclusión', 'Restar', 'Dividir',
  'Tono', 'Saturación', 'Color', 'Luminosidad'];

/* ---------- Texturas ---------- */
const owned = new Set();           // texturas de capas, para liberar las que nadie usa
function tex(w, h, f = false, opt = {}) {
  const t = gl.createTexture(), half = f && HF;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, opt.mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, half ? gl.RGBA16F : gl.RGBA8, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opt.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const wr = opt.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, fb, w, h, f: half, id: uid(), rev: 0, saved: -1 };
}
function freeTex(x) { if (!x || x.dead) return; x.dead = true; gl.deleteTexture(x.t); gl.deleteFramebuffer(x.fb); owned.delete(x); }
function layerTex(w, h) { const x = tex(w, h); owned.add(x); clearTex(x); return x; }
function clearTex(x, r, c = [0, 0, 0, 0]) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb);
  if (r) { gl.enable(gl.SCISSOR_TEST); gl.scissor(r.x, r.y, r.w, r.h); } else gl.disable(gl.SCISSOR_TEST);
  gl.clearColor(...c); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.SCISSOR_TEST);
}
function copyRect(src, dst, r, dx = r.x, dy = r.y) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, src.fb);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, dst.t);
  gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, dx, dy, r.x, r.y, r.w, r.h);
}
function readTex(x, r = { x: 0, y: 0, w: x.w, h: x.h }) {
  const d = new Uint8Array(r.w * r.h * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb);
  gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, d);
  return d;
}
// Lectura sin bloquear el trazo: el GPU copia a un búfer y se recoge cuando está listo.
async function readTexAsync(x, w = x.w, h = x.h) {
  const b = gl.createBuffer(), n = w * h * 4;
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, n, gl.STREAM_READ);
  gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  for (let i = 0; i < 400; i++) {
    const st = gl.clientWaitSync(s, 0, 0);
    if (st === gl.ALREADY_SIGNALED || st === gl.CONDITION_SATISFIED || st === gl.WAIT_FAILED) break;
    await new Promise(r => setTimeout(r, 6));
  }
  gl.deleteSync(s);
  const d = new Uint8Array(n);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b);
  gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b);
  return d;
}
function upload(x, src, r, premul = true) {
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul && !(src instanceof Uint8Array));
  if (src instanceof Uint8Array) gl.texSubImage2D(gl.TEXTURE_2D, 0, r ? r.x : 0, r ? r.y : 0, r ? r.w : x.w, r ? r.h : x.h, gl.RGBA, gl.UNSIGNED_BYTE, src);
  else gl.texSubImage2D(gl.TEXTURE_2D, 0, r ? r.x : 0, r ? r.y : 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}

/* ---------- Rectángulos ---------- */
const R = {
  full: () => ({ x: 0, y: 0, w: doc.w, h: doc.h }),
  of(x0, y0, x1, y1, W = doc.w, H = doc.h) {
    x0 = clamp(Math.floor(x0), 0, W); y0 = clamp(Math.floor(y0), 0, H);
    x1 = clamp(Math.ceil(x1), 0, W); y1 = clamp(Math.ceil(y1), 0, H);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  },
  join(a, b) {
    if (!a) return b; if (!b) return a;
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
};

/* ---------- Programas ---------- */
const QUAD_VS = `#version 300 es
in vec2 aP; out vec2 uv; void main(){ uv=aP; gl_Position=vec4(aP*2.-1.,0.,1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 uv; out vec4 o;
`;
const BLEND = `
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
float sat(vec3 c){return max(max(c.r,c.g),c.b)-min(min(c.r,c.g),c.b);}
vec3 clipc(vec3 c){float l=lum(c),n=min(min(c.r,c.g),c.b),x=max(max(c.r,c.g),c.b);
 if(n<0.)c=l+(c-l)*l/max(l-n,1e-5); if(x>1.)c=l+(c-l)*(1.-l)/max(x-l,1e-5); return c;}
vec3 setl(vec3 c,float l){return clipc(c+(l-lum(c)));}
vec3 sets(vec3 c,float s){float mn=min(min(c.r,c.g),c.b),mx=max(max(c.r,c.g),c.b);return mx>mn?(c-mn)*s/(mx-mn):vec3(0.);}
float burn(float b,float s){return b>=1.?1.:s<=0.?0.:1.-min(1.,(1.-b)/s);}
float dodge(float b,float s){return b<=0.?0.:s>=1.?1.:min(1.,b/(1.-s));}
float soft(float b,float s){if(s<=.5)return b-(1.-2.*s)*b*(1.-b);float d=b<=.25?((16.*b-12.)*b+4.)*b:sqrt(b);return b+(2.*s-1.)*(d-b);}
float vivid(float b,float s){return s<.5?burn(b,2.*s):dodge(b,2.*s-1.);}
float pin(float b,float s){return s<.5?min(b,2.*s):max(b,2.*s-1.);}
vec3 mixmode(int m,vec3 b,vec3 s){
 if(m==0)return s; if(m==1)return b*s; if(m==2)return min(b,s);
 if(m==3)return vec3(burn(b.r,s.r),burn(b.g,s.g),burn(b.b,s.b));
 if(m==4)return max(b+s-1.,0.); if(m==5)return lum(s)<lum(b)?s:b;
 if(m==6)return max(b,s); if(m==7)return b+s-b*s;
 if(m==8)return vec3(dodge(b.r,s.r),dodge(b.g,s.g),dodge(b.b,s.b));
 if(m==9)return min(b+s,1.); if(m==10)return lum(s)>lum(b)?s:b;
 if(m==11)return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b));
 if(m==12)return vec3(soft(b.r,s.r),soft(b.g,s.g),soft(b.b,s.b));
 if(m==13)return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,s));
 if(m==14)return vec3(vivid(b.r,s.r),vivid(b.g,s.g),vivid(b.b,s.b));
 if(m==15)return clamp(b+2.*s-1.,0.,1.);
 if(m==16)return vec3(pin(b.r,s.r),pin(b.g,s.g),pin(b.b,s.b));
 if(m==17)return step(1.,b+s); if(m==18)return abs(b-s); if(m==19)return b+s-2.*b*s;
 if(m==20)return max(b-s,0.); if(m==21)return min(b/max(s,vec3(1e-4)),1.);
 if(m==22)return setl(sets(s,sat(b)),lum(b)); if(m==23)return setl(sets(b,sat(s)),lum(b));
 if(m==24)return setl(s,lum(b)); return setl(b,lum(s));
}
vec4 over(int m,vec4 b,vec4 s){
 if(m==0)return s+b*(1.-s.a);
 vec3 cb=b.a>0.?clamp(b.rgb/b.a,0.,1.):vec3(0.), cs=s.a>0.?clamp(s.rgb/s.a,0.,1.):vec3(0.);
 return vec4(s.rgb*(1.-b.a)+b.rgb*(1.-s.a)+s.a*b.a*mixmode(m,cb,cs), s.a+b.a-s.a*b.a);
}`;
const STROKE = `
uniform sampler2D uS,uSel,uSrc; uniform bool uHasSel,uErase,uLock,uClone,uToMask; uniform float uSOp,uWet; uniform int uSM; uniform vec2 uOff;
vec4 stroke(vec4 L,vec2 p){
 vec4 s=texture(uS,p);
 if(uClone){ vec2 q=p+uOff; s=(q.x<0.||q.y<0.||q.x>1.||q.y>1.)?vec4(0.):texture(uSrc,q)*s.a; }
 if(uWet>0.) s*=mix(1.,.42+2.6*s.a*(1.-s.a)+.35*smoothstep(.08,.0,abs(s.a-.42)),uWet);
 s=min(s*uSOp,vec4(1.)); if(uHasSel) s*=texture(uSel,p).r;
 if(uErase) return uLock?L:L*(1.-s.a);
 if(uToMask){ float g=lum(s.rgb); return vec4(vec3(g)+L.rgb*(1.-s.a),1.); }
 if(uLock){ if(L.a<=0.)return L; vec4 c=over(uSM,vec4(L.rgb/L.a,1.),s); return vec4(c.rgb*L.a,L.a); }
 return over(uSM,L,s);
}`;
const FS = {
  copy: `uniform sampler2D uT; uniform mat3 uM; uniform vec4 uOut; void main(){ vec2 p=(uM*vec3(uv,1.)).xy; o=(p.x<0.||p.y<0.||p.x>1.||p.y>1.)?uOut:texture(uT,p); }`,
  layer: BLEND + STROKE + `uniform sampler2D uL,uD,uMask,uB,uBM; uniform bool uHasS,uHasMask,uClip,uHasBM,uSMask; uniform float uOp,uBOp; uniform int uMode;
void main(){ vec4 c=texture(uL,uv); if(uHasS&&!uSMask)c=stroke(c,uv);
 if(uHasMask){ vec4 m=texture(uMask,uv); if(uHasS&&uSMask)m=stroke(m,uv); c*=m.r; }
 if(uClip){ float a=texture(uB,uv).a*uBOp; if(uHasBM)a*=texture(uBM,uv).r; c*=a; }
 c*=uOp; o=uMode==0?c:over(uMode,texture(uD,uv),c); }`,
  bake: BLEND + STROKE + `uniform sampler2D uL; void main(){ o=stroke(texture(uL,uv),uv); }`,
  mixfx: `uniform sampler2D uA,uF,uS,uSel; uniform bool uHasSel,uPencil,uLock; void main(){ vec4 a=texture(uA,uv),f=texture(uF,uv); float k=1.;
 if(uHasSel)k=texture(uSel,uv).r; if(uPencil)k*=texture(uS,uv).a; if(uLock&&a.a>0.&&f.a>0.)f=f/f.a*a.a; else if(uLock)f=a; o=mix(a,f,k); }`,
  selcut: `uniform sampler2D uL,uSel; uniform bool uInv; void main(){ float k=texture(uSel,uv).r; o=texture(uL,uv)*(uInv?1.-k:k); }`,
  fill: `uniform sampler2D uSel; uniform vec4 uC; void main(){ o=uC*texture(uSel,uv).r; }`,
  smear: `uniform sampler2D uT,uShape,uGrain,uSel; uniform vec2 uRes,uP,uPrev; uniform float uSize,uAng,uRound,uHard,uK,uCh,uGD,uGS; uniform vec4 uC; uniform bool uHasSel,uLock,uTex;
void main(){ vec2 p=uv*uRes,d=p-uP; float c=cos(uAng),s=sin(uAng); vec2 q=vec2(c*d.x+s*d.y,(-s*d.x+c*d.y)/uRound)/(uSize*.5);
 float m; if(uTex){ if(abs(q.x)>1.||abs(q.y)>1.)discard; m=texture(uShape,q*.5+.5).r; } else { float r=length(q); if(r>1.)discard; float h=min(uHard,.92); m=1.-smoothstep(h,1.,r); }
 m*=mix(1.,texture(uGrain,p/uGS).r*1.5,uGD); m=clamp(m,0.,1.);
 if(uHasSel)m*=texture(uSel,uv).r;
 vec4 L=texture(uT,uv); vec4 w=texture(uT,(p-(uP-uPrev))/uRes); w=mix(w,uC,uCh);
 vec4 r=mix(L,w,uK*m); if(uLock) r=L.a>0.&&r.a>0.?vec4(r.rgb/r.a*L.a,L.a):L; o=r; }`,
  liq: `uniform sampler2D uT; uniform vec2 uRes,uP,uV; uniform float uSize,uK; uniform int uKind;
void main(){ vec2 p=uv*uRes,d=p-uP; float r=length(d)/(uSize*.5); if(r>1.)discard; float m=1.-r*r; m*=m; vec2 v=vec2(0.);
 if(uKind==0)v=uV*m; else if(uKind==1||uKind==2){ float a=(uKind==1?-.12:.12)*uK*m; v=d-mat2(cos(a),sin(a),-sin(a),cos(a))*d; }
 else if(uKind==3)v=-d*m*.08*uK; else if(uKind==4)v=d*m*.08*uK;
 else if(uKind==5){ float h=fract(sin(dot(floor(p/5.),vec2(12.9898,78.233)))*43758.5453)*6.283; v=vec2(cos(h),sin(h))*m*uK*2.2; }
 if(uKind==6){ o=vec4(texture(uT,uv).xy*(1.-.16*uK*m),0.,1.); return; }
 o=vec4(texture(uT,(p-v)/uRes).xy-v,0.,1.); }`,
  liqshow: `uniform sampler2D uT,uM; uniform vec2 uRes; uniform float uAmt; void main(){ vec2 q=uv+texture(uM,uv).xy*uAmt/uRes; o=(q.x<0.||q.y<0.||q.x>1.||q.y>1.)?vec4(0.):texture(uT,q); }`,
  view: `uniform sampler2D uT,uSel; uniform vec2 uRes; uniform float uScale,uHatch,uTime,uDpr; uniform bool uCheck;
void main(){ vec4 c=texture(uT,uv); if(uScale<.7){ vec2 d=.25*vec2(1./uScale)/uRes; c=.25*(texture(uT,uv+d)+texture(uT,uv-d)+texture(uT,uv+vec2(d.x,-d.y))+texture(uT,uv+vec2(-d.x,d.y))); }
 if(uScale>5.) c=texelFetch(uT,ivec2(uv*uRes),0);
 if(uCheck){ vec2 g=floor(gl_FragCoord.xy/(9.*uDpr)); c=c+vec4(vec3(mod(g.x+g.y,2.)<1.?.80:.90),1.)*(1.-c.a); }
 if(uHatch>0.){ float k=1.-texture(uSel,uv).r; float z=mod(gl_FragCoord.x+gl_FragCoord.y+uTime,14.*uDpr)/(14.*uDpr); float s=smoothstep(.0,.08,z)*smoothstep(.5,.42,z);
  c.rgb=mix(c.rgb,mix(vec3(.16),vec3(.75),s),k*uHatch); }
 o=vec4(c.rgb,1.); }`,
  fx: BLEND + `uniform sampler2D uT,uLut,uT2; uniform vec2 uRes; uniform int uK; uniform vec4 a,b,c;
vec3 rgb2hsl(vec3 c){float mx=max(max(c.r,c.g),c.b),mn=min(min(c.r,c.g),c.b),l=(mx+mn)*.5,d=mx-mn,h=0.,s=0.; if(d>1e-5){s=l>.5?d/(2.-mx-mn):d/(mx+mn);
 h=mx==c.r?(c.g-c.b)/d+(c.g<c.b?6.:0.):mx==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.; h/=6.;} return vec3(h,s,l);}
vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);}
vec3 hsl2rgb(vec3 x){return x.z+x.y*(hue(x.x)-.5)*(1.-abs(2.*x.z-1.));}
float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x),f.y);}
vec4 T(vec2 p){return (p.x<0.||p.y<0.||p.x>1.||p.y>1.)?vec4(0.):texture(uT,p);}
float dots(float v,float ang,float sz){vec2 p=uv*uRes;float s=sin(ang),k=cos(ang);p=mat2(k,-s,s,k)*p/sz;vec2 f=fract(p)-.5;return smoothstep(-.12,.12,sqrt(clamp(v,0.,1.))*.72-length(f));}
void main(){ vec4 t=texture(uT,uv); vec3 q=t.a>0.?t.rgb/t.a:vec3(0.);
 if(uK==0){ vec3 h=rgb2hsl(q); h.x=fract(h.x+a.x); h.y=clamp(h.y*(1.+a.y),0.,1.); q=hsl2rgb(h); q=a.z>0.?mix(q,vec3(1.),a.z):q*(1.+a.z); }
 else if(uK==1){ float l=lum(q); float s=1.-smoothstep(0.,.55,l),hi=smoothstep(.45,1.,l),m=1.-abs(l*2.-1.); q=clamp(q+a.xyz*s*.4+b.xyz*m*.4+c.xyz*hi*.4,0.,1.); q=setl(q,mix(lum(q),l,.5)); }
 else if(uK==2){ q=vec3(texture(uLut,vec2(q.r*.996+.002,.5)).r,texture(uLut,vec2(q.g*.996+.002,.5)).g,texture(uLut,vec2(q.b*.996+.002,.5)).b); }
 else if(uK==3){ q=mix(q,texture(uLut,vec2(lum(q)*.996+.002,.5)).rgb,a.x); }
 else if(uK==4){ vec4 s=vec4(0.);float w=0.;for(int i=-20;i<=20;i++){float g=exp(-float(i*i)/178.);s+=T(uv+a.xy*float(i)*.15/uRes)*g;w+=g;} o=s/w;return; }
 else if(uK==5){ vec4 s=vec4(0.);float j=rnd(uv*uRes)-.5;for(int i=0;i<40;i++)s+=T(uv+a.xy*((float(i)+j)/39.-.5)/uRes); o=s/40.;return; }
 else if(uK==6){ vec4 s=vec4(0.);float j=rnd(uv*uRes);for(int i=0;i<40;i++)s+=T(mix(uv,a.zw,a.x*(float(i)+j)/40.)); o=s/40.;return; }
 else if(uK==7){ vec2 p=uv*uRes/max(a.y,1.); vec3 n=a.z>.5?vec3(rnd(floor(p)),rnd(floor(p)+71.),rnd(floor(p)+139.)):vec3(rnd(floor(p))); q=clamp(q+(n-.5)*a.x*1.4,0.,1.); }
 else if(uK==8){ vec2 e=1./uRes; vec4 s=(texture(uT,uv+vec2(e.x,0))+texture(uT,uv-vec2(e.x,0))+texture(uT,uv+vec2(0,e.y))+texture(uT,uv-vec2(0,e.y)))*.25; vec4 r=t+(t-s)*a.x*5.; o=vec4(clamp(r.rgb,0.,t.a),t.a);return; }
 else if(uK==9){ float l=lum(q); o=t*smoothstep(a.y-.12,a.y+.12,l);return; }
 else if(uK==10){ vec4 g=texture(uT2,uv)*a.x*2.2; vec3 r=1.-(1.-t.rgb)*(1.-min(g.rgb,1.)); o=vec4(r,max(t.a,min(1.,g.a)));o.rgb=min(o.rgb,o.a);return; }
 else if(uK==11){ float n=a.x; vec2 bl=floor(uv*vec2(8.,uRes.y/max(a.y,2.))); float r=rnd(vec2(bl.y,a.z)); float sh=r>1.-n*.55?(rnd(bl.yy+a.z+3.)-.5)*n*.35:0.; vec2 u2=vec2(uv.x+sh,uv.y); float ab=n*.012;
  vec4 A=T(u2+vec2(ab,0)),B=T(u2),C=T(u2-vec2(ab,0)); o=vec4(A.r,B.g,C.b,max(max(A.a,B.a),C.a)); o.rgb*=1.-.18*n*step(.5,fract(uv.y*uRes.y/4.));return; }
 else if(uK==12){ float z=a.x; if(a.y<.5){ vec3 i=1.-q; float k=min(min(i.r,i.g),i.b); vec3 w=1.-vec3(dots(i.r-k*.6,.26,z),dots(i.g-k*.6,1.31,z),dots(i.b-k*.6,0.,z)); q=w*(1.-dots(k*.8,.785,z)); }
  else if(a.y<1.5) q=vec3(1.-dots(1.-lum(q),.785,z)); else { float d=dots(1.-lum(q),.785,z); q=mix(vec3(1.),q,d);} }
 else if(uK==13){ vec2 d=(a.z>.5?a.xy*vec2(1.):(uv-.5)*a.x*uRes*.12)/uRes; vec4 A=T(uv+d),C=T(uv-d); o=vec4(A.r,t.g,C.b,max(max(A.a,t.a),C.a));return; }
 else if(uK==14){ q=clamp((q-.5)*(1.+a.y*(a.y>0.?2.:1.))+.5+a.x*.5,0.,1.); }
 else if(uK==15) q=1.-q;
 else if(uK==16){ float n=max(2.,a.x); q=floor(q*(n-.001))/(n-1.); }
 else if(uK==17){ vec2 z=vec2(a.x)/uRes; vec2 c0=(floor(uv/z)+.5)*z; vec4 s=vec4(0.); for(int i=0;i<9;i++)s+=T(c0+(vec2(i%3,i/3)-1.)*z*.3); o=s/9.;return; }
 else if(uK==18){ q=mix(q,vec3(lum(q)),a.x); vec3 w=a.y>0.?vec3(1.,.86,.62):vec3(.72,.88,1.); q=mix(q,q*w*1.08,abs(a.y)); q*=1.-a.z*smoothstep(.25,.8,distance(uv,vec2(.5))); q=clamp(q,0.,1.); }
 o=vec4(q*t.a,t.a); }`
};
const STAMP_VS = `#version 300 es
in vec2 aP; in vec4 i0; in vec4 i1; in vec4 i2; uniform vec2 uRes;
out vec2 q; out vec2 dp; out vec2 lp; out vec4 col; flat out float sz;
void main(){ vec2 l=(aP*2.-1.); float s=max(i0.z,1.); vec2 k=l*(s*.5+1.); q=k/(s*.5); vec2 h=vec2(k.x,k.y*i1.x); float c=cos(i0.w),n=sin(i0.w);
 vec2 d=i0.xy+vec2(c*h.x-n*h.y,n*h.x+c*h.y); dp=d; lp=k+i2.xy; sz=s; col=vec4(i1.yzw,i2.z*min(1.,i0.z*i0.z)); gl_Position=vec4(d/uRes*2.-1.,0.,1.); }`;
const STAMP_FS = `#version 300 es
precision highp float; in vec2 q; in vec2 dp; in vec2 lp; in vec4 col; flat in float sz; out vec4 o;
uniform sampler2D uShape,uGrain; uniform bool uTex,uMove; uniform float uHard,uGD,uGS,uCore;
void main(){ float m,r=length(q);
 if(uTex){ if(abs(q.x)>1.||abs(q.y)>1.)discard; m=texture(uShape,q*.5+.5).r; }
 else { float w=2./sz; float t=clamp((r-uHard)/max(1.-uHard,.001),0.,1.); m=uHard>.97?1.:(1.-t*t)*(1.-t*t); m*=1.-smoothstep(1.-w,1.+w*.4,r); }
 float al=m*col.a;
 if(uGD>0.){ float g=texture(uGrain,(uMove?lp:dp)/uGS).r; float th=1.-al; al*=mix(1.,min(1.,smoothstep(th-.38,th+.3,g)*1.25),uGD); }
 vec3 c=mix(col.rgb,vec3(1.),uCore*smoothstep(.75,.0,r)); o=vec4(c*al,al); }`;
const MESH_VS = `#version 300 es
in vec2 aP; in vec2 aT; uniform vec2 uRes; out vec2 uv; void main(){ uv=aT; gl_Position=vec4(aP/uRes*2.-1.,0.,1.); }`;
const MESH_FS = HEAD + `uniform sampler2D uT; uniform bool uNear; void main(){ o=uNear?texelFetch(uT,ivec2(uv*vec2(textureSize(uT,0))),0):texture(uT,uv); }`;
const VIEW_VS = `#version 300 es
in vec2 aP; uniform mat3 uV; uniform vec2 uRes; out vec2 uv; void main(){ uv=aP; vec3 p=uV*vec3(aP*uRes,1.); gl_Position=vec4(p.xy,0.,1.); }`;

const progs = {};
function prog(name, vs, fs) {
  if (progs[name]) return progs[name];
  const p = gl.createProgram();
  for (const [ty, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  ['aP', 'i0', 'i1', 'i2', 'aT'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  let unit = 0;
  gl.useProgram(p);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i), l = gl.getUniformLocation(p, a.name);
    u[a.name] = { l, ty: a.type, unit: a.type === gl.SAMPLER_2D ? unit++ : -1 };
    if (u[a.name].unit >= 0) gl.uniform1i(l, u[a.name].unit);
  }
  return progs[name] = { p, u };
}
function setU(P, vals) {
  for (const k in P.u) {
    const { l, ty, unit } = P.u[k], v = vals[k];
    if (unit >= 0) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, (v || blank).t); continue; }
    if (ty === gl.FLOAT) gl.uniform1f(l, v || 0);
    else if (ty === gl.INT || ty === gl.BOOL) gl.uniform1i(l, +v || 0);
    else if (ty === gl.FLOAT_VEC2) gl.uniform2fv(l, v || [0, 0]);
    else if (ty === gl.FLOAT_VEC3) gl.uniform3fv(l, v || [0, 0, 0]);
    else if (ty === gl.FLOAT_VEC4) gl.uniform4fv(l, v || [0, 0, 0, 0]);
    else if (ty === gl.FLOAT_MAT3) gl.uniformMatrix3fv(l, false, v || [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }
}
let blank, quadVao, quadBuf, stVao, stBuf, meshVao, meshBuf;
function glInit() {
  quadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const quad = () => { gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
  quadVao = gl.createVertexArray(); gl.bindVertexArray(quadVao); quad();
  stVao = gl.createVertexArray(); gl.bindVertexArray(stVao); quad();
  stBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, stBuf);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(1 + i, 1); }
  meshVao = gl.createVertexArray(); gl.bindVertexArray(meshVao);
  meshBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 16, 8);
  blank = tex(1, 1); clearTex(blank);
}
function target(t, r) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h);
  if (r) { gl.enable(gl.SCISSOR_TEST); gl.scissor(r.x, r.y, r.w, r.h); } else gl.disable(gl.SCISSOR_TEST);
}
function pass(name, t, r, vals, blend = false) {
  const P = prog(name, QUAD_VS, HEAD + FS[name]);
  target(t, r); gl.useProgram(P.p); setU(P, vals);
  if (blend) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
  gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
}

/* ---------- Documento ---------- */
let doc = null;       // {id,name,w,h,layers[],groups{},active,bg,bgOn,...}
const W = {};         // texturas de trabajo del tamaño del lienzo
function work(k, f = false) { if (!W[k] || W[k].w !== doc.w || W[k].h !== doc.h) { freeTex(W[k]); W[k] = tex(doc.w, doc.h, f); clearTex(W[k]); } return W[k]; }
function reallocWork() { dirty = null; for (const k in W) { freeTex(W[k]); delete W[k]; } work('comp'); work('tmp'); work('stroke', true); belowOk = false; }
const maxLayers = (w = doc.w, h = doc.h) => clamp(Math.floor(400e6 / (w * h * 4)) - 5, 4, 60);

function newLayer(name, extra = {}) {
  return { id: uid(), name, tex: layerTex(doc.w, doc.h), mask: null, editMask: false, op: 1, mode: 0, vis: true, lock: false, alpha: false, clip: false, assist: false, group: null, ref: false, ...extra };
}
const act = () => doc.layers.find(l => l.id === doc.active) || doc.layers[doc.layers.length - 1];
const actIdx = () => doc.layers.indexOf(act());
const tgt = l => l.editMask && l.mask ? l.mask : l.tex;
const shown = l => l.vis && (!l.group || !doc.groups[l.group] || doc.groups[l.group].vis);
const opac = l => l.op * (l.group && doc.groups[l.group] ? doc.groups[l.group].op : 1);
function baseOf(i, list = doc.layers) { while (i >= 0 && list[i].clip) i--; return i; }

/* ---------- Composición ---------- */
const live = { on: false, op: 1, wet: 0, mode: 0, erase: false, clone: false, off: [0, 0], noSel: false, raw: false };
const sel = { on: false, feather: 0, cv: null, saved: [] };
let belowOk = false, belowIdx = 0, solo = null, onion = 0;
function strokeU(l) {
  const m = l.editMask && !!l.mask;
  return { uS: W.stroke, uSel: sel.on ? W.sel : null, uHasSel: sel.on && !live.noSel, uErase: live.erase, uLock: l.alpha && !m && !live.raw, uClone: live.clone, uSrc: live.clone ? W.backup : null, uOff: live.off, uToMask: m && !live.erase, uSOp: live.op, uWet: live.wet, uSM: live.mode };
}
function drawLayer(i, t, r, o = {}) {
  const list = o.list || doc.layers, l = list[i], b = l.clip ? baseOf(i, list) : -1, base = b >= 0 ? list[b] : null;
  const on = live.on && l === act() && !o.noStroke;
  const mode = o.normal ? 0 : l.mode;
  if (mode) copyRect(t, W.tmp, r);
  pass('layer', t, r, {
    ...(on ? strokeU(l) : {}), uL: l.tex, uD: mode ? W.tmp : null, uHasS: on, uSMask: l.editMask && !!l.mask,
    uMask: l.mask, uHasMask: !!l.mask, uClip: !!base, uB: base && base.tex, uBM: base && base.mask, uHasBM: !!(base && base.mask), uBOp: base ? base.op : 1,
    uOp: o.op ?? opac(l), uMode: mode
  }, !mode);
}
function bgCol() { return doc.bgOn ? [...hexRgb(doc.bg), 1] : [0, 0, 0, 0]; }
function visAt(i) { const l = doc.layers[i]; if (!shown(l)) return false; if (l.clip) { const b = baseOf(i); if (b < 0 || !shown(doc.layers[b])) return false; } return true; }
function compose(r) {
  if (!r) return;
  const n = doc.layers.length;
  if (solo !== null) {                    // asistencia de animación
    clearTex(W.comp, r, bgCol());
    for (let i = 0; i < n; i++) {
      const d = Math.abs(i - solo); if (i === 0 && doc.animBg) { drawLayer(0, W.comp, r); continue; }
      if (d && d <= onion) drawLayer(i, W.comp, r, { op: .35 / d });
    }
    if (doc.layers[solo]) drawLayer(solo, W.comp, r);
    return;
  }
  let from = 0;
  if (live.on && belowOk) { copyRect(W.below, W.comp, r); from = belowIdx; }
  else clearTex(W.comp, r, bgCol());
  for (let i = from; i < n; i++) if (visAt(i)) drawLayer(i, W.comp, r);
}
function cacheBelow() {                   // lo de abajo no cambia durante un trazo
  belowIdx = Math.max(0, baseOf(actIdx())); belowOk = false;
  if (belowIdx < 1 || solo !== null) return;
  work('below'); const was = live.on; live.on = false;
  clearTex(W.below, null, bgCol());
  for (let i = 0; i < belowIdx; i++) if (visAt(i)) drawLayer(i, W.below, R.full());
  live.on = was; belowOk = true;
}
let dirty = null, needFrame = true;
const touch = r => { dirty = R.join(dirty, r || R.full()); needFrame = true; };

/* ---------- Color ---------- */
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function rgbHex(r, g, b) { return '#' + [r, g, b].map(v => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join(''); }
function hsvRgb(h, s, v) { const f = n => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; }
function rgbHsv(r, g, b) { const m = Math.max(r, g, b), d = m - Math.min(r, g, b); let h = 0; if (d) h = m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, m ? d / m : 0, m]; }

/* ---------- Historial ---------- */
const hist = { list: [], at: 0, bytes: 0, max: 220e6, lim: 250 };
function snap() {
  const g = {}; for (const k in doc.groups) g[k] = { ...doc.groups[k] };
  return { layers: doc.layers.map(l => ({ ref_: l, p: { ...l } })), g, active: doc.active, bg: doc.bg, bgOn: doc.bgOn, w: doc.w, h: doc.h };
}
function restore(s) {
  const size = s.w !== doc.w || s.h !== doc.h;
  doc.w = s.w; doc.h = s.h; doc.bg = s.bg; doc.bgOn = s.bgOn; doc.active = s.active;
  doc.groups = {}; for (const k in s.g) doc.groups[k] = { ...s.g[k] };
  doc.layers = s.layers.map(({ ref_, p }) => Object.assign(ref_, p));
  if (size) { reallocWork(); selReset(); fitView(); }
}
function pushH(e) {
  for (const x of hist.list.splice(hist.at)) dropH(x);
  hist.list.push(e); hist.at++; hist.bytes += e.bytes || 0;
  while (hist.list.length > 1 && (hist.bytes > hist.max || hist.list.length > hist.lim)) { dropH(hist.list.shift()); hist.at--; }
  gcTex(); changed();
}
function dropH(e) { hist.bytes -= e.bytes || 0; e.free && e.free(); }
function gcTex() {
  const keep = new Set(), add = l => { keep.add(l.tex); l.mask && keep.add(l.mask); };
  doc.layers.forEach(add);
  for (const e of hist.list) for (const x of e.keep || []) keep.add(x);
  for (const x of [...owned]) if (!keep.has(x)) freeTex(x);
}
function pixelEntry(t, r, from) {
  const h = tex(r.w, r.h); copyRect(from, h, r, 0, 0);
  const swap = () => { copyRect(t, W.tmp, r); copyRect(h, t, { x: 0, y: 0, w: r.w, h: r.h }, r.x, r.y); copyRect(W.tmp, h, r, 0, 0); t.rev++; touch(r); };
  return { undo: swap, redo: swap, bytes: r.w * r.h * 4, free: () => freeTex(h), keep: [t] };
}
function structEntry(before) {
  const after = snap(), k = s => s.layers.flatMap(x => x.p.mask ? [x.p.tex, x.p.mask] : [x.p.tex]);
  return { undo: () => { restore(before); touch(); }, redo: () => { restore(after); touch(); }, bytes: 0, keep: [...k(before), ...k(after)] };
}
function struct(fn) { const b = snap(); if (fn() === false) return false; pushH(structEntry(b)); touch(); uiLayers(); return true; }
function multi(list) { return { undo: () => [...list].reverse().forEach(e => e.undo()), redo: () => list.forEach(e => e.redo()), bytes: list.reduce((a, e) => a + (e.bytes || 0), 0), free: () => list.forEach(e => e.free && e.free()), keep: list.flatMap(e => e.keep || []) }; }
function undo() { if (busy()) return finishTools(true); if (!hist.at) return toast('Nada que deshacer'); hist.list[--hist.at].undo(); toast('Deshacer'); changed(); uiLayers(); }
function redo() { if (busy()) return; if (hist.at >= hist.list.length) return toast('Nada que rehacer'); hist.list[hist.at++].redo(); toast('Rehacer'); changed(); uiLayers(); }
function clearHist() { hist.list.forEach(dropH); hist.list = []; hist.at = 0; hist.bytes = 0; }

// Funde lo que haya en la textura de trazo con la capa y guarda el paso.
function bakeStroke(r, l = act(), from = null) {
  if (!r) return;
  const t = tgt(l);
  const e = pixelEntry(t, r, from || t);
  copyRect(t, W.tmp, r);
  pass('bake', t, r, { ...strokeU(l), uL: W.tmp });
  t.rev++; pushH(e);
}

/* ---------- Selección ---------- */
function selCanvas() { if (!sel.cv || sel.cv.width !== doc.w || sel.cv.height !== doc.h) { sel.cv = document.createElement('canvas'); sel.cv.width = doc.w; sel.cv.height = doc.h; } return sel.cv; }
function selReset() { sel.on = false; sel.cv = null; sel.feather = 0; needFrame = true; if (typeof uiSel === 'function') uiSel(); }
function selApply() {
  const cv = selCanvas(), x = cv.getContext('2d', { willReadFrequently: false });
  const k = document.createElement('canvas'); k.width = k.height = 32; const kx = k.getContext('2d'); kx.drawImage(cv, 0, 0, 32, 32);
  sel.on = kx.getImageData(0, 0, 32, 32).data.some((v, i) => i % 4 === 3 && v > 0);
  work('sel'); upload(W.sel, cv);
  if (sel.on && sel.feather > .5) blur(W.sel, W.sel, sel.feather);
  needFrame = true; uiSel();
}
function selPath(draw, sub) { const x = selCanvas().getContext('2d'); x.save(); x.globalCompositeOperation = sub ? 'destination-out' : 'source-over'; x.fillStyle = '#fff'; x.beginPath(); draw(x); x.fill('evenodd'); x.restore(); selApply(); }
function selAll() { selPath(x => x.rect(0, 0, doc.w, doc.h)); }
function selInvert() { const c = selCanvas(), x = c.getContext('2d'); x.save(); x.globalCompositeOperation = 'xor'; x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h); x.restore(); selApply(); }
function selFromMask(m, sub) {   // m: Uint8Array de w*h
  const c = document.createElement('canvas'); c.width = doc.w; c.height = doc.h; const x = c.getContext('2d'), d = x.createImageData(doc.w, doc.h), p = new Uint32Array(d.data.buffer);
  for (let i = 0; i < m.length; i++) if (m[i]) p[i] = m[i] << 24 | 0xffffff;
  x.putImageData(d, 0, 0);
  const s = selCanvas().getContext('2d'); s.save(); s.globalCompositeOperation = sub ? 'destination-out' : 'source-over'; s.drawImage(c, 0, 0); s.restore(); selApply();
}
function selFromLayer(l = act()) { const d = readTex(l.tex), m = new Uint8Array(doc.w * doc.h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3]; selCanvas().getContext('2d').clearRect(0, 0, doc.w, doc.h); selFromMask(m); }

/* ---------- Relleno por zonas ---------- */
function flood(d, w, h, sx, sy, tol) {
  const m = new Uint8Array(w * h), s = (sy * w + sx) * 4, r = d[s], g = d[s + 1], b = d[s + 2], a = d[s + 3], T = tol * 255;
  const ok = i => { if (m[i]) return false; const k = i * 4; return Math.abs(d[k] - r) <= T && Math.abs(d[k + 1] - g) <= T && Math.abs(d[k + 2] - b) <= T && Math.abs(d[k + 3] - a) <= T; };
  const st = [sy * w + sx];
  while (st.length) {
    let i = st.pop(); if (!ok(i)) continue;
    const y = (i / w | 0) * w; let L = i, Rr = i;
    while (L > y && ok(L - 1)) L--;
    while (Rr < y + w - 1 && ok(Rr + 1)) Rr++;
    for (let k = L; k <= Rr; k++) m[k] = 255;
    for (const o of [-w, w]) { if (y + o < 0 || y + o >= w * h) continue; let run = false; for (let k = L; k <= Rr; k++) { const q = ok(k + o); if (q && !run) st.push(k + o); run = q; } }
  }
  const e = m.slice();       // un píxel de sangrado bajo la línea
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!m[i] && ((x && m[i - 1]) || (x < w - 1 && m[i + 1]) || (y && m[i - w]) || (y < h - 1 && m[i + w]))) e[i] = 200; }
  return e;
}
function maskToStroke(m, col) {
  const [r, g, b] = col.map(v => Math.round(v * 255)), d = new Uint8Array(m.length * 4), p = new Uint32Array(d.buffer);
  const full = (255 << 24 | b << 16 | g << 8 | r) >>> 0, part = (200 << 24 | Math.round(b * .784) << 16 | Math.round(g * .784) << 8 | Math.round(r * .784)) >>> 0;
  for (let i = 0; i < m.length; i++) if (m[i]) p[i] = m[i] === 255 ? full : part;
  work('up'); upload(W.up, d);
  pass('copy', W.stroke, null, { uT: W.up });
}

/* ---------- Desenfoque y remuestreo ---------- */
function blur(src, dst, sigma, dirOnly) {
  const a = work('b1'), n = sigma > 18 ? 2 : 1, s = sigma / Math.sqrt(n); let from = src;
  for (let i = 0; i < n; i++) {
    pass('fx', a, null, { uT: from, uRes: [doc.w, doc.h], uK: 4, a: [s, 0, 0, 0] });
    const b = work('b2'); pass('fx', b, null, { uT: a, uRes: [doc.w, doc.h], uK: 4, a: [0, s, 0, 0] }); from = b;
  }
  copyRect(W.b2, dst, R.full());
}
function remapAll(w, h, M) {    // M: lienzo nuevo (0..1) → viejo (0..1)
  struct(() => {
    for (const l of doc.layers) for (const k of ['tex', 'mask']) if (l[k]) {
      const n = tex(w, h); owned.add(n); pass('copy', n, null, { uT: l[k], uM: M, uOut: k === 'mask' ? [1, 1, 1, 1] : [0, 0, 0, 0] }); l[k] = n; n.rev = 1;
    }
    const size = w !== doc.w || h !== doc.h; doc.w = w; doc.h = h; if (size) { reallocWork(); } selReset();
  });
  fitView();
}

/* ---------- Miniaturas ---------- */
let thumbT = null;
function thumbGpu(src, mw, mh) {
  const s = Math.min(mw / src.w, mh / src.h), w = Math.max(1, Math.round(src.w * s)), h = Math.max(1, Math.round(src.h * s));
  if (!thumbT || thumbT.w < w || thumbT.h < h) { freeTex(thumbT); thumbT = tex(Math.max(w, 900), Math.max(h, 900)); }
  const P = prog('copy', QUAD_VS, HEAD + FS.copy);
  gl.bindFramebuffer(gl.FRAMEBUFFER, thumbT.fb); gl.viewport(0, 0, w, h); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  gl.useProgram(P.p); setU(P, { uT: src }); gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return [w, h];
}
const thumb = (src, cv, mw = 112, mh = 84) => { const [w, h] = thumbGpu(src, mw, mh); return thumbPut(cv, readTex(thumbT, { x: 0, y: 0, w, h }), w, h); };
const thumbAsync = async (src, cv, mw, mh) => { const [w, h] = thumbGpu(src, mw, mh); return thumbPut(cv, await readTexAsync(thumbT, w, h), w, h); };
function thumbPut(cv, d, w, h) {
  cv.width = w; cv.height = h; const x = cv.getContext('2d'), im = new ImageData(unpremul(d), w, h);
  x.putImageData(im, 0, 0); return cv;
}
function unpremul(d) {
  const o = new Uint8ClampedArray(d.buffer, d.byteOffset, d.length);
  for (let i = 0; i < o.length; i += 4) { const a = o[i + 3]; if (a && a < 255) { const k = 255 / a; o[i] *= k; o[i + 1] *= k; o[i + 2] *= k; } }
  return o;
}
function bounds(x) {
  const d = readTex(x), p = new Uint32Array(d.buffer); let x0 = x.w, y0 = x.h, x1 = -1, y1 = -1;
  for (let y = 0, i = 0; y < x.h; y++) for (let q = 0; q < x.w; q++, i++) if (p[i] >>> 24) { if (q < x0) x0 = q; if (q > x1) x1 = q; if (y < y0) y0 = y; y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
