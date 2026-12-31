// 不需要安裝任何套件：node test/check.mjs。每個範例開一個程序同時跑；只查一個範例：node test/check.mjs split42
// 用內建範例產生板子，檢查：走線間距、每顆軸的 ①② 有沒有接對線、定位板、底殼、腳座的網格是否封閉、底面鏤空是不是 48%、接口的三條銅線有沒有碰到別人、Pico 的針腳有沒有蓋好、穩固度夠不夠、軌跡球模塊裝不裝得起來、index.html 是否由目前的原始碼產生
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const earcut = require('../vendor/earcut.min.js'), Clipper = require('../vendor/clipper.min.js');
const K = new Function('earcut', 'ClipperLib', ['core', 'tilt', 'kle', 'solid', 'form', 'case', 'ball', 'strength', 'engine'].map(n => read(`src/${n}.js`)).join('') + ';return { kleImport, build, buildPair, check, mirrorPos, fitForm, plateShape, platePrism, planCase, caseShape, lugPrint, podSolid, beadsOf, wallAt, wireZ, firmSteps, ptSeg, pack, overlaps, PRESETS }')(earcut, Clipper);

// Choc V2 焊盤座標，取自 kiswitch 的 SW_Kailh_Choc_V2_1.00u.kicad_mod，刻意不用 src/ 裡的常數
const PAD = [[0, -5.9], [5, -3.8]], ccw = ([x, y]) => [y, -x];
const gap = (c, hx, hy, a, b) => { let m = 99; const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .05)); for (let i = 0; i <= n; i++) m = Math.min(m, Math.hypot(Math.max(0, Math.abs(a[0] + (b[0] - a[0]) * i / n - c[0]) - hx), Math.max(0, Math.abs(a[1] + (b[1] - a[1]) * i / n - c[1]) - hy))); return m; };
function pins(m) {
  let bad = 0; const [hx, hy] = m.mir ? [.4, .15] : [.15, .4], all = [...m.nets, ...(m.bank ? [] : m.diodes)];
  for (const k of m.keys) {
    const t = -(k.sa || 0) * Math.PI / 180, wires = !k.a ? all : all.map(n => ({ id: n.id, pts: n.pts.map(([x, y]) => [k.X + (x - k.X) * Math.cos(t) - (y - k.Y) * Math.sin(t), k.Y + (x - k.X) * Math.sin(t) + (y - k.Y) * Math.cos(t)]) })); // 轉過的軸：把線轉回軸自己的方向來比
    if (k.a && Math.abs(Math.round((k.sa - k.a) / 90) * 90 - (k.sa - k.a)) > .01) bad++; // 軸只能跟著方孔轉 90 度的倍數
    const on = PAD.map(p => { const [x, y] = m.mir ? p : ccw(p); return wires.map(n => { let g = 99; for (let i = 1; i < n.pts.length; i++) g = Math.min(g, gap([k.X + x, k.Y + y], hx, hy, n.pts[i - 1], n.pts[i])); return [n.id, g]; }).sort((a, b) => a[1] - b[1])[0]; });
    if (on[0][0] === on[1][0] || on.some(o => o[1] > m.d / 2 + .05)) bad++;
  }
  return bad;
}
function closed(tri) { // 每條邊都要剛好有一條反方向的邊
  const id = new Map(), at = p => { const s = p.map(v => Math.round(v * 1e4)).join(); if (!id.has(s)) id.set(s, id.size); return id.get(s); }, e = new Map();
  for (const t of tri) { const v = t.map(at); for (let i = 0; i < 3; i++) { const a = v[i], b = v[(i + 1) % 3]; if (a === b) continue; const k = a < b ? a + '_' + b : b + '_' + a; e.set(k, (e.get(k) || 0) + (a < b ? 1 : -1)); } }
  return [...e.values()].every(v => v === 0);
}
// 接口的三條銅線：彼此的間距、離焊點和螺絲的距離，用折線逐段量，不用 src/ 的格線
function linkOk(m, split) {
  if (!split) return ''; if (!m.lw || m.lw.length !== 3) return '找不到走法'; const near = (P, Q) => { let g = 99; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .2)); for (let k = 0; k <= n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; for (let j = 1; j < Q.length; j++) g = Math.min(g, K.ptSeg(p, Q[j - 1], Q[j])); } } return g; }, run = m.lw.map(w => w.pts.slice(2)), dot = p => [p, p];
  for (let i = 0; i < 3; i++) { for (let j = 0; j < i; j++) if (near(run[i], run[j]) < m.d + .3) return `${m.lw[i].id} 和 ${m.lw[j].id} 太近`; for (const q of m.joints) if (!q.mcu && near(run[i], dot([q.x, q.y])) < m.d / 2 + 1) return `${m.lw[i].id} 離焊點太近`; for (const q of m.cut) if (q.screw && near(run[i], dot([q.x, q.y])) < m.d / 2 + 2.4) return `${m.lw[i].id} 碰到螺絲柱`;
    const u = m.mcu, up = u.usb === 'up' || u.usb === 'down'; for (const a of [-5.7, 5.7]) for (const b of [-23.5, 23.5]) if (near(run[i], dot([u.x + u.w / 2 + (up ? a : b), u.y + u.h / 2 + (up ? b : a)])) < m.d / 2 + 2.3) return `${m.lw[i].id} 碰到 Pico 的螺帽`; for (const q of m.joints) if (q.mcu && near(run[i], dot([q.x, q.y])) < m.d / 2 + .9) return `${m.lw[i].id} 碰到別的排針`; }
  return '';
}
// Pico 的固定：直接量三角網格某一點哪幾段高度是實心的。腳位和孔位取自 Pico 規格書，不用 src/ 裡的常數
const solidAt = (tri, x, y) => { x += 1.7e-5; y += 2.3e-5; const z = []; for (const [a, b, c] of tri) { const d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-12) continue; const u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / d, v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / d, w = 1 - u - v; if (u >= 0 && v >= 0 && w >= 0) z.push(u * a[2] + v * b[2] + w * c[2]); } return z.sort((p, q) => p - q); };
function picoOk(m, plate, floor) {
  const u = m.mcu, cx = u.x + u.w / 2, cy = u.y + u.h / 2, at = (a, b) => ({ up: [cx + a, cy + b], down: [cx - a, cy - b], left: [cx + b, cy - a], right: [cx - b, cy + a] })[u.usb], box = [cx - 28, cy - 28, cx + 28, cy + 28], near = (T, f) => T.filter(t => { const x = t.map(p => f(p)[0]), y = t.map(p => f(p)[1]); return Math.max(...x) > box[0] && Math.min(...x) < box[2] && Math.max(...y) > box[1] && Math.min(...y) < box[3]; });
  const P = near(plate, p => [m.W - p[0], m.H - p[1]]), C = floor && near(floor, p => [m.cas.flip ? m.W - p[0] : p[0], p[1]]), hit = (a, b) => { const [x, y] = at(a, b); return solidAt(P, m.W - x, m.H - y); }, under = (a, b) => { const [x, y] = at(a, b); return solidAt(C, m.cas.flip ? m.W - x : x, y); };
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) for (const [p, q] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) { const a = s * 8.89 + p, b = i * 2.54 - 24.13 + q, z = hit(a, b); if (z.length !== 2 || z[0] > .02 || Math.abs(z[1] - 1.4) > .02) return `腳位 ${s < 0 ? i + 1 : 40 - i} 沒有蓋好`; if (C && !under(a, b).length) return `腳位 ${s < 0 ? i + 1 : 40 - i} 底下有洞`; }
  for (const a of [-5.7, 5.7]) for (const b of [-23.5, 23.5]) { if (hit(a, b).length) return '螺絲孔沒有打通'; let n = 0; for (let k = 0; k < 24; k++) if (hit(a + 1.6 * Math.cos(k * Math.PI / 12), b + 1.6 * Math.sin(k * Math.PI / 12)).length) n++; if (n < 16) return '螺絲頭壓不住'; }
  for (const [a, b] of [[0, 0], [6, 19], [-6, 19], [6, -15], [-6, -15], [3.9, -22], [-3.9, -22], [0, -26.4]]) if (hit(a, b).length) return '窗口沒有打通'; return '';
}
// 支撐柱要站在底面上，不能整根懸在洞的上面。s 是 plateShape 的結果，要在它算完之後馬上檢查
function hanging(m, s) {
  const c = m.cas, inside = (x, y, r) => { let v = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) v = !v; return v; };
  return s.posts.filter(q => { const xs = q.ring ? q.ring.map(p => p[0]) : q.r ? [q.x - q.r, q.x + q.r] : [q.x, q.x + q.w], ys = q.ring ? q.ring.map(p => p[1]) : q.r ? [q.y - q.r, q.y + q.r] : [q.y, q.y + q.h], x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0; let on = 0, n = 0; for (let i = .5; i < 6; i++) for (let j = .5; j < 6; j++) { const x = x0 + w * i / 6, y = y0 + h * j / 6; n++; if (!c.floor.holes.some(r => inside(c.flip ? m.W - x : x, y, r))) on++; } return on < .8 * n; }).length;
}
// 軌跡球模塊：用尺寸直接戳三角網格，看該空的地方空不空、該有肉的地方有沒有肉。高度多加 0.037，才不會剛好戳在兩層的交界。感測器的尺寸取自 PMW3360 資料表和模塊板的商品頁，不用 src/ 裡的常數
function podOk(m) {
  const c = m.cas, t = c && c.tb; if (!t) return '找不到放的地方'; const T = K.podSolid(c).tri, { e, R, zc, i } = t, S = Math.hypot, at = (a, b) => [e.cx + e.u[0] * a + e.n[0] * b, e.cy + e.u[1] * a + e.n[1] * b], cache = new Map(), full = (x, y, z) => { const k = x.toFixed(4) + '_' + y.toFixed(4); if (!cache.has(k)) cache.set(k, solidAt(T, x, y)); return cache.get(k).filter(v => v < z + .037).length % 2 === 1; }, any = (pts, zs) => pts.some(p => zs.some(z => full(...p, z))), disc = (a, b, r) => [at(a, b), ...Array.from({ length: 12 }, (_, k) => at(a + r * Math.cos(k * Math.PI / 6), b + r * Math.sin(k * Math.PI / 6)))], zs = (a, b, n = 6) => Array.from({ length: n }, (_, k) => a + (b - a) * (k + .5) / n);
  if (!closed(T)) return '網格沒有封閉'; if (T.some(q => q.some(p => S(p[0] - e.cx, p[1] - e.cy, p[2] - zc) < R + .4))) return '球會卡到杯子'; if (Math.max(...T.map(q => Math.max(q[0][2], q[1][2], q[2][2]))) > c.D + .01) return '比殼底還低';
  for (const b of K.beadsOf(t)) { const h = S(b.p[0] - e.cx, b.p[1] - e.cy, b.p[2] - zc); if (Math.abs(h - R - 1.5) > .01) return '陶瓷珠沒有碰到球'; const go = r => [e.cx + b.d[0] * r, e.cy + b.d[1] * r, zc + b.d[2] * r]; if (full(...go(R + 1.5)) || full(...go(R + 2.8)) || !full(...go(R + 3.5))) return '陶瓷珠的孔不對'; }
  const lens = zc + R + 2.4, face = zc + R + 5.8, low = zc + R + 11.65, grid = (w, h) => [-1, -.5, 0, .5, 1].flatMap(a => [-1, -.5, 0, .5, 1].map(b => at(a * w, b * h))); if (low > c.D) return '感測器板太低'; if (any(grid(10.5, 14), zs(face, low))) return '感測器板放不進去'; if (any(grid(6.5, 8.5), zs(lens, face, 4))) return '鏡頭放不進去'; if (any(disc(0, 0, 8), zs(zc + R + .7, lens, 4))) return '鏡頭被擋住';
  for (const k of [-12, 12]) { if (any([at(0, k)], zs(face - 4, face, 3))) return '感測器板的螺絲孔沒有開'; if (!disc(0, k, 1.9).filter(p => full(...p, face - .5)).length) return '感測器板的螺絲沒有地方鎖'; }
  if (i >= 0) { const f = 12 - e.far; if (any(disc(0, f, 3), zs(zc - R, c.D, 24)) || any(disc(0, f, 5), zs(c.D - 5, c.D, 3)) || any(disc(0, f, 5.8), zs(c.D - 17, c.D - 12.1, 3))) return 'M6 調整腳穿不過去'; }
  for (const b of e.bolts) { const w = K.wallAt(b), P = (a, n, z) => [...w.loc(a, -3 - n), z]; for (let n = 5; n < 60; n += 4) for (const [a, z] of [[0, 0], [2.8, 0], [-2.8, 0], [0, 2.8], [0, -2.8]]) if (full(...P(a, n, c.zs + z))) return 'M3 螺絲刀伸不進去'; let hold = 0; for (let k = 0; k < 12; k++) if (full(...P(2.4 * Math.cos(k * Math.PI / 6 + .1), 2.5, c.zs + 2.4 * Math.sin(k * Math.PI / 6 + .1)))) hold++; if (hold < 9) return 'M3 螺絲頭壓不住'; }
  const inO = (x, y) => { let v = false; for (let a = 0, b = c.O.length - 1; a < c.O.length; b = a++) if ((c.O[a][1] > y) !== (c.O[b][1] > y) && x < (c.O[b][0] - c.O[a][0]) * (y - c.O[a][1]) / (c.O[b][1] - c.O[a][1]) + c.O[a][0]) v = !v; return v; }; if (T.some(q => inO(q[0][0], q[0][1]))) return '卡進底殼';
  const q = K.caseShape(m, K.plateShape(m, 14, m.mcu.usb)), [x, y] = K.wallAt({ ...e.p, u: e.u, n: e.n }).loc(0, -1.5), W = q.parts.find(p => p.n === 'wall').tri; if (!q.parts.every(p => closed(p.tri))) return '底殼沒有封閉'; if (solidAt(W, x, y).filter(v => v < K.wireZ(c)).length % 2) return '穿線孔沒有開'; return '';
}
// 有轉過的鍵的配列：拇指鍵排成弧線、左右各斜 10 度的一體式、直的 2u 鍵加兩顆斜的鍵
const turnAt = (k, a, cx, cy, dx = 0) => { const t = a * Math.PI / 180, x = k.x + k.w / 2 - cx, y = k.y + .5 - cy; return { ...k, x: cx + x * Math.cos(t) - y * Math.sin(t) - k.w / 2 + dx, y: cy + x * Math.sin(t) + y * Math.cos(t) - .5, a: +((k.a || 0) + a).toFixed(3) }; };
const TILT = {
  arc42: [0, () => { const ks = K.PRESETS.split42[1](), up = ks.filter(k => k.y <= 3), arc = (l, s, px) => l.map((k, i) => { const a = 14.5 * i, t = a * Math.PI / 180; return { ...k, x: px + s * 4.6 * Math.sin(t) - .5, y: 8.05 - 4.6 * Math.cos(t), w: 1, a: s * a }; }); const T = ks.filter(k => k.y > 3); return [...up, ...arc(T.filter(k => !k.h), 1, 3.6), ...arc(T.filter(k => k.h).reverse(), -1, 9.4)]; }],
  wing48: [0, () => K.PRESETS.ortho[1]().map(k => k.x < 6 ? turnAt(k, 10, 6, 2) : turnAt(k, -10, 6, 2, 1.2))],
  tall42: [0, () => K.PRESETS.split42[1]().map(k => { const s = k.h ? -1 : 1; return k.y < 3.1 ? k : k.l === 'Sp' || k.l === 'Ent' ? { ...k, w: 2, a: 90, x: k.x - .5 + s * .2, y: k.y + .75 } : k.l === 'Lo' || k.l === 'Hi' ? { ...k, a: s * 20, y: k.y + .3 } : { ...k, x: k.x - s * .2, y: k.y + .3 }; })],
};
const LAY = { ...K.PRESETS, ...TILT }, only = process.argv[2]; let boards = 0, keys = 0, cases = 0, pods = 0, fail = 0;
const WAYS = [{ side: 'right', pos: 0, bs: 'top' }, { side: 'right', pos: 0 }, { side: 'top', pos: .5, bs: 'top' }];
if (only && !LAY[only]) { console.log('沒有這個範例：', only, '。可用：', Object.keys(LAY).join()); process.exit(1); }
if (only) for (const name of [only]) for (const w of WAYS) {
  const ks = LAY[name][1]().map((k, i) => ({ ...k, id: i })), split = ks.some(k => k.h), o = { board: 'pico', dio: split || w.bs ? 'bank' : 'key', usb: 'up', d: .8, ...w };
  const ms = split ? K.buildPair(ks.filter(k => !k.h), ks.filter(k => k.h), { ...o, serial: true }, { ...o, serial: true, ...K.mirrorPos({ usb: 'up', ...w }) }) : [K.build(ks, o)];
  if (ms.some(m => m.errors.length)) { console.log('失敗', name, JSON.stringify(w), ms.flatMap(m => m.errors).join()); fail++; continue; }
  K.fitForm(ms, { fit: 1, bio: w.bs === 'top' });
  for (const m of ms) {
    boards++; keys += m.keys.length; const wire = K.check(m).ok, pin = pins(m), tri = K.platePrism(K.plateShape(m, 14, m.mcu.usb)), mesh = closed(tri), hold = picoOk(m, tri);
    if (!wire || pin || !mesh || hold) { fail++; console.log('失敗', name, m.mir ? '右半' : '左半或一體', JSON.stringify(w), { 走線: wire, 接錯的軸: pin, 網格封閉: mesh, 主控固定: hold || '合格' }); }
  }
  for (const link of split ? ['m8', 'gx'] : ['m8']) { // 底殼：分離式的每塊板兩種接口各做一次
    K.planCase(ms, { on: 1, link, side: 'back' });
    for (const m of ms) {
      cases++; const c = m.cas, s = K.plateShape(m, 14, m.mcu.usb), hang = c ? hanging(m, s) : 0, q = c && K.caseShape(m, s), top = K.platePrism(K.plateShape(m, 14, m.mcu.usb)), mesh = !!q && q.parts.every(p => closed(p.tri)) && q.lugs.every(l => closed(l.tri)) && closed(top), hold = q ? picoOk(m, top, q.parts[0].tri) : '', parts = !!c && c.pads.length + c.flat.length >= 4 && c.ears.length === (split ? 2 : 0) && !!c.link === split, open = c ? c.floor.open : 0, wires = linkOk(m, split);
      if (!mesh || !parts || Math.abs(open - .48) > .012 || wires || hang || hold) { fail++; console.log('失敗：底殼', name, link, m.mir ? '右半' : '左半或一體', JSON.stringify(w), { 網格封閉: mesh, 腳座和接口: parts, 底面鏤空: +open.toFixed(3), 接口銅線: wires || '合格', 主控固定: hold || '合格', 懸空的支撐柱: hang }); }
    }
  }
  // 軌跡球模塊：每個能裝的位置都檢查，兩種球輪流
  for (let at = 0, n = 1; at < n; at++) { const d = [34, 25][(at + WAYS.indexOf(w)) % 2], half = split ? (at + 1) % 2 : 0; K.planCase(ms, { on: 1, link: WAYS.indexOf(w) % 2 ? 'gx' : 'm8', side: 'back', tb: { half, d, at } }); const c = ms[half].cas; n = c.tbs ? c.tbs.length : 0; const bad = podOk(ms[half]); pods++; if (bad) { fail++; console.log('失敗：軌跡球', name, JSON.stringify(w), d, c.tbs.map(q => q.t)[at] || '', bad); } }
  if (w === WAYS[0]) { // 穩固度：太軟會自動補強，內建範例補強後都要合格
    const it = K.firmSteps((level, aid) => { K.planCase(ms, { on: 1, link: 'm8', side: 'back', level, aid }); return ms; }, m => K.plateShape(m, 14)); let r; do r = it.next(); while (!r.done);
    const hang = ms.some(m => hanging(m, K.plateShape(m, 14))); if (!r.value || r.value.bad || hang) { fail++; console.log(hang ? '失敗：支撐柱懸空' : '失敗：太軟', name, r.value && r.value.mm); } else console.log(`${name}：最軟的鍵按 3 公斤下沉 ${r.value.mm.toFixed(2)} mm，補強 ${r.value.level} 級`);
  }
}
else { // 大的範例先跑
  const todo = Object.keys(LAY).sort((a, b) => LAY[b][1]().length - LAY[a][1]().length), run = n => new Promise(r => { let out = ''; const p = spawn(process.execPath, [fileURLToPath(import.meta.url), n], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => out += d); p.on('close', code => { const m = /^(\d+) 塊板，(\d+) 顆軸，(\d+) 個底殼，(\d+) 個軌跡球模塊，(\d+) 項失敗$/m.exec(out); if (m) { boards += +m[1]; keys += +m[2]; cases += +m[3]; pods += +m[4]; fail += +m[5]; } if (!m || code) { if (!m) fail++; console.log(out.trim() || '失敗：' + n + ' 沒有跑完'); } r(); }); });
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, availableParallelism())) }, async () => { while (todo.length) await run(todo.shift()); }));
}
if (!only) { // 左右兩半各有自己的座標，可以重疊。韌體的鍵位圖把兩半畫在一起，不能疊到
  const ks = K.PRESETS.split42[1]().map((k, i) => ({ ...k, id: i })), L = ks.filter(k => !k.h).map(k => ({ ...k, x: k.x * 1.5 })), R = ks.filter(k => k.h), o = { board: 'pico', dio: 'bank', side: 'right', pos: 0, usb: 'up', d: .8, serial: true };
  const files = K.pack([K.build(L, o), K.build(R, { ...o, ...K.mirrorPos({ usb: 'up', side: 'right', pos: 0 }) })], 'custom_kb', { board: 'pico', ball: true }), map = JSON.parse(Object.entries(files).find(([n]) => n.endsWith('/keyboard.json'))[1]).layouts.LAYOUT.layout.map(k => ({ w: 1, ...k }));
  if (!K.overlaps([...L, ...R]).length || K.overlaps(map).length || map.length !== ks.length) { fail++; console.log('失敗：韌體的鍵位圖左右重疊'); }
}
if (!only) { // 匯入 KLE：寬度、斜的鍵、分離式、看不懂的文字
  const one = K.kleImport('["Esc","Q",{w:1.5},"W"],\n[{y:0.5},"!\\n1",{h:2},"Enter"]'), at = l => one.keys.find(k => k.l === l);
  const half = x => `[{r:0,rx:${x},ry:0,y:0},"A","B","C"],[{y:0},"D","E","F"],[{r:${x ? -20 : 20},rx:${x + 1.5},ry:4,y:-0.5,x:-0.5},"Space"]`, two = K.kleImport(`${half(0)},${half(9)}`);
  const bad = ['', 'https://example.com/', '[["A"'].filter(t => { try { K.kleImport(t); return true; } catch { return false; } });
  const ok = one.keys.length === 5 && !one.split && at('Q').x === 1 && at('W').w === 1.5 && at('1').y === 1.5 && at('Enter').w === 2 && at('Enter').a === 90 && one.info.turned === 1 && two.split && two.keys.length === 14 && two.keys.filter(k => k.h).length === 7 && two.info.turned === 2 && two.keys.filter(k => k.l === 'Space').map(k => k.a).sort().join() === '-20,20' && !K.overlaps(two.keys.map((k, i) => ({ ...k, id: i }))).length && !bad.length;
  if (!ok) { fail++; console.log('失敗：匯入 KLE', JSON.stringify({ one, two, bad })); }
}
const page = read('index.html'), stale = ['core', 'tilt', 'kle', 'solid', 'form', 'case', 'ball', 'strength', 'engine', 'view3d', 'page.ui'].filter(n => !page.includes(read(`src/${n}.js`)));
if (stale.length && !only) { fail++; console.log('失敗：index.html 不是最新，請執行 node build.mjs。不一致的檔案：', stale.join()); }
console.log(`${boards} 塊板，${keys} 顆軸，${cases} 個底殼，${pods} 個軌跡球模塊，${fail} 項失敗`); process.exit(fail ? 1 : 0);
