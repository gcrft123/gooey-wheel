// WebGL2 renderer for the film: goo layers (a port of the app's distance-field shader),
// tinted sprites, rings, procedural backgrounds, and motion blur by accumulating subframes.

const VS_FULL = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); gl_Position = vec4(p*2.0-1.0,0.0,1.0); }`;

const NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.0-15.0)+10.0);
  float a=hash12(i), b=hash12(i+vec2(1,0)), c=hash12(i+vec2(0,1)), d=hash12(i+vec2(1,1));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ s+=a*vnoise(p); p=m*p+vec2(3.1,1.7); a*=0.5; } return s; }
`;

const FS_BG_DARK = `#version 300 es
precision highp float;
uniform vec2 u_res; uniform float u_time; uniform vec4 u_p; // glow, parallax x, parallax y, lift
out vec4 o;
${NOISE}
void main(){
  vec2 uv = gl_FragCoord.xy/u_res; uv.y = 1.0-uv.y;
  float asp = u_res.x/u_res.y;
  vec2 p = vec2((uv.x-0.5)*asp, uv.y-0.5) + u_p.yz;
  vec3 top = vec3(0.098,0.102,0.135), bot = vec3(0.040,0.042,0.055);
  vec3 col = mix(top, bot, smoothstep(-0.1,1.05,uv.y));
  // slow, very soft patches of light so the dark never reads as a flat fill
  float n = fbm(p*0.9 + vec2(u_time*0.045, -u_time*0.03));
  float n2 = fbm(p*0.55 + vec2(-u_time*0.03, u_time*0.02) + 7.3);
  col += vec3(0.050,0.052,0.070)*smoothstep(0.35,0.85,n)*(1.0-0.5*uv.y);
  col += vec3(0.022,0.022,0.030)*smoothstep(0.4,0.9,n2);
  // a lifted pool of light behind the subject
  float r = length(p*vec2(0.85,1.0));
  col += vec3(0.060,0.062,0.082)*u_p.w*exp(-r*r*3.2);
  // the brand's warm glow hanging from the top edge
  float g = exp(-pow(max(uv.y,0.0)/0.30,1.35)) * (0.55+0.45*fbm(vec2(p.x*1.6+u_time*0.06, u_time*0.05)));
  g *= smoothstep(1.25,0.15,abs(p.x)/asp*2.0);
  col += vec3(1.0,0.70,0.16)*g*u_p.x*0.40;
  o = vec4(col,1.0);
}`;

const FS_BG_YELLOW = `#version 300 es
precision highp float;
uniform vec2 u_res; uniform float u_time; uniform vec4 u_p;
out vec4 o;
${NOISE}
void main(){
  vec2 uv = gl_FragCoord.xy/u_res; uv.y = 1.0-uv.y;
  float asp = u_res.x/u_res.y;
  vec2 p = vec2((uv.x-0.5)*asp, uv.y-0.5)*1.05 + u_p.yz;
  float t = u_time*0.11;
  vec2 q = vec2(fbm(p*0.9+vec2(0.0,t)), fbm(p*0.9+vec2(5.2,1.3)-t*0.8));
  vec2 r = vec2(fbm(p*0.8+2.6*q+vec2(1.7,9.2)+t*0.6), fbm(p*0.8+2.6*q+vec2(8.3,2.8)-t*0.5));
  float f = fbm(p*0.7+2.9*r);
  vec3 pale = vec3(1.0,0.955,0.70), yel = vec3(1.0,0.845,0.30), deep = vec3(0.965,0.725,0.16), amber = vec3(0.80,0.535,0.085);
  vec3 col = mix(yel, pale, smoothstep(0.42,0.80,f));
  col = mix(col, deep, 0.85*smoothstep(0.50,0.16,f));
  float vein = smoothstep(0.50,0.92,length(r))*smoothstep(0.62,0.28,f);
  col = mix(col, amber, 0.40*vein);
  col = mix(col, pale, 0.30*smoothstep(0.55,1.0,q.x)*smoothstep(0.45,0.8,f));
  o = vec4(col,1.0);
}`;

