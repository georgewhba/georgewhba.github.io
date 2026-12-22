import { createView, STOPS } from './3d/view.js';

const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const hero = $('.hero'), end = $('.end'), stops = $$('.stop'), labels = $$('.labels button'), canvas = $('#scene');
const narrow = matchMedia('(max-width:860px)');

// ---- language
$('#lang').onclick = () => {
  const l = root.dataset.l === 'ar' ? 'en' : 'ar'; root.dataset.l = root.lang = l; root.dir = l === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.lang = l; } catch {} history.replaceState(null, '', '#' + l); title(); aim();
};
const title = () => { document.title = root.dataset.l === 'ar' ? 'جورج وهب الله، مطوّر برمجيات' : 'George Wahballah, full-stack developer'; }; title();

// ---- moving between projects
const goTo = i => stops[i].scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: narrow.matches ? 'start' : 'start' });
for (const b of $$('[data-to]')) b.onclick = () => goTo(+b.dataset.to);

// ---- the building
const MORNING = [207, 218, 216], NIGHT = [20, 48, 47], TINT = stops.map(e => e.dataset.c.split(' ').map(Number));
const map = $('.map'), mapLinks = $$('.map a'), notes = $('.notes'), mark = $('header .mark');
// Notes pinned to things in each room: x, y, z inside the room, then English and Arabic
const NOTES = [
  [[-.05, 1.2, .55, 'Several stores, one order', 'أكثر من متجر، طلب واحد'], [1.82, 1.75, -1.35, 'Every shelf is a vendor', 'كل رف تاجر']],
  [[.25, 1.5, .67, 'Thermal and A4 receipts', 'إيصال حراري وفاتورة A4'], [1.85, .95, -1.2, 'Repair tickets', 'تذاكر الصيانة'], [-2.12, .85, .6, 'Stock updates itself', 'المخزون يتحدّث تلقائياً']],
  [[-1.2, 1.95, -.4, 'Replies in two languages', 'يرد بلغتين'], [1.7, 1.55, -.35, 'A person can take over', 'موظف يستلم المحادثة'], [-2.35, 1.35, .7, 'The n8n flow', 'مسار n8n']],
  [[-.1, .72, -.1, 'Same sofa, new photo', 'نفس الكنبة، صورة جديدة'], [1.75, .72, 0, 'Another colour stays', 'اللون الآخر يبقى'], [-1.75, 2.2, -1.6, 'Copies and crops', 'نسخ وصور مقصوصة']],
  [[-.27, 1, .6, 'Steps in a fixed order', 'خطوات بترتيب ثابت'], [-2, 1.55, -1.3, 'Every change is logged', 'كل تغيير مسجّل'], [1.85, 1.35, -1.3, 'Followed by number', 'متابعة برقم مرجعي']],
  [[-.35, .92, .45, 'Reads passport photos', 'يقرأ صورة الجواز'], [1.65, 1, .55, 'Groups and instalments', 'مجموعات وأقساط'], [-2.35, 1.7, .1, 'From enquiry to travel', 'من الاستفسار إلى السفر']],
  [[-4.3, 11.55, -1.05, 'How messages used to travel', 'هكذا كانت الرسائل تسافر'], [3.7, 10.25, -.1, 'The bots live here', 'هنا تعيش البوتات']],
].map((l, i) => l.map(([x, y, z, en, ar]) => { const e = document.createElement('div'), b = document.createElement('b'); for (const [k, v] of [['en', en], ['ar', ar]]) b.append(Object.assign(document.createElement('span'), { lang: k, textContent: v })); e.append(b); notes.append(e); return { e, p: i < 6 ? [x + (i % 2 ? 2.6 : -2.6), y + Math.floor(i / 2) * 3 + .15, z] : [x, y, z] }; }));
let lit = calm ? 7 : 0; const ORDER = [6, 3, 0, 5, 2, 1, 4]; // the lights come on room by room
let view, scene = -2, hover = -1, tilt = [0, 0];
function current() { // -1 is the opening, 0-6 a project, 7 the closing, null when the building is covered
  const h = innerHeight, mid = h * (narrow.matches ? .42 : .5), at = e => { const r = e.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; };
  if (at(hero)) return -1; const i = stops.findIndex(at); if (i >= 0) return i;
  if (end.getBoundingClientRect().top < h) return 7;
  return stops.at(-1).getBoundingClientRect().bottom > 0 ? 6 : null;
}
function aim() {
  if (!view) return; const s = current(); if (s === null) { map.classList.remove('on'); return view.pause(); }
  // on a phone the building takes whatever room the opening text leaves
  const under = Math.min(.62, (hero.offsetTop + $('.say', hero).offsetTop + $('.say', hero).offsetHeight + 14) / innerHeight);
  scene = s; const m = narrow.matches, side = root.dir === 'rtl' ? -1 : 1, w = view.want;
  if (s >= 0 && s < 7) {
    Object.assign(w, STOPS[s], { yaw: .2 + tilt[0] * .1, pitch: .085 + tilt[1] * .04, day: s === 6 ? .22 : .92, ground: TINT[s], box: m ? [0, .5, .98, .46] : [(innerWidth <= 1100 ? .48 : .44) * side, 0, .54, .9] });
    for (let i = 0; i < 8; i++) w.lamps[i] = i === s ? 1 : s === 6 ? (i === 7 ? 1.4 : .75) : .12;
  } else {
    const n = s === 7; // it opens in the evening with the lights on and closes in the morning
    Object.assign(w, { at: m ? [.1, 6.1, 0] : [.3, 6, 0], w: m ? 15 : 17, h: 15, yaw: (m ? .42 : .5) + tilt[0] * .16, pitch: .15 + tilt[1] * .05, day: n ? 1 : .2, ground: n ? MORNING : NIGHT, box: m ? (n ? [0, .32, 1, .62] : [0, -under, 1, (1 - under) * .97]) : [.41 * side, 0, .62, .95] });
    for (let i = 0; i < 8; i++) w.lamps[i] = n ? .3 : i === 7 ? (lit ? 1.5 : .1) : ORDER.indexOf(i) >= lit ? 0 : hover < 0 ? 1 : i === hover ? 1.35 : .5;
  }
  const inside = s >= 0 && s < 7; map.classList.toggle('on', inside); notes.classList.toggle('dusk', s === 6);
  mapLinks.forEach(a => a.classList.contains('r' + s) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  $$('path', mark).forEach(p => p.style.fill = p.classList.contains('r' + (hover >= 0 ? hover : 3)) ? 'var(--lamp)' : '');
  NOTES.forEach((l, i) => l.forEach(n => i !== s && n.e.classList.remove('in')));
  view.play();
}
function place(v) { // keep each name on its own room
  if (scene >= 0 && scene < 7) {
    const r = stops[scene].getBoundingClientRect(), m = narrow.matches, there = Math.hypot(...v.want.at.map((k, i) => k - v.now.at[i])) < .5 && Math.abs(v.want.w - v.now.w) < 1.5;
    const top = m ? $('.say', stops[scene]).getBoundingClientRect().top : innerHeight;
    NOTES[scene].forEach((n, i) => { const p = v.project(n.p); n.e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; const b = n.e.firstChild, half = b.offsetWidth / 2 + 8, x0 = m || root.dir === 'rtl' ? 0 : innerWidth * .43, x1 = m || root.dir !== 'rtl' ? innerWidth : innerWidth * .57; b.style.left = `${Math.min(Math.max(p[0], x0 + half), x1 - half) - p[0]}px`; n.e.classList.toggle('in', there && (!m || i < 2) && p[1] < top - 6 && p[1] > 60 && (m || r.bottom > innerHeight * .55)); });
  }
  if (scene !== -1) return; const y = -hero.getBoundingClientRect().top;
  labels.forEach((b, i) => { const p = v.project(i === 6 ? [3.7, 9.3, 2] : [i % 2 ? 2.6 : -2.6, Math.floor(i / 2) * 3 + .06, 2]); b.style.transform = `translate(${p[0].toFixed(1)}px,${(p[1] + y).toFixed(1)}px) translate(-50%,-50%)`; b.classList.toggle('on', i === hover); });
}
try {
  view = await createView(canvas, { still: calm, onframe: place });
  aim(); view.jump(); root.classList.add('ready');
  if (!calm) for (let i = 1; i < 8; i++) setTimeout(() => { lit = i; aim(); }, 350 + i * 210);
  addEventListener('scroll', aim, { passive: true }); addEventListener('resize', aim); narrow.onchange = aim;
  document.addEventListener('visibilitychange', () => document.hidden ? view.pause() : aim());
  if (matchMedia('(hover:hover)').matches) {
    addEventListener('pointermove', e => {
      tilt = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; const over = e.target.closest?.('a,button,.say>*');
      hover = scene === -1 ? (e.target.dataset?.to || e.target.closest?.('.labels button') ? +(e.target.closest('[data-to]').dataset.to) : over ? -1 : view.pick(e.clientX, e.clientY)) : -1;
      document.body.style.cursor = hover >= 0 ? 'pointer' : ''; aim();
    }, { passive: true });
  }
  addEventListener('click', e => { if (scene !== -1 || e.target.closest('a,button,dialog,.say>*')) return; const i = view.pick(e.clientX, e.clientY); if (i >= 0) goTo(i); });
} catch (e) { root.classList.add('flat'); console.info('Showing the still picture instead of the 3D view:', e.message); }

// ---- project screens
const box = $('#viewer'), strip = $('.strip'), count = $('#count'); let index = 0;
const show = (i, smooth) => { const all = $$('img', strip); index = (i + all.length) % all.length; all[index].scrollIntoView({ behavior: smooth && !calm ? 'smooth' : 'auto', block: 'nearest', inline: 'center' }); };
for (const b of $$('.thumbs button')) b.onclick = () => {
  const n = +b.dataset.n, name = $(`h2[lang=${root.dataset.l}]`, b.closest('.stop')).textContent;
  strip.replaceChildren(...Array.from({ length: n }, (_, i) => Object.assign(new Image(), { src: `shots/${b.dataset.set}-${i}.webp`, alt: `${name} ${i + 1}` })));
  box.showModal(); index = +b.dataset.i; count.textContent = `${index + 1} / ${n}`; show(index); for (const g of $$('[data-go]')) g.hidden = n < 2;
};
strip.onscroll = () => { const n = strip.children.length; index = Math.round(Math.abs(strip.scrollLeft) / strip.clientWidth); count.textContent = `${index + 1} / ${n}`; };
for (const g of $$('[data-go]')) g.onclick = () => show(index + +g.dataset.go, true);
$('[data-close]').onclick = () => box.close();
box.onclick = e => { if (e.target === box) box.close(); };
box.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); show(index + d * (root.dir === 'rtl' ? -1 : 1), true); } };
