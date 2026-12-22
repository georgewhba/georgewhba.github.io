// The building, described in code. No model file is downloaded: the browser
// builds the same mesh the light in light.webp was calculated for, one pixel per vertex.
// Units are metres. x = right, y = up, z = towards the viewer.

const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

export const SCREENS = { w: 1024, h: 1344, cell: [512, 320], sign: [0, 960, 1024, 256], small: i => [i * 256, 1216, 256, 128] };
export const FLOOR = 3, ROOM_W = 5, FRONT = 1.9;

// What the camera frames for each stop: centre, width, height.
export const STOPS = [0, 1, 2, 3, 4, 5].map(i => ({
  at: [i % 2 ? 2.6 : -2.6, Math.floor(i / 2) * FLOOR + 1.5, 0.6], w: 5.7, h: 3.7,
})).concat({ at: [0, 10.7, 0], w: 11.4, h: 4.4 });

export function build() {
  const pos = [], nor = [], col = [], uv = [], room = [], main = [], parts = [], lamps = [], glows = [];
  let M = [1, 0, 0, 0, 1, 0, 0, 0, 1], T = [0, 0, 0], id = 7, out = main;

  // ---- transforms
  const mul = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
  const app = (m, p) => [0, 1, 2].map(i => m[i * 3] * p[0] + m[i * 3 + 1] * p[1] + m[i * 3 + 2] * p[2]);
  function at(x, y, z, fn, ry = 0, rx = 0, rz = 0) {
    const M0 = M, T0 = T, [c, s, d, e, f, g] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx), Math.cos(rz), Math.sin(rz)];
    const o = app(M, [x, y, z]); T = [T[0] + o[0], T[1] + o[1], T[2] + o[2]];
    M = mul(M, mul([c, 0, s, 0, 1, 0, -s, 0, c], mul([1, 0, 0, 0, d, -e, 0, e, d], [f, -g, 0, g, f, 0, 0, 0, 1])));
    fn(); M = M0; T = T0;
  }
  // A part moves on its own. Its pivot is the current origin.
  function part(name, x, y, z, fn) {
    at(x, y, z, () => { const o = out; out = []; const p = { name, pivot: T, idx: out }; fn(); parts.push(p); out = o; });
  }

  // ---- primitives. glow: 0 matte, 128 lit by the room lamp, 255 always on, 64 ground
  let glow = 0;
  function v(p, n, c, u = 0, w = 0) {
    const q = app(M, p), m = app(M, n);
    pos.push(q[0] + T[0], q[1] + T[1], q[2] + T[2]); nor.push(...m); col.push(...c, glow); uv.push(u, w); room.push(id);
    return pos.length / 3 - 1;
  }
  const cuts = (h, r, s) => { const a = r ? [-h, -h + r] : [-h], L = 2 * (h - r), n = Math.max(1, Math.round(L / s)); for (let i = 1; i < n; i++) a.push(-h + r + L * i / n); r ? a.push(h - r, h) : a.push(h); return a; };
  // x, z are the centre and y is the bottom
  function box(x, y, z, w, h, d, c, r = 0.025, s = 0.6, only = '') {
    if (Math.max(w, h, d) < .13 || Math.min(w, h, d) < .02) r = 0; // too small for a bevel to show
    const H = [w / 2, h / 2, d / 2], C = [x, y + h / 2, z]; r = Math.min(r, w / 2.2, h / 2.2, d / 2.2); c = hex(c);
    const g = H.map(e => cuts(e, r, s));
    for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
      if (only && !only.includes('xyz'[a] + (sg > 0 ? '+' : '-'))) continue;
      const b = (a + 1) % 3, e = (a + 2) % 3, U = g[b], V = g[e], ids = [];
      for (const q of V) for (const p of U) {
        const P = []; P[a] = sg * H[a]; P[b] = p; P[e] = q; let n = [0, 0, 0]; n[a] = sg;
        if (r) { const I = P.map((k, i) => Math.max(-H[i] + r, Math.min(H[i] - r, k))), D = P.map((k, i) => k - I[i]), l = Math.hypot(...D); n = D.map(k => k / l); I.forEach((k, i) => P[i] = k + n[i] * r); }
        ids.push(v(P.map((k, i) => k + C[i]), n, c));
      }
      for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < U.length - 1; i++) {
        const k = j * U.length + i, q = [ids[k], ids[k + 1], ids[k + U.length + 1], ids[k + U.length]];
        sg > 0 ? out.push(q[0], q[1], q[2], q[0], q[2], q[3]) : out.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    }
  }
  function lathe(x, y, z, P, c, seg = 20, smooth = false) {
    if (Math.max(...P.map(p => p[0])) < .06) seg = Math.min(seg, 8);
    c = hex(c); const N = P.slice(1).map((p, i) => { const a = p[0] - P[i][0], b = p[1] - P[i][1], l = Math.hypot(a, b) || 1; return [b / l, -a / l]; });
    const norm = (i, s) => { if (!smooth) return N[s]; const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i)], l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1; return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
    for (let s = 0; s < N.length; s++) {
      const rows = [s, s + 1].map(i => { const n = norm(i, s), r = []; for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, C = Math.cos(t), S = -Math.sin(t); r.push(v([x + P[i][0] * C, y + P[i][1], z + P[i][0] * S], [n[0] * C, n[1], n[0] * S], c)); } return r; });
      for (let k = 0; k < seg; k++) out.push(rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[0][k], rows[1][k + 1], rows[1][k]);
    }
  }
  const cyl = (x, y, z, r0, h, c, r1 = r0, seg = 18) => lathe(x, y, z, [[0, 0], [r0, 0], [r1, h], [0, h]], c, seg);
  const ball = (x, y, z, r, c, sy = 1, n = 9) => lathe(x, y, z, Array.from({ length: n + 1 }, (_, i) => { const t = -Math.PI / 2 + Math.PI * i / n; return [r * Math.cos(t) + 1e-5, r * sy * Math.sin(t)]; }), c, 16, true);
  const poly = (P, c) => { const [a, b, d] = P, A = b.map((k, i) => k - a[i]), B = d.map((k, i) => k - a[i]); let n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; const l = Math.hypot(...n); n = n.map(k => k / l); const I = P.map(p => v(p, n, hex(c))); for (let i = 1; i < P.length - 1; i++) out.push(I[0], I[i], I[i + 1]); };
  const gable = (x, y, z, w, h, d, c) => { const a = [x - w / 2, y, z + d / 2], b = [x + w / 2, y, z + d / 2], t = [x, y + h, z + d / 2], a2 = [a[0], y, z - d / 2], b2 = [b[0], y, z - d / 2], t2 = [x, y + h, z - d / 2]; poly([a, b, t], c); poly([b2, a2, t2], c); poly([b, b2, t2, t], c); poly([a2, a, t, t2], c); };
  // A picture from screens.webp, facing +z. rect = x, y, w, h in pixels
  function picture(x, y, z, w, h, [a, b, W, H], g = 255) {
    const o = glow; glow = g; const S = SCREENS, k = [255, 255, 255];
    const i = [[0, 1], [1, 1], [1, 0], [0, 0]].map(([p, q]) => v([x + (p - .5) * w, y + (1 - q) * h, z], [0, 0, 1], k, (a + p * W) / S.w || 1e-6, (b + q * H) / S.h || 1e-6));
    out.push(i[0], i[1], i[2], i[0], i[2], i[3]); glow = o;
  }
  const cell = i => [i % 2 * 512, Math.floor(i / 2) * 320, 512, 320];
  const lit = (g, fn) => { const o = glow; glow = g; fn(); glow = o; };

  // ---- small things that make a place feel used
  const glowAt = (x, y, z, r, c = [1, .78, .5]) => { const q = app(M, [x, y, z]); glows.push({ p: [q[0] + T[0], q[1] + T[1], q[2] + T[2]], r, c, id }); };
  const rod = (p, q, w, c, seg = 5) => { const d = q.map((k, i) => k - p[i]), l = Math.hypot(...d); at(...p, () => lathe(0, 0, 0, [[w, 0], [w, l]], c, seg), Math.atan2(d[0], d[2]), Math.acos(d[1] / l)); };
  const wire = (p, q, sag, n, w, c, each) => { const P = i => { const k = i / n; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k - sag * 4 * k * (1 - k), p[2] + (q[2] - p[2]) * k]; }; for (let i = 0; i < n; i++) { rod(P(i), P(i + 1), w, c, 4); if (each && i) each(P(i), i); } };
  const dot = (x, y, z, r, c, sy = 1) => lathe(x, y, z, [[1e-5, -r * sy], [r * .8, -r * .6 * sy], [r, 0], [r * .8, r * .6 * sy], [1e-5, r * sy]], c, 8, true);
  const frame = (x, y, z, w, h, c, art) => { box(x, y, z, w, h, .035, DARK, .008); box(x, y + .035, z + .019, w - .07, h - .07, .004, c, 0); art && at(x, y + h / 2, z + .023, art); };
  const rug = (x, z, w, d, c, e) => { box(x, .004, z, w, .012, d, c, 0, .3); for (const a of [-1, 1]) { box(x + a * (w / 2 - .09), .016, z, .035, .003, d - .1, e, 0, .4); box(x, .016, z + a * (d / 2 - .09), w - .1, .003, .035, e, 0, .4); } };
  const books = (x, y, z, n, C) => { let u = x; for (let i = 0; i < n; i++) { const w = .032 + (i * 7 % 3) * .012, h = .2 + (i * 5 % 4) * .022; box(u + w / 2, y, z, w, h, .17, C[i * 3 % C.length], 0); u += w + .003; } };
  const chair = (x, z, ry, c) => at(x, 0, z, () => { for (const a of [-.17, .17]) for (const b of [-.17, .17]) rod([a, 0, b], [a * .9, .42, b * .9], .014, WOOD, 6); box(0, .42, 0, .4, .045, .4, c, .018); for (const a of [-.16, .16]) rod([a, .45, -.17], [a, .82, -.21], .013, WOOD, 6); box(0, .66, -.2, .38, .2, .03, c, .012); }, ry);
  const mug = (x, y, z, c) => { cyl(x, y, z, .035, .08, c, .038, 10); box(x + .045, y + .02, z, .02, .04, .01, c, 0); };
  const pendant = (x, z, l, c) => { rod([x, 2.72, z], [x, 2.72 - l, z], .008, DARK, 5); lathe(x, 2.72 - l - .16, z, [[.17, 0], [.13, .1], [.03, .17], [.028, .17], [.12, .09], [.16, 0]], c, 18, true); lit(128, () => dot(x, 2.72 - l - .13, z, .05, '#fff4e0')); glowAt(x, 2.72 - l - .16, z, .5); };
  const socket = (x, y) => { box(x, y, -1.725, .13, .085, .012, WHITE, 0); for (const a of [-.03, .03]) box(x + a, y + .03, -1.718, .014, .022, .004, DARK, 0); };

  // ---- furniture
  const WHITE = '#f3f2ef', WOOD = '#c3a283', DARK = '#22383d', STEEL = '#aab6bd', FLOORING = '#dcd6cb';
  const tv = (x, y, z, i, w = 2.05) => { box(x, y - .05, z, w + .1, w * .625 + .1, .07, DARK, .02); picture(x, y, z + .045, w, w * .625, cell(i)); };
  const laptop = (x, y, z, i, ry) => at(x, y, z, () => { box(0, 0, 0, .5, .03, .34, STEEL, .01); at(0, .03, -.16, () => { box(0, 0, 0, .5, .33, .02, STEEL, .008); picture(0, .015, .012, .47, .3, cell(i)); }, 0, -.28); }, ry);
  const desk = (x, z, w, d, c = WOOD, h = .74, ry = 0) => at(x, 0, z, () => { box(0, h - .06, 0, w, .06, d, c, .02, .3); for (const a of [-1, 1]) box(a * (w / 2 - .07), 0, 0, .06, h - .06, d - .12, WHITE, .015); }, ry);
  // people are plain scale figures, the way an architect puts them in a model
  const person = (x, z, dark = 0, ry = 0, y = 0) => at(x, y, z, () => {
    const c = dark ? '#66797d' : WHITE;
    for (const a of [-.082, .082]) { lathe(a, .03, 0, [[0, 0], [.045, 0], [.052, .4], [.075, .74], [.07, .86], [0, .88]], c, 12, true); box(a, 0, .035, .09, .05, .22, c, .02); }
    box(0, .8, 0, .35, .56, .2, c, .09, .2); lathe(0, 1.3, 0, [[.09, 0], [.075, .065], [.05, .085], [.047, .12], [.05, .16]], c, 14, true); ball(0, 1.52, .01, .105, c, 1.2);
    for (const a of [-1, 1]) at(a * .195, 1.3, 0, () => { lathe(0, -.3, 0, [[0, 0], [.036, .02], [.045, .24], [.04, .31], [0, .33]], c, 10, true); at(0, -.29, 0, () => lathe(0, -.28, 0, [[0, 0], [.03, .02], [.036, .26], [0, .3]], c, 10, true), 0, -.75); }, 0, -.16, a * .1);
  }, ry);
  const plant = (x, z, s = 1, y = 0) => at(x, y, z, () => { cyl(0, 0, 0, .13 * s, .26 * s, WHITE, .17 * s); for (let i = 0; i < 8; i++) at(0, .26 * s, 0, () => ball(0, .3 * s, .1 * s, .085 * s, i % 2 ? '#6f8f72' : '#86a386', 3.2, 6), i * .785, .35 + (i % 3) * .16); });
  const shelf = (x, y, z, w, rows, c, fill) => at(x, y, z, () => { for (const a of [-1, 1]) box(a * w / 2, 0, 0, .05, rows * .5 + .05, .34, c, .01, .3); for (let r = 0; r <= rows; r++) box(0, r * .5, 0, w, .05, .34, c, .01, .3); for (let r = 0; r < rows; r++) fill(r, r * .5 + .05, w); });
  const pick = (a, i) => a[((i % a.length) + a.length) % a.length];

  // ---- a room: floor colour, wall colour, lamp
  function roomAt(i, wall, floor, fn) {
    id = i; at(i % 2 ? 2.6 : -2.6, Math.floor(i / 2) * FLOOR + .12, 0, () => {
      box(0, 0, .085, 4.98, .03, 3.77, floor, 0, .2, 'y+z+');
      box(0, .03, -1.76, 4.98, 2.82, .06, wall, 0, .22, 'z+');
      for (const a of [-1, 1]) box(a * 2.47, .03, .09, .05, 2.82, 3.75, wall, 0, .24, a > 0 ? 'x-z+' : 'x+z+');
      box(0, 2.8, .09, 4.98, .06, 3.75, WHITE, 0, .28, 'y-z+');
      box(0, .03, -1.71, 4.9, .1, .04, WHITE, .01, .4);
      for (const x of [-1.15, 1.15]) { box(x, 2.755, .1, .9, .045, .34, WHITE, .01); lit(128, () => box(x, 2.74, .1, .8, .02, .26, '#fff4e0', 0)); lamps.push({ id: i, c: [T[0] + x, T[1] + 2.735, .1], u: [.4, 0, 0], w: [0, 0, .13] }); }
      at(0, .03, 0, fn);
    });
  }

  // ==== the building shell
  id = 7;
  for (let f = 0; f <= 3; f++) box(0, f * FLOOR - .1, -.02, 10.7, .25, 4, WHITE, .02, .24, f === 3 ? 'y+z+x+x-' : 'z+x+x-');
  for (const x of [-5.21, 5.21]) box(x, .1, -.01, .28, 9, 3.99, WHITE, .02, .22, x > 0 ? 'x+z+' : 'x-z+');
  box(0, .1, -.01, .22, 9, 3.99, WHITE, .02, .22, 'z+');
  box(0, .1, -1.92, 10.6, 9, .14, WHITE, 0, .9);

  box(0, 9.0, 2.065, 11.02, .1, .17, WHITE, .015, .24); box(5.43, 9.0, 0, .16, .1, 3.96, WHITE, .015, .24);

  // 0. Souq Misr: one shop front, several stores behind it
  roomAt(0, '#6f9b8e', FLOORING, () => {
    tv(0, 1.12, -1.66, 0, 2.15);
    const goods = ['#c9a35c', '#b5694f', '#f3f2ef', '#5f7f97', '#9dbcb0'];
    [-1.82, 1.82].forEach((x, k) => shelf(x, .02, -1.5, 1.05, 4, k ? '#b5694f' : '#c9a35c', (r, y) => { for (let i = 0; i < 4; i++) { const u = -.37 + i * .245, c = pick(goods, i * 2 + r * 3 + k); (i + r) % 3 ? box(u, y, 0, .17, .2 + (i + r) % 2 * .1, .2, c, .02) : i % 2 ? ball(u, y + .1, 0, .1, c) : lathe(u, y, 0, [[0, 0], [.08, 0], [.1, .12], [.04, .22], [.06, .3], [0, .3]], c, 14, true); } }));
    desk(.95, .55, 2.3, .62, WHITE, .86);
    laptop(1.75, .86, .5, 0, -.5);
    person(1.35, -.2, 1, .1); person(-1.6, .75, 0, 1.1);
    box(-.05, .86, .55, .46, .3, .4, '#c7a987', .015); box(-.05, 1.1, .55, .47, .065, .08, '#f3f2ef', .005);
    // parcels from three stores travel to the same order
    ['#c9a35c', '#b5694f', '#5f7f97'].forEach((c, i) => part('parcel' + i, .55 + i * .3, .86, .6, () => { box(0, 0, 0, .2, .18, .2, c, .015); box(0, .18, 0, .05, .006, .2, WHITE, 0); }));
    at(-2, 0, .95, () => { for (const [a, b] of [[-.2, -.14], [.2, -.14], [-.2, .14], [.2, .14]]) at(a, .05, b, () => cyl(0, -.015, 0, .05, .03, DARK), 0, Math.PI / 2); box(0, .14, 0, .52, .025, .36, STEEL, .008); for (const z of [-.19, .19]) for (let i = 0; i < 4; i++) box(0, .4 + i * .09, z, .6, .015, .015, STEEL, 0); for (const x of [-.3, .3]) for (let i = 0; i < 4; i++) box(x, .4 + i * .09, 0, .015, .015, .38, STEEL, 0); for (const x of [-.28, .28]) for (const z of [-.18, .18]) box(x, .15, z, .015, .55, .015, STEEL, 0); box(-.05, .4, 0, .3, .24, .22, '#5f7f97', .02); }, .5);
    for (let i = 0; i < 17; i++) { const x = -2.35 + i * .29, y = 2.62 - .12 * Math.sin(Math.PI * ((i % 6) / 6)); poly([[x, y, 1.35], [x + .1, y - .24, 1.35], [x + .2, y, 1.35]], pick(['#b5694f', WHITE, '#c9a35c'], i)); }
    rod([-2.4, 2.63, 1.35], [2.4, 2.63, 1.35], .006, DARK, 4);
    [['#a9543f', -.72], ['#c9a35c', -.32], ['#86a386', .08]].forEach(([c, x]) => at(x, .02, 1.42, () => { box(0, .05, 0, .36, .03, .3, WOOD, 0); for (const a of [-1, 1]) { box(a * .175, .05, 0, .015, .15, .3, WOOD, 0); box(0, .05, a * .145, .36, .15, .015, WOOD, 0); } for (let i = 0; i < 9; i++) dot(-.11 + i % 3 * .11, .2 + (i === 4 ? .05 : 0), -.09 + Math.floor(i / 3) * .09, .055, c); }, 0, .18));
    for (const k of [-1, 1]) for (let r0 = 0; r0 < 4; r0++) for (let i = 0; i < 4; i++) box(k * 1.82 - .37 + i * .245, .02 + r0 * .5 - .005, -1.325, .1, .045, .006, WHITE, 0);
    at(-2.43, .9, .25, () => { frame(0, 0, 0, .62, .85, WHITE, () => { cyl(0, -.1, 0, .16, .006, '#c9a35c', .16, 20); }); frame(.85, .1, 0, .5, .65, '#dcd6cb', () => { box(0, -.2, 0, .24, .34, .005, '#47807b', 0); box(0, .02, .004, .13, .05, .005, WHITE, 0); }); }, Math.PI / 2);
    for (const [x, c] of [[-1.2, '#c9a35c'], [-1.02, '#a9543f'], [-1.12, '#5f7f97']]) at(x, .02, 1.05 + (x + 1.2), () => { box(0, 0, 0, .17, .24, .1, c, .006); for (const a of [-.04, .04]) rod([a, .24, 0], [a * .6, .33, 0], .005, DARK, 4); });
    box(1.05, .86, .72, .26, .1, .2, DARK, .015); box(1.05, .96, .66, .22, .13, .02, DARK, .008); box(.62, .86, .72, .1, .012, .14, WHITE, 0); mug(1.55, .86, .74, '#b5694f');
    pendant(.35, .55, .5, '#b5694f'); pendant(1.5, .55, .5, '#b5694f'); rug(-1.3, .95, 1.7, 1.1, '#cbbfae', '#b5694f'); socket(-1.1, .3); socket(1.12, .3); plant(-2.2, -1.42, .8, 2.06); plant(2.16, 1.45, 1.15);
  });
  id = 0;
  at(-2.6, 2.98, 1.98, () => { for (let i = 0; i < 14; i++) box(-2.3 + i * .354, 0, .36, .35, .035, .74, i % 2 ? WHITE : '#b5694f', .01, .3), at(-2.3 + i * .354, -.07, .72, () => box(0, 0, 0, .35, .1, .03, i % 2 ? WHITE : '#b5694f', .012)); }, 0, .36);

  // 1. Accounting and repair: a bench, a till and a receipt that keeps printing
  roomAt(1, '#7d93ad', FLOORING, () => {
    tv(-.75, 1.12, -1.66, 1, 2.15);
    box(1.45, 1.05, -1.68, 1.5, 1.2, .04, '#dcd6cb', .01, .3);
    for (let i = 0; i < 9; i++) at(.95 + i % 5 * .25, 1.95 - Math.floor(i / 5) * .5, -1.62, () => { box(0, -.28, 0, .035, .3, .03, pick([STEEL, '#b5694f', DARK, '#c9a35c'], i), .008); box(0, 0, 0, i % 2 ? .13 : .07, .07, .03, STEEL, .01); });
    desk(1.45, -1.25, 1.7, .62); laptop(1.1, .74, -1.22, 1, .15);
    box(1.85, .74, -1.25, .42, .05, .3, DARK, .01); box(1.85, .79, -1.25, .3, .02, .2, '#6f8f72', 0);
    for (let i = 0; i < 5; i++) box(1.74 + i * .055, .81, -1.28 + i % 2 * .08, .035, .03, .05, i % 2 ? STEEL : DARK, 0);
    person(1.2, -.55, 1, Math.PI + .2);
    shelf(-2.12, .02, -.7, .5, 4, WHITE, (r, y) => { for (let i = 0; i < 2; i++) box(-.12 + i * .24, y, 0, .2, .26, .28, pick(['#c7a987', '#c9a35c', '#a9bcc4', '#b5694f'], i + r * 3), .015); });
    desk(-.35, .65, 2, .6, WHITE, .92);
    laptop(-.95, .92, .62, 1, .35);
    person(-.6, -.05, 0, .1);
    box(.25, .92, .62, .34, .2, .3, DARK, .03); box(.25, 1.09, .67, .24, .035, .04, '#4c5d68', .005);
    part('receipt', .25, 1.1, .67, () => { box(0, 0, 0, .19, .5, .006, '#ffffff', 0, .1); for (let i = 0; i < 6; i++) box(-.01 + (i % 2) * .015, .08 + i * .065, .004, .13 - i % 3 * .02, .014, .004, '#8895a0', 0); box(0, .035, .004, .14, .025, .004, DARK, 0); });
    plant(2.16, 1.35, 1.2);
    at(-2.3, .02, .55, () => { box(0, 0, 0, 1.05, .95, .3, '#dfe4e6', .015, .3); for (let i = 0; i < 35; i++) { const x = -.42 + i % 7 * .14, y = .09 + Math.floor(i / 7) * .17; box(x, y, .153, .12, .14, .012, pick(['#a9bcc4', '#c9a35c', '#f3f2ef', '#b5694f'], i * 5 + Math.floor(i / 7)), 0); box(x, y + .05, .164, .04, .015, .01, DARK, 0); } books(-.45, .95, 0, 9, ['#5f7f97', '#c9a35c', '#f3f2ef', '#a9543f']); box(.3, .95, 0, .26, .2, .22, '#c7a987', .01); }, Math.PI / 2);
    at(2.12, .74, -1.2, () => { cyl(0, 0, 0, .07, .02, DARK); rod([0, .02, 0], [-.08, .36, .02], .01, STEEL); rod([-.08, .36, .02], [-.3, .46, .1], .01, STEEL); cyl(-.32, .42, .11, .085, .04, WHITE, .085, 16); lit(128, () => cyl(-.32, .415, .11, .065, .006, '#fff4e0', .065, 14)); glowAt(-.32, .4, .12, .35); });
    for (let i = 0; i < 3; i++) { box(1.42 + i * .13, .74, -1.02 + i % 2 * .05, .075, .012, .145, i % 2 ? WHITE : DARK, 0); box(1.42 + i * .13, .752, -1.02 + i % 2 * .05, .063, .002, .125, i % 2 ? DARK : '#7b9fae', 0); }
    rod([2.05, .76, -1], [1.95, .78, -.98], .012, '#b5694f'); wire([2.05, .76, -1], [2.25, .2, -1.4], .1, 5, .005, DARK);
    at(.7, 0, 1.1, () => { cyl(0, .02, 0, .17, .025, STEEL); cyl(0, .04, 0, .02, .5, STEEL); cyl(0, .53, 0, .18, .06, '#47807b', .17); }); at(-.35, 0, 1.15, () => { cyl(0, .02, 0, .17, .025, STEEL); cyl(0, .04, 0, .02, .5, STEEL); cyl(0, .53, 0, .18, .06, '#47807b', .17); });
    for (let i = 0; i < 4; i++) at(-.42, .92 + i * .006, .78, () => box(0, 0, 0, .2, .004, .28, WHITE, 0), i * .12); box(-.12, .92, .8, .13, .02, .19, DARK, .005); for (let i = 0; i < 12; i++) box(-.16 + i % 3 * .035, .94, .77 + Math.floor(i / 3) * .032, .022, .006, .02, i % 5 ? '#a9bcc4' : '#b5694f', 0); mug(.52, .92, .8, WHITE); box(.5, .92, .5, .06, .1, .13, DARK, .012);
    frame(-2.12, 1.75, -1.7, .45, .6, WHITE, () => { for (let i = 0; i < 20; i++) box(-.13 + i % 5 * .065, .12 - Math.floor(i / 5) * .08, 0, .045, .05, .003, i === 12 ? '#a9543f' : '#a9bcc4', 0); box(0, .2, 0, .3, .05, .003, '#5f7f97', 0); });
    rug(-.4, .15, 2.4, .6, '#7d93ad', '#f3f2ef'); pendant(-.85, .6, .45, '#22383d'); pendant(.1, .6, .45, '#22383d'); socket(.72, .28); box(.62, .02, -1.5, .5, .42, .36, '#c7a987', .012); box(.6, .44, -1.5, .36, .28, .3, '#c7a987', .012);
  });

  // 2. WhatsApp leads: a phone taller than the staff, answering by itself
  roomAt(2, '#c08f7b', FLOORING, () => {
    tv(1.2, 1.12, -1.66, 2, 2.05);
    at(-1.2, .02, -.55, () => {
      box(0, 0, 0, 1.12, .1, .6, WHITE, .03, .3); box(0, .1, 0, 1.06, 2.08, .12, DARK, .055, .3);
      picture(0, .2, .066, .94, 1.88, [330, 672, 1, 1], 255);
      box(0, 2.0, .066, .3, .035, .006, DARK, 0);
      [[-.14, 1.5, .62, '#ffffff'], [.14, 1.12, .62, '#7fb59b'], [-.18, .78, .54, '#ffffff'], [.1, .36, .7, '#7fb59b']].forEach(([x, y, w, c], i) => part('bubble' + i, x, y, .1, () => { const s = c === '#ffffff' ? -1 : 1; box(0, 0, 0, w, .28, .09, c, .04); box(s * (w / 2 - .06), -.035, 0, .09, .08, .07, c, .015); for (let k = 0; k < 2; k++) box(-.02 * k * s, .16 - k * .08, .047, w - .2 - k * .12, .03, .004, s > 0 ? '#e6fff1' : '#b9c3ca', 0); }));
    }, .16);
    desk(1.15, .35, 2.1, .7); laptop(.6, .74, .32, 2, .3); laptop(1.65, .74, .32, 2, -.2);
    person(.75, -.4, 1, .1); person(1.7, -.42, 0, -.1);
       plant(-2.12, -1.3, 1.3); mug(1.18, .74, .5, '#c9a35c');
    at(2.15, .02, -1.32, () => { box(0, 0, 0, .55, 1.72, .55, DARK, .02, .3); for (let i = 0; i < 9; i++) { box(0, .1 + i * .175, .278, .47, .14, .012, '#38535a', .005); lit(255, () => { for (let k = 0; k < 5; k++) box(-.17 + k * .05, .16 + i * .175, .287, .022, .022, .004, pick(['#8fd0ae', '#8fd0ae', '#e3bf73', '#7fa6b5'], i * 3 + k), 0); }); for (let k = 0; k < 6; k++) box(.09 + k * .025, .135 + i * .175, .286, .01, .07, .004, '#22383d', 0); } glowAt(0, .9, .4, .6, [.45, .9, .7]); });
    at(-2.43, 1.0, .35, () => { box(0, 0, 0, 1.7, 1.15, .04, WHITE, .012, .3); const n = [[-.62, .72, '#7fb59b'], [-.12, .92, '#c9a35c'], [-.12, .42, '#7b9fae'], [.42, .7, '#b5694f'], [.72, .3, '#5f7f97']]; for (const [x, y, c] of n) box(x, y, .026, .24, .14, .01, c, .004); for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]]) rod([n[a][0] + .1, n[a][1] + .07, .03], [n[b][0] - .1, n[b][1] + .07, .03], .006, DARK, 4); box(0, -.05, .05, .8, .03, .07, STEEL, .006); for (let i = 0; i < 3; i++) box(-.2 + i * .1, -.02, .06, .07, .015, .015, pick(['#a9543f', '#47807b', DARK], i), 0); }, Math.PI / 2);
    chair(.75, -.75, 0, '#47807b'); chair(1.7, -.78, 0, '#47807b'); rug(-.9, .65, 2.4, 1.5, '#d8c9ba', '#a9543f');
    at(-.35, 0, 1.15, () => { lathe(0, 0, 0, [[0, 0], [.26, .01], [.34, .12], [.31, .26], [.17, .4], [.07, .47], [0, .48]], '#c9a35c', 18, true); }); at(-1.75, 0, 1.2, () => { cyl(0, .02, 0, .2, .02, DARK); cyl(0, .04, 0, .02, .42, DARK); cyl(0, .46, 0, .26, .03, WOOD); mug(.06, .49, .05, WHITE); box(-.08, .49, 0, .15, .014, .2, '#7b9fae', 0); }); chair(-2.05, .85, 1.1, WHITE);
    for (const [x, c] of [[.75, .1], [1.7, -.1]]) at(x, 1.52, -.4, () => { wire([-.115, .03, 0], [.115, .03, 0], -.13, 6, .012, DARK); for (const a of [-1, 1]) dot(a * .118, 0, .01, .035, DARK); }, c);
    for (let i = 0; i < 3; i++) frame(-.18 + (i - 1) * .0 - 1.95 + i * .0, .0 + 1.1 + i * .5, -1.7, .42, .42, pick(['#dcd6cb', '#a9bcc4', '#c9a35c'], i), () => dot(0, 0, 0, .09, pick(['#a9543f', WHITE, '#22383d'], i), .9));
    for (let i = 0; i < 4; i++) at(1.12, .74 + i * .012, .12, () => box(0, 0, 0, .2, .01, .27, i % 2 ? WHITE : '#dcd6cb', 0), i * .1); pendant(.75, .35, .45, '#c9a35c'); pendant(1.6, .35, .45, '#c9a35c'); socket(.05, .3); wire([1.9, .3, -1.3], [.05, .33, -1.7], .18, 8, .008, DARK);
  });

  // 3. Furniture photos: two sofas are the same product, the red one is not
  const sofa = (x, z, c, ry = 0) => at(x, 0, z, () => { for (const a of [-.5, .5]) for (const b of [-.2, .2]) cyl(a, 0, b, .025, .1, WOOD, .03, 8); box(0, .1, 0, 1.25, .2, .62, c, .05, .3); box(0, .28, -.24, 1.25, .42, .17, c, .07, .3); for (const a of [-1, 1]) { box(a * .57, .16, .02, .15, .4, .62, c, .06, .3); box(a * .24, .29, .06, .46, .12, .46, c, .045, .3); } }, ry);
  roomAt(3, '#c9ac74', FLOORING, () => {
    tv(0, 1.12, -1.66, 3, 2.05);
    sofa(-1.62, -.35, '#47807b', .12); sofa(0, -.35, '#47807b'); sofa(1.62, -.35, '#a9543f', -.12);
    box(0, .005, .1, 4.4, .015, 2.2, '#cfc8bb', .005, .3);
    part('scan', -1.62, .05, .1, () => lit(255, () => { for (const a of [-1, 1]) { box(a * .74, 0, 0, .035, 1, .035, '#ffffff', 0); box(0, a > 0 ? .965 : 0, 0, 1.48, .035, .035, '#ffffff', 0); } }));
    for (const [x, c] of [[-1.62, '#7fb59b'], [0, '#7fb59b'], [1.62, '#a9543f']]) at(x, .02, 1.05, () => { box(0, 0, 0, .5, .05, .2, WHITE, .015); lit(128, () => box(0, .05, 0, .36, .02, .1, c, .008)); });
    at(-2.15, 0, -1.3, () => { cyl(0, 0, 0, .15, .03, DARK); cyl(0, .03, 0, .015, 1.4, DARK); lathe(0, 1.35, 0, [[.2, 0], [.13, .28], [.12, .28], [.19, 0]], '#fff4e0', 18); });
    plant(2.14, -1.35, 1.35); person(-1.35, -1.2, 1, .2);
    for (const k of [-1, 1]) { const x0 = k < 0 ? -2.3 : 1.2; rod([x0, 2.36, -1.62], [x0 + 1.1, 2.36, -1.62], .005, DARK, 4); for (let i = 0; i < 4; i++) at(x0 + .14 + i * .27, 2.05, -1.62, () => { box(0, 0, 0, .22, .27, .006, WHITE, 0); box(0, .06, .004, .18, .17, .004, k < 0 || i < 2 ? '#a9bcc4' : '#dcd6cb', 0); const c = k < 0 ? '#47807b' : i < 2 ? '#c9a35c' : '#a9543f'; box(0, .085, .008, .12, .04, .004, c, 0); box(0, .12, .008, .12, .035, .004, c, 0); box(0, .27, .006, .025, .05, .012, WOOD, 0); }, 0, 0, (i % 2 - .5) * .06); }
    at(.82, .01, 1.35, () => { for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; rod([Math.cos(a) * .3, 0, Math.sin(a) * .3], [0, .95, 0], .014, DARK, 6); } box(0, .95, 0, .1, .06, .1, DARK, .01); box(0, 1.01, 0, .26, .17, .13, DARK, .02); at(0, 1.095, -.06, () => cyl(0, 0, 0, .06, .14, '#38535a', .068, 16), 0, -Math.PI / 2); box(0, 1.18, 0, .1, .05, .07, DARK, .01); lit(255, () => box(.09, 1.13, .067, .05, .035, .004, '#7fb59b', 0)); }, .15);
    for (const [x, ry] of [[-2.1, .5], [2.05, -.55]]) at(x, .01, 1.15, () => { cyl(0, 0, 0, .15, .02, DARK); rod([0, .02, 0], [0, 1.5, 0], .014, DARK, 6); at(0, 1.62, 0, () => { box(0, -.26, 0, .62, .52, .1, DARK, .02); lit(128, () => box(0, -.23, -.052, .56, .46, .01, '#fff7ea', 0)); }, 0, .35); glowAt(0, 1.55, -.15, .7); }, ry);
    for (let i = 0; i < 6; i++) at(.1 + i % 3 * .16, .022, .62 + Math.floor(i / 3) * .2, () => { box(0, 0, 0, .13, .003, .17, WHITE, 0); box(0, .003, -.02, .11, .002, .1, pick(['#47807b', '#47807b', '#a9543f'], i), 0); }, (i * 37 % 7 - 3) * .06);
    at(-.8, 0, -.5, () => { cyl(0, .02, 0, .14, .02, DARK); cyl(0, .04, 0, .015, .42, DARK); cyl(0, .46, 0, .18, .025, WOOD); books(-.09, .485, 0, 4, ['#a9543f', '#5f7f97', WHITE]); }); socket(-.95, .3);
  });

  // 4. Rental contracts: a stamp, files and the homes behind them
  roomAt(4, '#a3b7bd', FLOORING, () => {
    tv(.05, 1.12, -1.66, 4, 2.05);
    for (let i = 0; i < 3; i++) { box(-1.42 - i * .42, .02, -1.42, .4, 1.3, .5, i % 2 ? '#e9eef1' : WHITE, .02, .3); for (let r = 0; r < 4; r++) { box(-1.42 - i * .42, .08 + r * .31, -1.165, .34, .27, .02, i % 2 ? '#f3f2ef' : '#e2e8ec', .01); box(-1.42 - i * .42, .2 + r * .31, -1.15, .12, .025, .03, STEEL, .005); } }
    at(1.85, .02, -1.35, () => { box(0, 0, 0, 1.05, .8, .5, WOOD, .02, .3);[['#f3f2ef', '#b5694f', .3, -.32], ['#c9a35c', '#5f7f97', .42, .02], ['#f3f2ef', '#47807b', .26, .35]].forEach(([a, b, h, x]) => { box(x, .8, 0, .28, h, .28, a, .008); gable(x, .8 + h, 0, .34, .17, .34, b); box(x, .8, .142, .07, .13, .006, DARK, 0); for (const k of [-1, 1]) box(x + k * .07, .8 + h - .12, .142, .05, .06, .006, '#a9bcc4', 0); }); });
    desk(-.1, .4, 2.6, .8); laptop(.75, .74, .35, 4, -.3);
    for (let i = 0; i < 5; i++) at(-1.05, .74 + i * .02, .4, () => box(0, 0, 0, .34, .018, .46, i % 2 ? '#e6e9ea' : '#ffffff', 0), i * .07 - .1);
    at(-.35, .74, .42, () => { box(0, 0, 0, .42, .012, .56, '#ffffff', 0); for (let i = 0; i < 6; i++) box(-.02, .012, -.2 + i * .055, .28 - i % 3 * .04, .003, .014, '#9aa7b0', 0); cyl(.08, .012, .18, .075, .003, '#a9543f'); });
    part('stamp', -.27, .755, .6, () => { cyl(0, 0, 0, .085, .05, DARK); cyl(0, .05, 0, .03, .12, WOOD, .025); ball(0, .22, 0, .065, WOOD); });
    person(-.35, -.25, 0, .05); person(1.72, .75, 1, -1.4); plant(-2.15, 1.3, 1.25);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) { const x = -1.57 - i * .42 + k * .06; box(x, 1.32, -1.42, .052, .3, .28, pick(['#5f7f97', '#a9543f', '#f3f2ef', '#c9a35c', '#47807b'], i * 6 + k * 2), 0); box(x, 1.5, -1.278, .032, .06, .003, WHITE, 0); }
    at(1.85, 1.5, -1.7, () => { box(0, 0, 0, 1, .62, .05, WOOD, .012, .3); box(0, .03, .012, .93, .56, .04, '#e9e4da', 0); for (let i = 0; i < 18; i++) { const x = -.4 + i % 6 * .16, y = .47 - Math.floor(i / 6) * .18; box(x, y, .04, .02, .02, .02, STEEL, 0); if (i % 5 !== 3) { cyl(x, y - .05, .045, .022, .008, pick(['#c9a35c', STEEL], i), .022, 8); box(x, y - .12, .045, .012, .075, .008, pick(['#c9a35c', STEEL], i), 0); } } });
    chair(-.75, 1.15, Math.PI + .15, '#5f7f97'); chair(.35, 1.2, Math.PI - .2, '#5f7f97'); rug(-.1, .7, 3.1, 1.9, '#b9c6ca', '#5f7f97');
    at(-2.43, 1.05, .2, () => frame(0, 0, 0, 1.25, .95, '#dfe6e4', () => { for (const [x, y, w, h, c] of [[-.4, .25, .3, .22, '#c9d3c4'], [-.05, .28, .32, .16, '#dcd6cb'], [.36, .2, .3, .3, '#a9bcc4'], [-.38, -.08, .34, .28, '#dcd6cb'], [.02, -.04, .3, .3, '#c9d3c4'], [.4, -.18, .24, .28, '#dcd6cb'], [-.1, -.33, .7, .1, '#a9bcc4']]) box(x, y - h / 2, 0, w, h, .004, c, 0); dot(.05, .06, .02, .035, '#a9543f'); dot(-.36, .22, .02, .028, '#a9543f'); dot(.38, -.1, .02, .028, '#a9543f'); }), Math.PI / 2);
    at(.98, .74, .62, () => { cyl(0, 0, 0, .075, .02, DARK); rod([0, .02, 0], [0, .3, 0], .01, '#c9a35c'); lathe(0, .27, 0, [[.13, 0], [.08, .13], [.075, .13], [.12, 0]], '#47807b', 16); glowAt(0, .28, .05, .4); }); box(.3, .74, .18, .3, .07, .22, WHITE, .012); box(.3, .81, .18, .22, .006, .16, '#a9bcc4', 0); mug(-.75, .74, .2, '#a9543f'); for (let i = 0; i < 4; i++) rod([-.62 + i * .02, .76, .62], [-.6 + i * .025, .9, .6 + i * .01], .006, pick(['#a9543f', DARK, '#5f7f97', '#c9a35c'], i), 4); cyl(-.59, .74, .61, .035, .09, DARK, .035, 10);
    at(1.32, .02, 1.3, () => { lathe(0, 0, 0, [[0, 0], [.1, 0], [.14, .3], [.13, .3], [.09, .03], [0, .03]], STEEL, 14); dot(.02, .28, 0, .06, WHITE); dot(-.05, .31, .03, .05, WHITE); }); pendant(-.6, .4, .42, WHITE); pendant(.5, .4, .42, WHITE); socket(1.25, .3);
  });

  // 5. Umrah agency: luggage, a globe and a plane on its way
  roomAt(5, '#8d7488', FLOORING, () => {
    tv(-.35, 1.12, -1.66, 5, 2.05);
    desk(-.75, .35, 2, .66, WHITE, .86); laptop(-1.3, .86, .32, 5, .35); person(-.95, -.35, 0, .1);
    for (let i = 0; i < 3; i++) box(-.35 + i * .02, .86 + i * .022, .42, .15, .02, .21, pick(['#7a4a4a', '#47705f', '#46607a'], i), .004);
    at(.06, .86, .35, () => { cyl(0, 0, 0, .1, .025, WOOD); cyl(0, .02, 0, .015, .1, WOOD); });
    part('globe', .06, 1.14, .35, () => { ball(0, 0, 0, .17, '#7b9fae', 1, 12); for (const [a, b, r] of [[.3, .4, .1], [1.6, .1, .12], [2.6, .6, .08], [3.6, -.3, .1], [4.9, .3, .11], [5.6, -.5, .07]]) at(0, 0, 0, () => ball(0, 0, .083, r, '#a9c4b4', 1, 7), a, -b); });
    const bag = (x, z, s, c, ry) => at(x, .02, z, () => { for (const a of [-.14, .14]) cyl(a * s, 0, 0, .03, .05, DARK); box(0, .05, 0, .46 * s, .66 * s, .24 * s, c, .05, .3); for (const a of [-.12, 0, .12]) box(a * s, .1, .12 * s, .02, .55 * s, .012, WHITE, 0); for (const a of [-.1, .1]) box(a * s, .05 + .66 * s, 0, .018, .24, .018, STEEL, 0); box(0, .28 + .66 * s, 0, .24 * s, .03, .03, DARK, .01); }, ry);
    bag(1.05, .75, 1, '#c9a35c', .2); bag(1.62, .5, 1.25, '#b5694f', -.15); bag(2.1, .95, .85, '#7b9fae', -.5);
    person(1.35, -.45, 1, -.4); person(1.95, -.6, 0, -.6);
    for (let i = 0; i < 3; i++) at(1.35 + i * .42, 2.12, -1.7, () => { cyl(0, 0, 0, .16, .04, DARK); cyl(0, .041, 0, .14, .004, WHITE); at(0, .046, 0, () => box(0, 0, -.045, .014, .004, .09, DARK, 0), i * 1.4); at(0, .046, 0, () => box(0, 0, -.03, .018, .004, .065, DARK, 0), 2 + i); }, 0, Math.PI / 2);
    part('plane', .7, 2.1, .3, () => { at(0, 0, 0, () => lathe(0, -.36, 0, [[0, 0], [.03, .06], [.065, .2], [.065, .52], [.03, .7], [0, .72]], WHITE, 12, true), 0, 0, -Math.PI / 2); box(.02, -.015, 0, .14, .018, .8, '#e6e9ea', .006); box(-.29, .0, 0, .08, .014, .3, '#e6e9ea', .004); box(-.29, .03, 0, .1, .16, .016, '#b5694f', .004); });
    plant(-2.12, -1.3, 1.35);
    at(-2.43, .95, .1, () => frame(0, 0, 0, 2, 1.15, '#c9d8dc', () => { for (const [x, y, w, h] of [[-.62, .2, .42, .3], [-.5, -.02, .14, .16], [-.42, -.22, .2, .34], [.02, .24, .24, .2], [.06, -.08, .3, .42], [.42, .22, .56, .32], [.5, -.02, .2, .16], [.7, -.26, .24, .16]]) box(x, y - h / 2, 0, w, h, .006, '#c9a35c', .003); const c = [.17, .04, .02]; for (const q of [[-.55, .2, .02], [.02, .25, .02], [.62, .16, .02]]) { wire(q, c, -.09, 7, .004, '#a9543f'); dot(...q, .018, '#a9543f'); } dot(...c, .026, '#22383d'); }), Math.PI / 2);
    for (let i = 0; i < 3; i++) at(-1.75 + i * .0, .02, -1.35, () => {}); at(-1.6, .02, -1.45, () => { box(0, 0, 0, .7, 1.15, .22, WHITE, .012, .3); for (let i = 0; i < 12; i++) box(-.23 + i % 3 * .23, .12 + Math.floor(i / 3) * .26, .115, .18, .22, .012, pick(['#47807b', '#c9a35c', '#a9543f', '#7b9fae', '#dcd6cb'], i * 2 + Math.floor(i / 3)), 0); });
    rug(-.7, .95, 2.5, 1.15, '#a9543f', '#e6cf9e'); for (let i = 0; i < 9; i++) box(-1.75 + i * .26, .018, .95, .07, .003, .55, pick(['#e6cf9e', '#22383d', '#dcd6cb'], i), 0, .4);
    at(.62, .02, 1.3, () => { for (const x of [0, .9]) { cyl(x, 0, 0, .12, .03, '#c9a35c'); cyl(x, .03, 0, .018, .8, '#c9a35c'); dot(x, .87, 0, .04, '#c9a35c'); } wire([0, .76, 0], [.9, .76, 0], .16, 9, .016, '#7a4a4a'); });
    const fanous = (x, y, z, k) => { rod([x, 2.72, z], [x, y + .42 * k, z], .006, DARK, 4); lathe(x, y, z, [[0, 0], [.1 * k, .02 * k], [.12 * k, .06 * k]], '#c9a35c', 8); lit(128, () => lathe(x, y, z, [[.1 * k, .06 * k], [.13 * k, .17 * k], [.09 * k, .28 * k]], '#ffe2ae', 8)); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, C = Math.cos(a), S = -Math.sin(a); rod([x + .105 * k * C, y + .06 * k, z + .105 * k * S], [x + .135 * k * C, y + .17 * k, z + .135 * k * S], .008, '#b98f45', 4); rod([x + .135 * k * C, y + .17 * k, z + .135 * k * S], [x + .095 * k * C, y + .28 * k, z + .095 * k * S], .008, '#b98f45', 4); } lathe(x, y + .28 * k, z, [[.1 * k, 0], [.05 * k, .08 * k], [.02 * k, .14 * k], [0, .15 * k]], '#c9a35c', 8); glowAt(x, y + .16 * k, z, .55 * k); };
    fanous(-1.5, 1.78, .75, 1.25); fanous(-.55, 1.98, .85, .95); fanous(1.9, 1.95, .6, 1.05);
    for (let i = 0; i < 5; i++) box(-1.62 + i * .008, .86 + i * .005, .5, .2, .004, .09, i % 2 ? WHITE : '#7fb59b', 0); mug(-.62, .86, .52, WHITE); socket(.9, .3);
  });

  // 6. The roof: dishes, washing, a pigeon tower and the bots
  id = 6;
  const R = 9.14;
  for (const z of [1.86, -1.9]) box(0, R, z, 10.7, .34, .12, WHITE, .02, .24);
  for (const x of [-5.29, 5.29]) box(x, R, -.02, .12, .34, 3.7, WHITE, .02, .24);
  at(-.6, R, -1.35, () => {
    for (const x of [-2.6, -.9, .9, 2.6]) { box(x, 0, 0, .09, 1.6, .09, DARK, .01, .3); at(x, 0, -.6, () => box(0, 0, 0, .06, 2.1, .06, DARK, .01, .4), 0, .2); }
    box(0, 1.5, 0, 6.6, 1.75, .14, DARK, .02, .3); picture(0, 1.57, .075, 6.4, 1.6, SCREENS.sign, 129);
    for (const x of [-2.2, 0, 2.2]) { at(x, 1.47, .1, () => box(0, 0, .2, .03, .03, .5, DARK, 0)); lit(128, () => box(x, 1.47, .52, .4, .05, .1, '#fff4e0', .01)); lamps.push({ id: 6, c: [T[0] + x, T[1] + 1.55, T[2] + .55], u: [.2, 0, 0], w: [0, .04, -.05] }); }
  });
  const dish = (x, z, r, ry, c = '#e9edef') => at(x, R, z, () => { cyl(0, 0, 0, .13, .04, DARK); cyl(0, .04, 0, .03, .6 + r * .3, DARK); at(0, .68 + r * .3, 0, () => { lathe(0, 0, 0, [[0, 0], [r * .5, r * .07], [r * .85, r * .22], [r, r * .32], [r * .97, r * .34], [r * .82, r * .25], [r * .48, r * .1], [1e-4, .03]], c, 26, true); at(0, 0, 0, () => { cyl(0, 0, 0, .012, r * .95, DARK, .012, 6); cyl(0, r * .92, 0, .05, .1, DARK); }); }, 0, .85); }, ry);
  part('dish', 3.6, 0, -.1, () => dish(0, 0, .62, -.35)); dish(4.45, .75, .42, .5); dish(4.6, -.9, .5, -.8);
  at(-4.35, R, .55, () => { for (const a of [-.45, .45]) for (const b of [-.45, .45]) box(a, 0, b, .06, .5, .06, DARK, 0); box(0, .5, 0, 1.1, .06, 1.1, DARK, .01, .4); lathe(0, .56, 0, [[0, 0], [.5, 0], [.52, .05], [.52, .95], [.46, 1.05], [.12, 1.13], [.12, 1.2], [0, 1.2]], '#e9edef', 28); });
  at(-4.3, R, -1.05, () => { for (let f = 0; f < 4; f++) { for (const a of [-.42, .42]) for (const b of [-.42, .42]) box(a, f * .6, b, .06, .6, .06, WOOD, 0, .4); box(0, f * .6 + .54, 0, .98, .06, .98, pick(['#b5694f', '#c9a35c', '#7b9fae', '#f3f2ef'], f), .01, .4); if (f > 1) for (let i = 0; i < 6; i++) { box(-.35 + i * .14, f * .6, .42, .025, .55, .025, WOOD, 0); box(.42, f * .6, -.35 + i * .14, .025, .55, .025, WOOD, 0); } } for (const [x, z] of [[.1, .2], [-.25, .1], [.3, -.2]]) { ball(x, 2.47, z, .075, '#ffffff', .8, 6); ball(x + .06, 2.54, z, .04, '#ffffff', 1, 5); } });
  for (const x of [-3, 1.9]) box(x, R, 1.2, .06, 1.2, .06, WOOD, .01, .4);
  box(-.55, R + 1.16, 1.2, 4.9, .012, .012, DARK, 0);
  ['#b5694f', '#ffffff', '#c9a35c', '#7b9fae', '#ffffff', '#47807b'].forEach((c, i) => part('cloth' + i, -2.5 + i * .74, R + 1.16, 1.2, () => box(0, -[.7, .55, .8, .6, .75, .5][i], 0, .55, [.7, .55, .8, .6, .75, .5][i], .02, c, .006, .14)));
  person(2.55, .2, 1, -.3, R); box(2.5, R, .85, .8, .5, .5, WHITE, .02); laptop(2.5, R + .5, .85, 2, -.2);
  { const P = [[-3.05, 1.72], [-1.2, 1.72], [.75, 1.72], [2.6, 1.72]], Q = [[-3.6, -1.2], [-1.6, -1.2], [.5, -1.2], [2.5, -1.2]]; // string lights over the terrace
    for (const [x, z] of P) box(x, R, z, .05, 1.75, .05, WOOD, .008, .4);
    const bulb = (q, i) => { rod(q, [q[0], q[1] - .05, q[2]], .012, DARK, 5); lit(128, () => dot(q[0], q[1] - .085, q[2], .042, '#ffe9c4')); i % 2 && glowAt(q[0], q[1] - .09, q[2], .34); };
    P.forEach((p, i) => { wire([Q[i][0], R + 1.55, Q[i][1]], [p[0], R + 1.72, p[1]], .3, 9, .006, DARK, bulb); if (i < 3) wire([p[0], R + 1.72, p[1]], [P[i + 1][0], R + 1.72, P[i + 1][1]], .22, 7, .006, DARK, bulb); });
    lamps.push({ id: 6, c: [-1.6, R + 1.45, .3], u: [1.4, 0, 0], w: [0, 0, .9] }, { id: 6, c: [1.4, R + 1.45, .3], u: [1.2, 0, 0], w: [0, 0, .9] }); }
  at(-1.05, R, .15, () => { rug(0, 0, 2.3, 1.6, '#a9543f', '#e6cf9e'); for (let i = 0; i < 7; i++) box(-.78 + i * .26, .018, 0, .07, .003, .9, pick(['#e6cf9e', '#22383d'], i), 0, .4); cyl(0, .02, 0, .2, .03, DARK); cyl(0, .05, 0, .025, .42, DARK); cyl(0, .47, 0, .36, .035, '#c9a35c', .36, 24); for (const [x, z] of [[-.13, .08], [.14, .05]]) { cyl(x, .505, z, .028, .075, '#a9543f', .032, 10); } cyl(0, .505, -.12, .07, .1, STEEL, .05, 14); dot(0, .62, -.12, .02, DARK); chair(-.78, .05, 1.5, '#47807b'); chair(.8, -.05, -1.6, '#47807b'); });
  for (let i = 0; i < 9; i++) { const x = -2.6 + i * .58; i % 4 === 3 ? box(x, R, 1.52, .3, .2, .22, '#b5694f', .015) : cyl(x, R, 1.52, .09, .18, pick(['#b5694f', WHITE, '#7b9fae'], i), .12, 12); for (let k = 0; k < 4; k++) dot(x + (k % 2 - .5) * .12, R + .26 + (k * 3 % 4) * .05, 1.52 + (k > 1 ? .05 : -.05), .1, pick(['#6f8f72', '#86a386', '#7f9a80'], i + k), 1.2); if (i % 3 === 1) for (let k = 0; k < 3; k++) dot(x - .06 + k * .06, R + .42, 1.55, .028, pick(['#c08f7b', '#e6cf9e'], i)); }
  at(1.35, R, -.55, () => { for (const k of [0, 1.05]) at(k, .12, 0, () => { box(0, 0, 0, .95, .04, 1.1, '#2d4a5c', .008, .3); for (let i = 0; i < 4; i++) box(-.36 + i * .24, .041, 0, .012, .003, 1.06, '#a9bcc4', 0, .4); for (let i = 0; i < 3; i++) box(0, .041, -.27 + i * .27, .92, .003, .012, '#a9bcc4', 0, .4); }, 0, .42); });
  at(3.25, R, -1.35, () => { box(0, 0, 0, .75, .62, .5, '#e9edef', .025); at(0, .31, .255, () => cyl(0, 0, 0, .2, .012, '#7c8b94', .2, 18), 0, Math.PI / 2); for (let i = 0; i < 4; i++) box(0, .2 + i * .07, .268, .36, .012, .006, '#dfe4e6', 0); });
  wire([3.6, R + .1, -.1], [2.75, R + .5, .8], .15, 7, .009, DARK); wire([4.45, R + .1, .75], [3.6, R + .1, -.1], .02, 5, .009, DARK); for (const [x, z] of [[4.95, 1.35], [4.95, -1.4]]) { cyl(x, R, z, .06, .55, STEEL, .06, 10); cyl(x, R + .55, z, .1, .05, STEEL, .02, 10); }
  const cat = (x, y, z, ry, c) => at(x, y, z, () => { ball(0, .1, 0, .085, c, 1.25, 7); dot(0, .25, .05, .058, c); for (const a of [-.03, .03]) lathe(a, .29, .05, [[.018, 0], [0, .035]], c, 5); wire([0, .03, -.07], [.14, .02, -.02], -.05, 6, .014, c); }, ry);
  cat(3.05, R + .34, 1.86, .5, '#22383d');
  // messages leaving the bots
  for (let i = 0; i < 4; i++) part('fly' + i, 3.4, R + 1.3, .6, () => { const a = [.26, 0, 0], b = [-.2, .05, .16], c = [-.2, .05, -.16], d = [-.14, -.05, 0], e = [-.2, .05, .025], f = [-.2, .05, -.025]; const w = '#a9543f', g = '#7d3c2c'; lit(255, () => { poly([a, e, b], w); poly([a, b, e], w); poly([a, c, f], w); poly([a, f, c], w); poly([a, e, d], g); poly([a, d, e], g); poly([a, d, f], g); poly([a, f, d], g); }); });

  // 7. Outside: side wall, pavement, road
  id = 7;
  for (let i = 0; i < 38; i++) box(-5.18 + i * .28, 8.88, 2.02, .1, .12, .09, WHITE, 0); // dentils
  for (let i = 0; i < 13; i++) box(5.4, 8.88, -1.75 + i * .29, .09, .12, .1, WHITE, 0);
  for (const x of [-5.21, 0, 5.21]) { box(x, .1, 1.99, x ? .34 : .28, .5, .06, '#dcd9d2', .012, .3); for (const y of [2.72, 5.72, 8.6]) box(x, y, 1.99, x ? .34 : .28, .1, .05, WHITE, .01); }
  const shutter = (z, y, h, f) => { box(0, y, z, .06, h, .78, '#dfe6e8', .012, .3); id = f * 2 + 1; lit(128, () => { for (const b of [-.17, .17]) for (let k = 0; k < 2; k++) box(.025, y + .06 + k * (h - .08) / 2, z + b, .03, (h - .2) / 2, .3, '#ffe9c4', 0); }); id = 7; for (const e of [-1, 1]) { box(.05, y, z + e * .56, .045, h, .32, '#47807b', .01, .3); for (let k = 0; k < 9; k++) box(.076, y + .08 + k * (h - .14) / 9, z + e * .56, .008, .03, .25, '#38696a', 0); } box(.1, y - .09, z, .24, .06, .98, WHITE, .012, .3); };
  for (let f = 0; f < 3; f++) at(5.36, f * 3 + .15, 0, () => {
    shutter(-1.05, .85, 1.35, f);
    if (f) { // a balcony with a railing
      shutter(.7, .06, 2.1, f); box(.42, -.12, .7, .88, .12, 1.9, WHITE, .015, .24); for (let i = 0; i < 4; i++) box(.2, -.28 + 0, .0 + i * .46, .3, .16, .07, WHITE, .01);
      for (let i = 0; i < 15; i++) box(.83, 0, -.2 + i * .1286, .016, .78, .016, DARK, 0); for (const z of [-.2, 1.6]) for (let i = 0; i < 6; i++) box(.1 + i * .13, 0, z, .016, .78, .016, DARK, 0); box(.83, .78, .7, .04, .035, 1.86, DARK, .008, .4); for (const z of [-.2, 1.6]) box(.45, .78, z, .8, .035, .04, DARK, .008);
      for (let k = 0; k < 3; k++) { box(.92, .5, .15 + k * .55, .16, .16, .42, '#b5694f', .015); for (let j = 0; j < 6; j++) dot(.92 + (j % 2 - .5) * .1, .72 + j % 3 * .03, -.0 + k * .55 + j * .06, .085, pick(['#6f8f72', '#86a386'], j + k)); for (let j = 0; j < 3; j++) dot(.98, .78 + j % 2 * .05, .04 + k * .55 + j * .11, .03, pick(['#c08f7b', '#e6cf9e', WHITE], k)); }
      at(.45, 0, 1.2, () => chair(0, 0, 1.2, '#c9a35c')); box(.24, 1.95, -.32, .32, .42, .62, '#e9edef', .03); at(.41, 2.16, -.32, () => { cyl(0, 0, 0, .15, .015, '#7c8b94'); }, 0, 0, -Math.PI / 2); wire([.2, 2, -.62], [.05, .1, -.5], .02, 5, .012, STEEL);
    } else { // the way in
      box(.03, 0, .7, .08, 2.35, 1.25, WHITE, .015, .3); box(.06, .02, .7, .06, 2.05, .95, '#47807b', .012, .3); for (const e of [-.23, .23]) { box(.095, .15, .7 + e, .015, .7, .34, '#38696a', .005); id = 1; lit(128, () => box(.095, 1.05, .7 + e, .015, .85, .34, '#ffe9c4', 0)); id = 7; for (let k = 0; k < 3; k++) box(.105, 1.05 + .2 * (k + 1), .7 + e, .008, .02, .34, '#38696a', 0); } dot(.12, .98, .74, .03, '#c9a35c'); box(.35, -.19, .7, .7, .12, 1.5, WHITE, .015, .3); box(.2, -.07, .7, .4, .08, 1.3, WHITE, .015, .3); box(.3, 2.42, .7, .55, .08, 1.5, WHITE, .015, .3); picture(0, 0, 0, .001, .001, SCREENS.small(3)); at(.09, 1.55, -.33, () => { box(0, 0, 0, .5, .25, .02, DARK, .008); picture(0, .01, .013, .48, .23, SCREENS.small(3), 129); }, Math.PI / 2);
      for (const e of [-.05, 1.45]) { box(.1, 1.75, e, .08, .2, .1, DARK, .01); lit(128, () => dot(.18, 1.85, e, .06, '#ffe9c4')); glowAt(.22, 1.85, e, .55); } box(.05, .8, -1.72, .12, .6, .3, '#c5ccce', .01);
    }
  });
  lamps.push({ id: 7, c: [5.8, 2.2, .7], u: [0, 0, .5], w: [.1, 0, 0] });
  for (const z of [-1.82, -1.68]) { rod([5.42, .1, z], [5.42, 9, z], .035, '#c9d2d6', 8); for (const y of [1.6, 4.6, 7.6]) box(5.4, y, z, .05, .05, .11, STEEL, 0); }
  at(5.35, 2.05, 1.72, () => { box(.42, 0, 0, .85, .42, .1, DARK, .015); for (const e of [1, -1]) at(.42, .02, e * .054, () => picture(0, 0, 0, .78, .38, SCREENS.small(0), 129), e > 0 ? 0 : Math.PI); rod([0, .46, 0], [.84, .46, 0], .015, DARK); }); // the repair shop's sign
  box(5.42, .1, 1.5, .08, 9, .08, '#c9d2d6', .01, .5);
  box(0, -.34, 1.75, 17, .3, 8.6, '#eceae5', .05, .3, 'y+z+x+x-');
  box(0, -.05, 2.85, 16.6, .04, 1.65, '#dedbd4', .01, .24, 'y+z+'); for (let i = 0; i < 24; i++) box(-8 + i * .7, -.02, 2.85, .016, .012, 1.6, '#c8c4bb', 0, .5); for (const z of [2.45, 2.85, 3.25]) box(0, -.02, z, 16.4, .012, .014, '#c8c4bb', 0, .5);
  for (let i = 0; i < 16; i++) box(-7.75 + i * 1.033, -.05, 3.76, 1.015, .08, .14, i % 2 ? '#f3f2ef' : '#4f6165', .012, .3); // painted kerb
  box(0, -.045, 4.9, 17, .02, 2.1, '#5b6b6e', .005, .28, 'y+z+'); for (let i = 0; i < 9; i++) box(-7.4 + i * 1.85, -.03, 4.9, .95, .012, .06, '#f3f2ef', 0); for (let i = 0; i < 7; i++) box(2.1, -.03, 4.05 + i * .285, 1.1, .012, .15, '#f3f2ef', 0);
  cyl(-3.2, -.03, 4.4, .24, .012, '#4a585b', .24, 20);
  const tree = (x, z, k) => at(x, -.02, z, () => { box(0, 0, 0, .8, .12, .8, WHITE, .02); box(0, .1, 0, .66, .03, .66, '#8d7a68', 0); cyl(0, .1, 0, .055, 1.1, '#8d7a68'); ball(0, 1.62, 0, .5 * k, '#7f9a80', .92, 8); for (let i = 0; i < 16; i++) { const a = i * 2.4, e = -.55 + (i * 7 % 16) * .095, C = Math.cos(e); ball(Math.cos(a) * C * .4 * k, 1.64 + Math.sin(e) * .42 * k, Math.sin(a) * C * .4 * k, (.2 + i % 3 * .035) * k, pick(['#8fa98c', '#7f9a80', '#748f76'], i), .9, 6); } });
  tree(-7.6, 2.9, 1); tree(7.35, 3.05, 1.05);
  at(7.75, 0, -.4, () => { cyl(0, -.02, 0, .13, .12, DARK); cyl(0, .1, 0, .08, .25, DARK, .045); cyl(0, .3, 0, .038, 3, DARK, .03, 10); wire([0, 3.3, 0], [-.85, 3.3, 0], -.16, 7, .022, DARK); lathe(-.85, 3.08, 0, [[.2, 0], [.15, .12], [.05, .2], [0, .22]], DARK, 16); lit(128, () => dot(-.85, 3.07, 0, .1, '#fff4e0', .6)); glowAt(-.85, 3, 0, 1.5); lamps.push({ id: 7, c: [T[0] - .85, 3, T[2]], u: [.12, 0, 0], w: [0, 0, .12] }); });
  wire([5.45, 8.6, -1.5], [7.75, 3.55, -.4], .5, 10, .012, DARK); wire([5.45, 5.6, -1.6], [7.75, 3.45, -.4], .35, 9, .012, DARK);
  // the bean cart that opens every Cairo morning
  at(-6.15, 0, 2.7, () => { for (const x of [-.55, .55]) for (const z of [-.36, .36]) at(x, .27, z, () => { lathe(0, -.03, 0, [[.23, 0], [.27, 0], [.27, .06], [.23, .06], [.23, 0]], DARK, 20); for (let i = 0; i < 6; i++) rod([0, 0, 0], [Math.cos(i * 1.047) * .24, 0, Math.sin(i * 1.047) * .24], .012, '#c9a35c', 4); cyl(0, -.04, 0, .05, .08, '#c9a35c', .05, 10); }, 0, Math.PI / 2);
    box(0, .42, 0, 1.5, .5, .72, '#a9543f', .02, .3); for (let i = 0; i < 6; i++) { box(-.6 + i * .24, .5, .366, .19, .34, .012, pick(['#e6cf9e', '#47807b', '#f3f2ef'], i), 0); at(-.6 + i * .24, .67, .376, () => box(-.0, -.05, 0, .1, .1, .008, pick(['#a9543f', '#e6cf9e', '#c9a35c'], i), 0), 0, 0, Math.PI / 4); } box(0, .92, 0, 1.62, .05, .84, '#c9a35c', .015, .3);
    lathe(-.42, .97, -.02, [[0, 0], [.2, .02], [.25, .16], [.2, .32], [.1, .42], [.11, .5], [.07, .5], [0, .5]], '#c9a35c', 20, true); for (let i = 0; i < 10; i++) at(.12 + i % 5 * .13, .985 + Math.floor(i / 5) * .03, .12, () => cyl(0, 0, 0, .09, .022, '#dcc39a', .09, 10)); for (let i = 0; i < 4; i++) cyl(.1 + i * .14, .97, -.24, .05, .09, pick(['#86a386', '#a9543f', WHITE, '#c9a35c'], i), .055, 10); at(0, .97, .44, () => { box(0, -.02, 0, .8, .4, .02, DARK, .008); picture(0, 0, .013, .76, .36, SCREENS.small(2), 129); });
    cyl(.62, .97, -.3, .02, 1.5, WHITE); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, b = a + Math.PI / 6, P = [Math.cos(a) * 1.05, 0, -Math.sin(a) * 1.05], Q = [Math.cos(b) * 1.05, 0, -Math.sin(b) * 1.05]; at(.25, 2.38, 0, () => { poly([P, Q, [0, .36, 0]], i % 2 ? '#f3f2ef' : '#a9543f'); poly([Q, P, [0, .33, 0]], '#dcd6cb'); poly([[P[0], -.12, P[2]], [Q[0], -.12, Q[2]], Q, P], i % 2 ? '#f3f2ef' : '#a9543f'); }); } lit(128, () => dot(.2, 2.18, .1, .055, '#ffe9c4')); glowAt(.2, 2.15, .15, .8); lamps.push({ id: 7, c: [T[0] + .2, 2.1, T[2] + .1], u: [.1, 0, 0], w: [0, 0, .1] }); });
  person(-6.2, 2.0, 0, 0, -.01); person(-5.05, 2.95, 1, -1.9, -.01); person(-5.25, 2.35, 0, -1.3, -.01);
  // a black and white Cairo taxi
  at(-5.75, .02, 5.4, () => { for (const x of [-1.05, 1.08]) for (const z of [-.68, .68]) at(x, .29, z, () => { cyl(0, -.1, 0, .29, .2, '#22292c', .29, 22); cyl(0, z > 0 ? .1 : -.12, 0, .17, .02, STEEL, .17, 16); cyl(0, z > 0 ? .115 : -.125, 0, .05, .015, DARK, .05, 10); }, 0, Math.PI / 2);
    box(0, .26, 0, 3.55, .42, 1.42, '#22292c', .09, .24); box(0, .62, 0, 3.4, .16, 1.38, '#f3f2ef', .06, .24); box(-.15, .76, 0, 1.72, .42, 1.18, '#3d555e', .07, .24); box(-.15, 1.16, 0, 1.5, .1, 1.2, '#f3f2ef', .045, .24); // glass, then the roof on its pillars
    for (const z of [-1, 1]) { for (const [x, t] of [[-.97, -.3], [-.16, 0], [.67, .3]]) at(x, .74, z * .575, () => box(0, 0, 0, .075, .45, .06, '#f3f2ef', .012), 0, 0, t); for (const x of [-.98, -.14, .66]) box(x, .3, z * .708, .012, .42, .008, '#4a585b', 0); for (const x of [-.3, .48]) box(x, .62, z * .705, .14, .025, .02, STEEL, 0); for (let i = 0; i < 14; i++) box(-1.62 + i * .25, .55, z * .714, .12, .06, .006, i % 2 ? '#f3f2ef' : '#22292c', 0); }
    for (const x of [-1.8, 1.8]) box(x, .3, 0, .1, .12, 1.46, STEEL, .03, .3); for (const z of [-.5, .5]) { lit(128, () => { at(1.775, .52, z, () => cyl(0, 0, 0, .1, .03, '#fff7ea', .1, 16), 0, 0, -Math.PI / 2); box(-1.775, .5, z, .02, .1, .2, '#c0503c', 0); }); glowAt(1.95, .52, z, .6, [1, .9, .7]); } for (let i = 0; i < 6; i++) box(1.78, .42 + i * .03, 0, .015, .012, .66, STEEL, 0); box(0, 1.26, 0, .5, .03, .2, DARK, .008); box(-.1, 1.29, 0, .56, .17, .16, '#e6cf9e', .02); for (const e of [1, -1]) at(-.1, 1.3, e * .083, () => picture(0, 0, 0, .5, .15, SCREENS.small(1), 129), e > 0 ? 0 : Math.PI); for (const [x, c] of [[-.7, '#a9543f'], [-.35, '#c7a987']]) box(x, 1.27, .32, .3, .2, .4, c, .02); box(.65, .92, .72, .1, .08, .1, '#22292c', .015); });
  // the pavement: bollards, a bench, a bin, plants, a side-street cafe
  for (const x of [-3.9, -2.7, -1.5, -.3, .9, 3.6, 4.8]) { cyl(x, -.02, 3.5, .06, .42, DARK, .05, 10); dot(x, .43, 3.5, .06, '#c9a35c'); }
  for (const x of [-1.15, .95]) at(x * .0 + (x < 0 ? -.25 : .35), 0, 2.32, () => {});
  at(4.35, 0, 2.95, () => { for (const x of [-.6, .6]) { box(x, 0, 0, .06, .42, .4, DARK, .01); box(x, .42, -.17, .05, .4, .05, DARK, .01); } for (let i = 0; i < 4; i++) box(0, .42, -.13 + i * .1, 1.5, .03, .08, WOOD, .008, .4); for (let i = 0; i < 3; i++) box(0, .55 + i * .1, -.2, 1.5, .07, .025, WOOD, .008, .4); }, Math.PI);
  at(5.6, 0, 2.6, () => { cyl(0, 0, 0, .17, .55, '#47807b', .19, 16); cyl(0, .55, 0, .2, .05, DARK, .2, 16); }); cat(2.35, 0, 2.55, -.6, '#c08f7b');
  for (const [x, z] of [[-.62, 2.3], [-.2, 2.3], [.22, 2.3]]) { box(x, -.02, z, .38, .34, .34, '#b5694f', .02); for (let k = 0; k < 7; k++) dot(x + (k % 3 - 1) * .11, .38 + k % 2 * .09, z + (k % 2 - .5) * .16, .115, pick(['#6f8f72', '#86a386', '#7f9a80'], k + Math.round(x * 9))); for (let k = 0; k < 3; k++) dot(x - .1 + k * .1, .52, z + .1, .032, pick(['#e6cf9e', '#c08f7b', WHITE], Math.round(x * 9) + 9)); }
  at(6.75, 0, 1.35, () => { cyl(0, 0, 0, .2, .025, DARK); cyl(0, .02, 0, .02, .62, DARK); cyl(0, .64, 0, .34, .035, '#c9a35c', .34, 24); cyl(-.1, .675, .06, .028, .08, '#a9543f', .032, 10); cyl(.12, .675, -.02, .028, .08, '#a9543f', .032, 10); chair(-.62, .1, 1.5, '#a9543f'); chair(.62, -.05, -1.5, '#a9543f'); }); person(7.0, .55, 0, -.4, -.01);
  at(5.7, .02, 4.4, () => { // delivery scooter
    for (const x of [-.5, .5]) at(x, .19, 0, () => { cyl(0, -.05, 0, .2, .1, '#22383d', .2, 22); cyl(0, -.055, 0, .1, .11, STEEL, .1, 16); }, 0, Math.PI / 2);
    box(-.05, .2, 0, .7, .1, .24, '#b5694f', .04); box(-.38, .28, 0, .5, .24, .26, '#b5694f', .08); box(-.32, .52, 0, .5, .08, .24, DARK, .035); at(.38, .2, 0, () => { box(0, 0, 0, .08, .68, .26, '#b5694f', .035); box(-.02, .68, 0, .06, .05, .5, DARK, .02); lit(128, () => box(.045, .48, 0, .03, .1, .12, '#fff4e0', .012)); glowAt(.12, .5, 0, .5); }, 0, 0, .22); box(-.62, .56, 0, .44, .42, .44, '#c9a35c', .03);
  }, .12);
  for (const [x, z, s, y] of [[-3.55, 2.35, .42, 0], [-3.15, 2.45, .3, 0]]) at(x, y, z, () => { box(0, 0, 0, s, s, s, '#c7a987', .015); box(0, s, 0, s, .004, .07, WHITE, 0); }, s);

  // ground that fades into the page background
  lit(64, () => { const n = 64, m = 46, c = [255, 255, 255], I = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) I.push(v([(i / n - .5) * 42, -.34, (j / m - .5) * 38 + 1], [0, 1, 0], c)); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; main.push(I[k], I[k + n + 1], I[k + n + 2], I[k], I[k + n + 2], I[k + 1]); } });

  const idx = main.slice(), draws = [{ name: '', pivot: [0, 0, 0], start: 0, count: main.length }];
  for (const p of parts) { draws.push({ name: p.name, pivot: p.pivot, start: idx.length, count: p.idx.length }); for (const i of p.idx) idx.push(i); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Uint8Array(col), uv: new Float32Array(uv), room: new Uint8Array(room), idx: new Uint32Array(idx), draws, lamps, glows };
}