const FS_BG_MIX = `#version 300 es
precision highp float;
uniform sampler2D u_a; uniform sampler2D u_b;
uniform vec2 u_res; uniform vec4 u_cam; uniform vec4 u_iris; // cx, cy, r, mode
uniform float u_mix;
out vec4 o;
vec2 rot(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
void main(){
  vec2 uv = gl_FragCoord.xy/u_res;
  vec3 a = texture(u_a, uv).rgb, b = texture(u_b, uv).rgb;
  float m = u_mix;
  if (u_iris.w > 0.5) {
    vec2 px = gl_FragCoord.xy; px.y = u_res.y - px.y;
    vec2 w = rot((px-0.5*u_res)/u_cam.z, -u_cam.w) + u_cam.xy;
    float d = (length(w-u_iris.xy) - u_iris.z)*u_cam.z;
    float inside = clamp(0.5 - d, 0.0, 1.0);
    m = u_iris.w < 1.5 ? max(m, inside) : min(m, 1.0-inside);
  }
  o = vec4(mix(a,b,m),1.0);
}`;

const FS_GOO = `#version 300 es
precision highp float;
uniform sampler2D u_blobs;
uniform int u_count;
uniform vec2 u_res;
uniform vec4 u_cam;     // cx, cy, zoom, rot
uniform vec4 u_params;  // k, kc, strokeAlpha, unit
uniform vec4 u_light;   // highlight, shade, shadowAlpha, shadowRadius
uniform vec4 u_shadow;  // offx, offy, contactAlpha, layerAlpha
uniform vec4 u_stroke;  // rgb, vertical light falloff
uniform vec3 u_shadowColor;
out vec4 o;
vec2 rot(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
vec3 sdRoundBox(vec2 p, vec2 h, float r){
  vec2 s = vec2(p.x<0.0?-1.0:1.0, p.y<0.0?-1.0:1.0);
  vec2 q = abs(p)-h+r;
  vec2 m = max(q,0.0);
  float lm = length(m);
  vec2 g = lm>0.0 ? m/lm : (q.x>q.y?vec2(1.0,0.0):vec2(0.0,1.0));
  return vec3(lm+min(max(q.x,q.y),0.0)-r, s*g);
}
vec3 sdBlob(vec2 p, vec4 geom, float corner, float ang, vec4 clip){
  vec2 l = rot(p-geom.xy, -ang);
  vec3 d = sdRoundBox(l, geom.zw, min(corner, min(geom.z, geom.w)));
  d.yz = rot(d.yz, ang);
  if (clip.w > 0.5) { float pd = dot(p, clip.xy) - clip.z; if (pd > d.x) d = vec3(pd, clip.xy); }
  return d;
}
void main(){
  vec2 px = gl_FragCoord.xy; px.y = u_res.y - px.y;
  vec2 p = rot((px-0.5*u_res)/u_cam.z, -u_cam.w) + u_cam.xy;
  float unit = u_params.w;
  float k = u_params.x/unit, kc = u_params.y/unit;
  vec2 so = rot(u_shadow.xy*unit, -u_cam.w);
  float acc=0.0, accS=0.0, cw=0.0, opS=0.0, sOp=0.0, sW=0.0;
  vec2 grad = vec2(0.0); vec3 cs = vec3(0.0);
  for (int i=0;i<u_count;i++){
    vec4 geom = texelFetch(u_blobs, ivec2(0,i), 0);
    vec4 col  = texelFetch(u_blobs, ivec2(1,i), 0);
    vec4 ext  = texelFetch(u_blobs, ivec2(2,i), 0);
    vec4 clip = texelFetch(u_blobs, ivec2(3,i), 0);
    vec3 dg = sdBlob(p, geom, col.w, ext.z, clip);
    float firm = 1.0 + 2.6*ext.y;
    float e = ext.w*exp(clamp(-k*(dg.x>0.0?dg.x*firm:dg.x), -80.0, 80.0));
    acc += e; grad += e*dg.yz;
    float w = ext.w*exp(clamp(-kc*dg.x, -80.0, 80.0));
    cs += w*col.rgb; cw += w; opS += w*ext.x;
    float ds = sdBlob(p-so, geom, col.w, ext.z, clip).x;
    accS += ext.w*exp(clamp(-k*ds, -80.0, 80.0));
    float ws = ext.w*exp(clamp(-kc*ds, -80.0, 80.0));
    sOp += ws*ext.x; sW += ws;
  }
  float d = -log(max(acc,1e-30))/k;
  float dS = -log(max(accS,1e-30))/k;
  vec3 base = cs/max(cw,1e-30);
  float opacity = opS/max(cw,1e-30);
  float shadowOpacity = sOp/max(sW,1e-30);
  vec2 n = grad/max(length(grad),1e-6);
  n = rot(n, u_cam.w);
  float aa = 1.0/u_cam.z;
  float cover = clamp(0.5 - d/aa, 0.0, 1.0)*opacity;
  float depth = max(-d,0.0)/unit;
  float edge = clamp(1.0-depth/9.0,0.0,1.0); edge*=edge;
  float up = clamp(-n.y*0.92 - n.x*0.18 + 0.12, 0.0, 1.0);
  float down = clamp(n.y,0.0,1.0);
  vec3 color = base + u_light.x*edge*up;
  color *= 1.0 - u_light.y*edge*down;
  color *= 1.0 - u_stroke.w*smoothstep(0.15,1.0,px.y/u_res.y);
  float hair = clamp(1.0-abs(depth-0.7)/0.7,0.0,1.0);
  color = mix(color, u_stroke.rgb, u_params.z*hair*(0.55+0.45*up));
  float soft = clamp(1.0 - dS/(u_light.w*unit), 0.0, 1.0);
  float shadowA = u_light.z*soft*soft*soft*shadowOpacity;
  float contact = u_shadow.z*clamp(1.0-d/(3.0*unit),0.0,1.0)*opacity;
  shadowA = 1.0-(1.0-shadowA)*(1.0-contact);
  float alpha = cover + shadowA*(1.0-cover);
  o = vec4(clamp(color,0.0,1.0)*cover + u_shadowColor*shadowA*(1.0-cover), alpha)*u_shadow.w;
}`;

