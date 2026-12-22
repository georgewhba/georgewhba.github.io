// A renderer for one building. One mesh, one shader, no library.
import { STOPS, FLOOR, SCREENS } from './scene.js';

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec4 col; layout(location=3) in vec2 uv; layout(location=4) in float room;
uniform mat4 view; uniform mat4 model; uniform vec2 shift; uniform sampler2D baked; uniform float lamps[8];
out vec3 vCol; out vec3 vLight; out vec2 vUv; out vec3 vNor; out vec3 vPos; flat out float vGlow; flat out float vLamp;
void main(){
  vec4 w = model * vec4(pos, 1.); gl_Position = view * w; gl_Position.xy += shift * gl_Position.w;
  int i = gl_VertexID; vec3 b = texelFetch(baked, ivec2(i % 512, i / 512), 0).rgb;
  vLight = b * b * vec3(3., 1.3, .5);
  vCol = pow(col.rgb, vec3(2.2)); vGlow = floor(col.a * 255. + .5); vUv = uv; vNor = mat3(model) * nor; vPos = w.xyz; vLamp = lamps[int(room + .5)];
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vCol; in vec3 vLight; in vec2 vUv; in vec3 vNor; in vec3 vPos; flat in float vGlow; flat in float vLamp;
uniform sampler2D screens; uniform float day; uniform vec3 ground; uniform vec3 eye; out vec4 o;
vec3 tone(vec3 x){ return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){
  float d = vLight.x; vec3 warm = mix(vec3(1., .78, .5), vec3(1., .87, .68), day);
  vec3 sky = mix(vec3(.62, .80, 1.), vec3(1.06, 1., .92), smoothstep(.15, 1.7, d)) * d * mix(vec3(.66, .88, .98), vec3(1.), smoothstep(.2, .75, day));
  vec3 c;
  if (vGlow > 63.5 && vGlow < 64.5) { // the ground is the page background with the shadow and the lamplight on it
    float far = smoothstep(9., 17., length(vPos.xz * vec2(.86, 1.)));
    float s = mix(min(d / 2.08, 1.), 1., far); c = ground * mix(mix(vec3(1.), vec3(s) * vec3(.94, .99, 1.), .62), vec3(1.), far) + ground * warm * (vLight.y * 5. + vLight.z * 3.) * vLamp * (1. - far);
    o = vec4(pow(c, vec3(1. / 2.2)), 1.); return;
  }
  if (vUv.x > 0. && vGlow > 200.) { vec3 t = pow(texture(screens, vUv).rgb, vec3(2.2)); o = vec4(pow(t * mix(.62, 1., max(vLamp, day * .75)), vec3(1. / 2.2)), 1.); return; }
  if (vUv.x > 0.) { vec3 t = pow(texture(screens, vUv).rgb, vec3(2.2)); c = t * min(.3 + d * day * .3 + vLamp * (.3 + vLight.y * .4), 1.); o = vec4(pow(min(c, 1.), vec3(1. / 2.2)), 1.); return; }
  vec3 lamp = warm * (vLight.y * 3.6 + vLight.z * 6.) * vLamp;
  c = vCol * (sky * day * .62 + lamp);
  float rim = pow(1. - max(dot(normalize(vNor), normalize(eye - vPos)), 0.), 4.); c += rim * .05 * (sky * day + lamp);
  if (vGlow > 200.) c = vCol * 1.1; else if (vGlow > 100.) c += vCol * vec3(1., .92, .78) * vLamp * 1.3;
  c = tone(c * .92); c = mix(vec3(dot(c, vec3(.25, .65, .1))), c, .92);
  o = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;

// Halos around lamps, drawn after everything else. They only show once the daylight goes.
const GVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 at; layout(location=1) in vec4 info; layout(location=2) in vec3 tint;
uniform mat4 view; uniform vec2 shift; uniform vec3 right, up; uniform float lamps[8]; uniform float night;
out vec2 q; out vec3 c;
void main(){ q = info.xy; float l = lamps[int(info.w + .5)]; c = tint * l * night; vec4 p = view * vec4(at + (right * q.x + up * q.y) * info.z, 1.); p.xy += shift * p.w; p.z -= .004 * p.w; gl_Position = p; }`;
const GFS = `#version 300 es
precision highp float; in vec2 q; in vec3 c; out vec4 o;
void main(){ float d = 1. - min(length(q), 1.); o = vec4(c * (d * d * d * .5 + pow(d, 9.) * .55), 0.); }`;

// ---- small matrix helpers (column-major)
const persp = (f, a, n, r) => { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]; };
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a); return a.map(k => k / l); };
// Move, turn and scale around a part's pivot
function pose(p, { t = [0, 0, 0], rx = 0, ry = 0, rz = 0, s = 1, sy = s }) {
  const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  const R = [c * e, a * f + b * d * e, b * f - a * d * e, -c * f, a * e - b * d * f, b * e + a * d * f, d, -b * c, a * c].map((k, i) => k * (i > 2 && i < 6 ? sy : s));
  const o = [0, 1, 2].map(i => p[i] + t[i] - R[i] * p[0] - R[3 + i] * p[1] - R[6 + i] * p[2]);
  return [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, ...o, 1];
}
const ease = x => x * x * (3 - 2 * x), sat = x => Math.min(1, Math.max(0, x));

// What each moving part does. t is in seconds.
const MOVES = {
  parcel: (i, t) => { const k = (t * .16 + i / 3) % 1, u = ease(sat(k / .8)); return { t: [(-.6 - i * .3) * u, .42 * Math.sin(Math.PI * u) + .06 * u, -.05 * u], s: k > .8 ? 1 - ease((k - .8) / .2) : ease(sat(k / .08)) }; },
  receipt: (i, t) => { const k = (t * .22) % 1; return { sy: k < .7 ? .12 + .88 * ease(k / .7) : 1, s: 1, t: k > .85 ? [0, (k - .85) * 5, (k - .85) * 1.5] : [0, 0, 0], rx: k > .85 ? (k - .85) * 4 : 0 }; },
  bubble: (i, t) => { const k = (t * .2) % 1 * 5 - i * .7; return { s: k < 0 ? .001 : k > 4.4 - i * .7 ? Math.max(.001, 1 - ease(sat((k - 4.4 + i * .7) / .5))) : ease(sat(k * 3)) * (1 + .12 * Math.sin(Math.min(k * 3, 1) * Math.PI)) }; },
  scan: (i, t) => ({ t: [1.62 * (1 - Math.cos(t * .8)), 0, 0] }),
  stamp: (i, t) => { const k = (t * .35) % 1, d = k < .2 ? ease(k / .2) : k < .3 ? 1 : k < .5 ? 1 - ease((k - .3) / .2) : 0; return { t: [0, .22 * (1 - d), -.02 * d], rz: .25 * (1 - d) }; },
  globe: (i, t) => ({ ry: t * .5 }),
  plane: (i, t) => ({ t: [-.1 + 1.35 * Math.cos(t * .5), .1 + .08 * Math.sin(t * 1.3), .35 * Math.sin(t * .5) + .3], ry: -t * .5 - Math.PI / 2, rx: .18 }),
  dish: (i, t) => ({ ry: .35 * Math.sin(t * .35) }),
  cloth: (i, t) => ({ rx: .1 + .13 * Math.sin(t * 1.5 + i * .8) }),
  fly: (i, t) => { const k = (t * .11 + i / 4) % 1, a = k * 3.6 + i * 1.57; return { t: [k * 3.4 + Math.cos(a) * .5 * k, k * 2.3 + .3 * Math.sin(a) * k, -k * 1.2 + (i - 1.5) * k * .9], ry: .35 + .4 * Math.sin(a), rz: .3, s: 1.25 * ease(sat(k / .12)) * (1 - ease(sat((k - .8) / .2))) + .001 }; },
};
export async function createView(canvas, { base = './3d/', still = false, onframe } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL2 is not available');
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = base + src; });
  const mesh = new Promise((ok, no) => {
    const direct = () => import('./scene.js').then(s => ok(s.build()), no);
    try { const w = new Worker(new URL('./build.js', import.meta.url), { type: 'module' }); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = direct; } catch { direct(); }
  });
  const [m, light, screens] = await Promise.all([mesh, image('light.webp'), image('screens.webp')]);

  const link = (a, b) => { const prog = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(prog, h); } gl.linkProgram(prog); return prog; };
  const names = (p, l) => Object.fromEntries(l.map(n => [n, gl.getUniformLocation(p, n)]));
  const halo = link(GVS, GFS), hu = names(halo, ['view', 'shift', 'right', 'up', 'lamps', 'night']), haloVao = gl.createVertexArray();
  gl.bindVertexArray(haloVao); const hd = new Float32Array(m.glows.flatMap(g => [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(q => [...g.p, ...q, g.r, g.id, ...g.c])));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, hd, gl.STATIC_DRAW); [[3, 0], [4, 12], [3, 28]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); });
  const prog = link(VS, FS), u = names(prog, ['view', 'model', 'shift', 'baked', 'screens', 'day', 'ground', 'eye', 'lamps']), vao = gl.createVertexArray();
  gl.useProgram(prog); gl.bindVertexArray(vao);
  [[m.pos, 3, gl.FLOAT, false], [m.nor, 3, gl.FLOAT, false], [m.col, 4, gl.UNSIGNED_BYTE, true], [m.uv, 2, gl.FLOAT, false], [m.room, 1, gl.UNSIGNED_BYTE, false]].forEach(([a, n, t, z], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, z, 0, 0); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
  const tex = (unit, img, data) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, data ? gl.NONE : gl.BROWSER_DEFAULT_WEBGL);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, data ? gl.NEAREST : gl.LINEAR);
    if (data) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    else { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  };
  tex(0, light, true); tex(1, screens, false); gl.uniform1i(u.baked, 0); gl.uniform1i(u.screens, 1);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], FOV = .36, tan = Math.tan(FOV / 2);

  // ---- state: `want` is where things should be, `now` eases towards it
  const now = { at: [0, 5.4, 0], w: 16, h: 14, yaw: .5, pitch: .16, day: .1, ground: [20, 48, 47], lamps: new Float32Array(8), box: [0, 0, 1, 1] };
  const want = { ...now, at: [...now.at], ground: [...now.ground], lamps: new Float32Array(8), box: [0, 0, 1, 1] };
  let W = 1, H = 1, VP = I, axes = [[1, 0, 0], [0, 1, 0]], eye = [0, 0, 0], sh = [0, 0], first = true, time = 0, last = 0, raf = 0;

  function camera() {
    const [bx, by, bw, bh] = now.box, asp = W / H;
    const dist = Math.max(now.h / (2 * tan * bh), now.w / (2 * tan * asp * bw));
    const f = [Math.sin(now.yaw) * Math.cos(now.pitch), Math.sin(now.pitch), Math.cos(now.yaw) * Math.cos(now.pitch)];
    eye = now.at.map((k, i) => k + f[i] * dist);
    const x = unit(cross([0, 1, 0], f)), y = cross(f, x);
    VP = mul(persp(FOV, asp, dist * .3, dist * 2 + 40), [x[0], y[0], f[0], 0, x[1], y[1], f[1], 0, x[2], y[2], f[2], 0, -dot(x, eye), -dot(y, eye), -dot(f, eye), 1]);
    sh = [bx, by]; axes = [x, y];
  }
  function size() {
    const r = Math.min(devicePixelRatio || 1, 1.75), w = canvas.clientWidth, h = canvas.clientHeight; W = w || 1; H = h || 1;
    const a = Math.round(W * r), b = Math.round(H * r); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; gl.viewport(0, 0, a, b); }
  }
  function draw(dt) {
    const k = first ? 1 : 1 - Math.exp(-dt * 4.2), l = first ? 1 : 1 - Math.exp(-dt * 6); first = false; let moving = 0;
    const go = (a, b, e) => { const d = b - a; moving = Math.max(moving, Math.abs(d)); return a + d * e; };
    for (const n of ['w', 'h', 'yaw', 'pitch', 'day']) now[n] = go(now[n], want[n], k);
    for (let i = 0; i < 3; i++) now.at[i] = go(now.at[i], want.at[i], k);
    for (let i = 0; i < 4; i++) now.box[i] = go(now.box[i], want.box[i], k);
    for (let i = 0; i < 8; i++) now.lamps[i] = go(now.lamps[i], want.lamps[i], l);
    for (let i = 0; i < 3; i++) now.ground[i] = go(now.ground[i], want.ground[i], k);
    size(); camera(); gl.clearColor(...now.ground.map(c => c / 255), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(prog); gl.bindVertexArray(vao); gl.uniform3fv(u.ground, now.ground.map(c => Math.pow(c / 255, 2.2)));
    gl.uniformMatrix4fv(u.view, false, VP); gl.uniform2fv(u.shift, sh); gl.uniform1f(u.day, now.day); gl.uniform3fv(u.eye, eye); gl.uniform1fv(u.lamps, now.lamps);
    for (const d of m.draws) {
      const q = /^([a-z]+)(\d*)$/.exec(d.name); gl.uniformMatrix4fv(u.model, false, q ? pose(d.pivot, MOVES[q[1]](+q[2] || 0, still ? 2.6 : time)) : I);
      gl.drawElements(gl.TRIANGLES, d.count, gl.UNSIGNED_INT, d.start * 4);
    }
    const night = sat((.95 - now.day) / .6);
    if (night > .01) {
      gl.useProgram(halo); gl.bindVertexArray(haloVao); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(hu.view, false, VP); gl.uniform2fv(hu.shift, sh); gl.uniform3fv(hu.right, axes[0]); gl.uniform3fv(hu.up, axes[1]); gl.uniform1fv(hu.lamps, now.lamps); gl.uniform1f(hu.night, night);
      gl.drawArrays(gl.TRIANGLES, 0, hd.length / 10); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    }
    onframe && onframe(api); return moving;
  }
  function loop(t) { const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; time += dt; const mv = draw(dt); raf = still && mv < .002 ? 0 : requestAnimationFrame(loop); }
  const api = {
    want, now,
    play() { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } }, pause() { cancelAnimationFrame(raf); raf = 0; },
    jump(t = 3) { first = true; time = t; draw(0); }, still: () => draw(0),
    // world point -> canvas pixels
    project(p) { const c = [0, 1, 3].map(r => VP[r] * p[0] + VP[4 + r] * p[1] + VP[8 + r] * p[2] + VP[12 + r]); return [(c[0] / c[2] + sh[0] + 1) / 2 * W, (1 - c[1] / c[2] - sh[1]) / 2 * H]; },
    // canvas pixels -> which stop is under the pointer (or -1)
    pick(px, py) {
      const q = [px / W * 2 - 1 - sh[0], 1 - py / H * 2 - sh[1]], f = unit(now.at.map((k, i) => k - eye[i])), x = unit(cross(f, [0, 1, 0])), y = cross(x, f);
      const d = f.map((k, i) => k + x[i] * q[0] * tan * W / H + y[i] * q[1] * tan), s = (1.9 - eye[2]) / d[2], X = eye[0] + d[0] * s, Y = eye[1] + d[1] * s;
      if (Math.abs(X) > 5.3 || Y < 0 || Y > 12.4) return -1; return Y > 9.1 ? 6 : Math.floor(Y / FLOOR) * 2 + (X > 0 ? 1 : 0);
    },
  };
  size(); return api;
}
export { STOPS };
