// Builds the mesh off the main thread so the page never stutters while it loads.
import { build } from './scene.js';
const m = build();
postMessage(m, [m.pos, m.nor, m.col, m.uv, m.room, m.idx].map(a => a.buffer));