const VS_SPRITE = `#version 300 es
uniform vec2 u_res; uniform vec4 u_cam; uniform vec4 u_rect; uniform vec4 u_xf; uniform vec4 u_uv;
out vec2 v_uv; out vec2 v_l;
vec2 rot(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
void main(){
  vec2 c = vec2(float(gl_VertexID&1), float((gl_VertexID>>1)&1));
  vec2 l = (c-0.5)*u_rect.zw;
  v_l = l;
  l.x += u_xf.y*l.y;
  l = rot(l, u_xf.x);
  vec2 w = u_rect.xy + l;
  vec2 px = u_xf.z < 0.5 ? rot(w-u_cam.xy, u_cam.w)*u_cam.z + 0.5*u_res : w*(u_res.y/1080.0) + 0.5*u_res;
  gl_Position = vec4(px.x/u_res.x*2.0-1.0, 1.0-px.y/u_res.y*2.0, 0.0, 1.0);
  v_uv = mix(u_uv.xy, u_uv.zw, c);
}`;

const FS_SPRITE = `#version 300 es
precision highp float;
uniform sampler2D u_tex; uniform vec4 u_color; uniform float u_mode;
in vec2 v_uv; in vec2 v_l; out vec4 o;
void main(){
  vec4 t = texture(u_tex, v_uv);
  if (u_mode > 0.5) { o = t*u_color.a; }
  else { float a = t.a*u_color.a; o = vec4(u_color.rgb*a, a); }
}`;

const FS_RING = `#version 300 es
precision highp float;
uniform vec4 u_color; uniform vec4 u_ring; // radius, width, px per unit, softness
in vec2 v_uv; in vec2 v_l; out vec4 o;
void main(){
  float d = abs(length(v_l)-u_ring.x) - 0.5*u_ring.y;
  float a = clamp(0.5 - d*u_ring.z/max(u_ring.w,1.0), 0.0, 1.0)*u_color.a;
  o = vec4(u_color.rgb*a, a);
}`;

const FS_ACC = `#version 300 es
precision highp float;
uniform sampler2D u_tex; uniform float u_w; out vec4 o;
void main(){ vec3 c = texelFetch(u_tex, ivec2(gl_FragCoord.xy), 0).rgb; o = vec4(pow(max(c,0.0), vec3(2.2))*u_w, u_w); }`;

const FS_POST = `#version 300 es
precision highp float;
uniform sampler2D u_tex; uniform vec2 u_res; uniform vec4 u_p; // frame, grain, vignette, flip
out vec4 o;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
void main(){
  vec2 fc = gl_FragCoord.xy;
  if (u_p.w > 0.5) fc.y = u_res.y - fc.y;
  vec3 c = pow(max(texelFetch(u_tex, ivec2(fc), 0).rgb, 0.0), vec3(1.0/2.2));
  vec2 uv = fc/u_res - 0.5;
  float v = dot(uv*vec2(1.0,0.9), uv*vec2(1.0,0.9));
  c *= 1.0 - u_p.z*smoothstep(0.08,0.62,v);
  // film grain at a fixed size in 1080p pixels, triangular so it also dithers the dark gradients
  vec2 gp = floor(fc*(1080.0/u_res.y)*1.0);
  float g = hash12(gp + vec2(u_p.x*17.13, u_p.x*7.71)) + hash12(gp*1.37 + vec2(u_p.x*3.91+41.0, u_p.x*11.3)) - 1.0;
  float lum = dot(c, vec3(0.2126,0.7152,0.0722));
  c += g*u_p.y*(0.55+0.9*lum*(1.0-lum)*2.0);
  o = vec4(clamp(c,0.0,1.0),1.0);
}`;

const GOO_STYLES = {
  // white goo on the dark field: the look of the app icon
  light: { reach: 13, strokeAlpha: 0.05, stroke: [0,0,0], highlight: 0.0, shade: 0.06, shadowAlpha: 0.38, shadowRadius: 30, shadowOffset: [0,9], contact: 0.16, fall: 0.13, unit: 1 },
  // dark goo on the yellow field
  dark: { reach: 13, strokeAlpha: 0.14, stroke: [1,1,1], highlight: 0.15, shade: 0.0, shadowColor: [0.42,0.22,0.0], shadowAlpha: 0.34, shadowRadius: 30, shadowOffset: [0,9], contact: 0.22, fall: 0.0, unit: 1 },
  flat: { reach: 13, strokeAlpha: 0, stroke: [0,0,0], highlight: 0, shade: 0, shadowAlpha: 0, shadowRadius: 30, shadowOffset: [0,0], contact: 0, fall: 0, unit: 1 },
};

class Engine {
  constructor(canvas, W, H) {
    this.canvas = canvas; canvas.width = W; canvas.height = H; this.W = W; this.H = H;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
    gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.prog = {
      dark: this.program(VS_FULL, FS_BG_DARK), yellow: this.program(VS_FULL, FS_BG_YELLOW), bgmix: this.program(VS_FULL, FS_BG_MIX),
      goo: this.program(VS_FULL, FS_GOO), sprite: this.program(VS_SPRITE, FS_SPRITE), ring: this.program(VS_SPRITE, FS_RING),
      acc: this.program(VS_FULL, FS_ACC), post: this.program(VS_FULL, FS_POST),
    };
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.sub = this.target(W, H, gl.RGBA16F, gl.NEAREST);
    this.acc = this.target(W, H, gl.RGBA16F, gl.NEAREST);
    const bw = Math.ceil(W/2), bh = Math.ceil(H/2);
    this.bgA = this.target(bw, bh, gl.RGBA16F, gl.LINEAR);
    this.bgB = this.target(bw, bh, gl.RGBA16F, gl.LINEAR);
    this.blobTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.blobTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.maxBlobs = 256; this.blobData = new Float32Array(this.maxBlobs*16);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, this.maxBlobs, 0, gl.RGBA, gl.FLOAT, this.blobData);
    this.tex = {};
    this.info = { renderer: (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; })() };
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => (i+1)+': '+l).join('\n'));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  target(w, h, fmt, filter) {
    const gl = this.gl, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete');
    return { tex, fbo, w, h };
  }
  addTexture(name, source, premultiply = false) {
    const gl = this.gl, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); // left on, it also scales the float blob data by its fourth component
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    this.tex[name] = { tex, w: source.width, h: source.height };
  }
  async loadImage(name, url, premultiply = false) {
    const img = new Image(); img.src = url; await img.decode();
    this.addTexture(name, img, premultiply);
  }
  use(prog, fbo) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo ? fbo.fbo : null);
    gl.viewport(0, 0, fbo ? fbo.w : this.W, fbo ? fbo.h : this.H);
    gl.useProgram(prog.p);
    return prog.u;
  }
  // Draws one moment of the scene into the subframe target.
  drawScene(f) {
    const gl = this.gl, W = this.W, H = this.H, s = H/1080;
    const cam = [f.cam.x, f.cam.y, f.cam.zoom*s, f.cam.rot || 0];
    gl.disable(gl.BLEND);
    let u = this.use(this.prog.bgmix, this.sub);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.bgA.tex); gl.uniform1i(u.u_a, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bgB.tex); gl.uniform1i(u.u_b, 1);
    gl.uniform2f(u.u_res, W, H); gl.uniform4fv(u.u_cam, cam);
    const ir = f.bg.iris; gl.uniform4f(u.u_iris, ir ? ir.x : 0, ir ? ir.y : 0, ir ? ir.r : 0, ir ? ir.mode : 0);
    gl.uniform1f(u.u_mix, f.bg.mix || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const it of f.items) {
      if (it.type === 'goo') {
        const blobs = it.blobs.filter(b => b.alpha !== 0 && b.hw > 0.01 && b.hh > 0.01 && b.weight !== 0);
        if (!blobs.length || it.alpha === 0) continue;
        const n = Math.min(blobs.length, this.maxBlobs), d = this.blobData;
        for (let i = 0; i < n; i++) {
          const b = blobs[i], o = i*16, c = b.color || [1,1,1];
          d[o] = b.x; d[o+1] = b.y; d[o+2] = b.hw; d[o+3] = b.hh;
          d[o+4] = c[0]; d[o+5] = c[1]; d[o+6] = c[2]; d[o+7] = b.r === undefined ? Math.min(b.hw, b.hh) : b.r;
          d[o+8] = b.alpha === undefined ? 1 : b.alpha; d[o+9] = b.firm || 0; d[o+10] = b.rot || 0; d[o+11] = b.weight === undefined ? 1 : b.weight;
          if (b.clip) { d[o+12] = b.clip[0]; d[o+13] = b.clip[1]; d[o+14] = b.clip[2]; d[o+15] = 1; } else { d[o+12] = d[o+13] = d[o+14] = d[o+15] = 0; }
        }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.blobTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, n, gl.RGBA, gl.FLOAT, d, 0);
        const st = it.style, k = 2*Math.log(2)/st.reach;
        u = this.use(this.prog.goo, this.sub);
        gl.uniform1i(u.u_blobs, 0); gl.uniform1i(u.u_count, n);
        gl.uniform2f(u.u_res, W, H);
        gl.uniform4fv(u.u_cam, it.screen ? [0, 0, s, 0] : cam);
        gl.uniform4f(u.u_params, k, k*1.9, st.strokeAlpha, st.unit || 1);
        gl.uniform4f(u.u_light, st.highlight, st.shade, st.shadowAlpha, st.shadowRadius);
        gl.uniform4f(u.u_shadow, st.shadowOffset[0], st.shadowOffset[1], st.contact, it.alpha === undefined ? 1 : it.alpha);
        gl.uniform4f(u.u_stroke, st.stroke[0], st.stroke[1], st.stroke[2], st.fall || 0);
        const sc = st.shadowColor || [0,0,0]; gl.uniform3f(u.u_shadowColor, sc[0], sc[1], sc[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else if (it.type === 'sprite') {
        const t = this.tex[it.tex]; if (!t || it.alpha <= 0) continue;
        u = this.use(this.prog.sprite, this.sub);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform1i(u.u_tex, 0);
        gl.uniform2f(u.u_res, W, H); gl.uniform4fv(u.u_cam, cam);
        gl.uniform4f(u.u_rect, it.x, it.y, it.w, it.h);
        gl.uniform4f(u.u_xf, it.rot || 0, it.skew || 0, it.screen ? 1 : 0, 0);
        const uv = it.uv || [0,0,1,1]; gl.uniform4f(u.u_uv, uv[0], uv[1], uv[2], uv[3]);
        const c = it.color || [1,1,1]; gl.uniform4f(u.u_color, c[0], c[1], c[2], it.alpha === undefined ? 1 : it.alpha);
        gl.uniform1f(u.u_mode, it.rgba ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (it.type === 'ring') {
        if (it.alpha <= 0 || it.r <= 0) continue;
        u = this.use(this.prog.ring, this.sub);
        gl.uniform2f(u.u_res, W, H); gl.uniform4fv(u.u_cam, cam);
        const sz = 2*(it.r + it.width) + 4/cam[2];
        gl.uniform4f(u.u_rect, it.x, it.y, sz, sz);
        gl.uniform4f(u.u_xf, 0, 0, it.screen ? 1 : 0, 0); gl.uniform4f(u.u_uv, 0, 0, 1, 1);
        const c = it.color || [1,1,1]; gl.uniform4f(u.u_color, c[0], c[1], c[2], it.alpha === undefined ? 1 : it.alpha);
        gl.uniform4f(u.u_ring, it.r, it.width, it.screen ? s : cam[2], it.soft || 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
  }
  // Renders the frame centered on time t: N subframes across the shutter, averaged in linear light.
  render(sceneFn, t, opts = {}) {
    const gl = this.gl, fps = opts.fps || 60, shutter = opts.shutter === undefined ? 0.5 : opts.shutter;
    const mid = sceneFn(t);
    // fast stretches ask for more subframes, so a blur stays a smear and not a row of ghosts
    const N = Math.max(1, Math.round((opts.samples || 8)*(opts.samples > 1 ? (mid.blur || 1) : 1)));
    gl.disable(gl.BLEND);
    for (const [prog, target] of [[this.prog.dark, this.bgA], [this.prog.yellow, this.bgB]]) {
      const u = this.use(prog, target);
      gl.uniform2f(u.u_res, target.w, target.h); gl.uniform1f(u.u_time, t);
      gl.uniform4f(u.u_p, mid.bg.glow || 0, mid.bg.px || 0, mid.bg.py || 0, mid.bg.lift || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.acc.fbo); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < N; i++) {
      const ti = N === 1 ? t : t + ((i+0.5)/N - 0.5)*shutter/fps;
      this.drawScene(N === 1 ? mid : sceneFn(ti));
      const u = this.use(this.prog.acc, this.acc);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sub.tex); gl.uniform1i(u.u_tex, 0);
      gl.uniform1f(u.u_w, 1/N);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    const u = this.use(this.prog.post, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.acc.tex); gl.uniform1i(u.u_tex, 0);
    gl.uniform2f(u.u_res, this.W, this.H);
    gl.uniform4f(u.u_p, Math.round(t*fps), opts.grain === undefined ? 0.018 : opts.grain, opts.vignette === undefined ? 0.34 : opts.vignette, opts.flip ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  pixels() {
    const gl = this.gl, buf = new Uint8Array(this.W*this.H*4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, this.W, this.H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return buf;
  }
}
window.Engine = Engine; window.GOO_STYLES = GOO_STYLES;
