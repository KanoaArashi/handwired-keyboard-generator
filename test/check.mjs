// 不需要安裝任何套件：node test/check.mjs。每個範例開一個程序同時跑；只查一個範例：node test/check.mjs split42
// 用內建範例產生板子，檢查：走線間距、每顆軸的 ①② 有沒有接對線、定位板、底殼、腳座的網格是否封閉、底面鏤空是不是 48%、接口的三條銅線有沒有碰到別人、Pico 的針腳有沒有蓋好、穩固度夠不夠、外殼有沒有超過 15 mm、航插裝不裝得進去、index.html 是否由目前的原始碼產生
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const earcut = require('../vendor/earcut.min.js'), Clipper = require('../vendor/clipper.min.js');
const K = new Function('earcut', 'ClipperLib', ['core', 'tilt', 'kle', 'solid', 'form', 'case', 'strength', 'engine'].map(n => read(`src/${n}.js`)).join('') + ';return { kleImport, build, buildPair, check, mirrorPos, fitForm, plateShape, platePrism, planCase, caseShape, lugPrint, wallAt, firmSteps, ptSeg, pack, overlaps, PRESETS }')(earcut, Clipper);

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
// 航插：外殼最多 15 mm 高，插座的本體、螺帽要放得進去，不碰到銅線，焊點從正面看不到。插座的尺寸取自型錄，不用 src/ 裡的常數。[螺帽對角一半, 本體半徑, 焊杯排成的圓的半徑]
// M8 螺帽對邊 10 mm，平的兩邊靠著槽壁。從底下滑進去的整段路都要空
const hexNut = (zc, hit) => { for (const n of [.3, 1.2, 2.3]) for (let t = -4.95; t <= 4.96; t += 1.1) for (const s of [-1, 0, 1]) if (hit(t, n, zc + s * (5.72 - Math.abs(t) / Math.sqrt(3)))) return true; return false; };
// 照 M8 原廠圖：站在殼內往外看，4 號腳轉到上面時 1 號在左、3 號在右，離中心都是 1.78 mm。插座只能整顆轉。左右兩半的 1、3、4 號都要是供電、GND、資料，直通線才不會接錯
function contacts(m, loc) {
  const c = m.cas, f = p => [c.flip ? m.W - p[0] : p[0], p[1]], o = f(loc(0, 0)), i = f(loc(0, 1)), e = [i[0] - o[0], i[1] - o[1]], q = Object.fromEntries(m.lw.map(w => [w.slot, w])), at = n => { const p = q[n].p3[0]; return Math.atan2(c.zc - p[2], (p[0] - o[0]) * e[1] - (p[1] - o[1]) * e[0]) * 180 / Math.PI; }, far = n => { const p = q[n].p3[0]; return Math.hypot(c.zc - p[2], (p[0] - o[0]) * e[1] - (p[1] - o[1]) * e[0]); }, by = (a, b) => (at(a) - at(b) + 720) % 360;
  if (!q[1] || !q[3] || !q[4] || q[1].pin !== 39 || q[3].pin !== 38 || q[4].pin !== 6) return '腳號和訊號對不起來';
  if ([1, 3, 4].some(n => Math.abs(far(n) - 1.78) > .02) || Math.abs(by(1, 4) - 90) > 1 || Math.abs(by(4, 3) - 90) > 1) return '焊腳的位置和原廠圖不同';
  for (const [a, b] of [[1, 3], [1, 4], [3, 4]]) { let g = 99; for (const p of q[a].p3.slice(1)) for (let k = 1; k < q[b].p3.length; k++) { const [u, v] = [q[b].p3[k - 1], q[b].p3[k]], d = v.map((t, j) => t - u[j]), l = d.reduce((s, t) => s + t * t, 0), t = l ? Math.max(0, Math.min(1, d.reduce((s, t, j) => s + t * (p[j] - u[j]), 0) / l)) : 0; g = Math.min(g, Math.hypot(...d.map((t2, j) => u[j] + t2 * t - p[j]))); } if (g < m.d + .2) return `${a} 號和 ${b} 號的銅線在接口旁邊太近：${g.toFixed(2)}`; }
  return '';
}
function plugOk(m, plate, floor) {
  const c = m.cas; if (c.D > 15.001) return `外殼高 ${c.D}`; if (!c.link) return ''; const gx = c.kind === 'gx', [nut, body, cups] = gx ? [8.6, 5.9, 3.5] : [5.77, 4, 2.4], out = gx ? 3 : 0, { loc } = K.wallAt(c.link), P = (t, n) => { const [x, y] = loc(t, n); return [c.flip ? m.W - x : x, y]; };
  const cache = [new Map(), new Map()], full = (k, t, n, z) => { const key = t.toFixed(3) + '_' + n.toFixed(3); if (!cache[k].has(key)) { const [x, y] = k ? loc(t, n) : P(t, n); cache[k].set(key, k ? solidAt(floor, x, y) : solidAt(plate, m.W - x, m.H - y)); } return cache[k].get(key).filter(v => v < z + .017).length % 2 === 1; }, cyl = (r, a, b, f) => { for (let n = a; n <= b; n += (b - a) / 4) for (const q of [r, r * .6]) for (let i = 0; i < 24; i++) { const h = i * Math.PI / 12, v = f(q * Math.cos(h), n, c.zc + q * Math.sin(h)); if (v) return true; } };
  const hit = (t, n, z) => full(0, t, n, z) || (z < 15 && n > -3 && full(1, t, n, z)); if (gx ? cyl(7.9, .2 - out, 2.9 - out, hit) : hexNut(c.zc, hit)) return '螺帽放不進去'; if (!gx && ![-5.5, 5.5].every(t => full(0, t, 1.4, c.zc))) return '六角槽卡不住螺帽'; if (!gx && contacts(m, loc)) return contacts(m, loc); if (cyl(body, -3 - out, 5.9, hit)) return '插座本體放不進去'; if (c.zc + nut > 16.9) return '螺帽會碰到桌面';
  let hold = 0; for (let i = 0; i < 24; i++) if (full(0, (body + 1.1) * Math.cos(i * Math.PI / 12), -1.5 - out, c.zc + (body + 1.1) * Math.sin(i * Math.PI / 12))) hold++; if (hold < 15) return '立板夾不住插座';
  for (let t = -cups; t <= cups; t += cups / 3) for (let n = 6.8; n <= (gx ? 10 : 12); n += .8) if (!full(0, t, n, .7)) return '從正面看得到焊點';
  const low = 3 + 2 * m.d; for (const w of m.nets) for (let i = 1; i < w.pts.length; i++) { const [a, b] = [w.pts[i - 1], w.pts[i]], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .4)); for (let j = 0; j <= k; j++) { const x = a[0] + (b[0] - a[0]) * j / k, y = a[1] + (b[1] - a[1]) * j / k, o = P(0, 0), u = [P(1, 0)[0] - o[0], P(1, 0)[1] - o[1]], v = [P(0, 1)[0] - o[0], P(0, 1)[1] - o[1]], t = Math.abs((x - o[0]) * u[0] + (y - o[1]) * u[1]) - m.d / 2, n = (x - o[0]) * v[0] + (y - o[1]) * v[1] - m.d / 2; if (n > -4 && (t < nut && n < 3 - out || t < body && n < 6)) return '銅線碰到插座'; } }
  return c.zc - body < low && c.zc - (gx ? 2.2 : 2.35) < low - .01 ? '焊杯碰到銅線' : '';
}
// 有轉過的鍵的配列：拇指鍵排成弧線、左右各斜 10 度的一體式、直的 2u 鍵加兩顆斜的鍵
const turnAt = (k, a, cx, cy, dx = 0) => { const t = a * Math.PI / 180, x = k.x + k.w / 2 - cx, y = k.y + .5 - cy; return { ...k, x: cx + x * Math.cos(t) - y * Math.sin(t) - k.w / 2 + dx, y: cy + x * Math.sin(t) + y * Math.cos(t) - .5, a: +((k.a || 0) + a).toFixed(3) }; };
const TILT = {
  arc42: [0, () => { const ks = K.PRESETS.split42[1](), up = ks.filter(k => k.y <= 3), arc = (l, s, px) => l.map((k, i) => { const a = 14.5 * i, t = a * Math.PI / 180; return { ...k, x: px + s * 4.6 * Math.sin(t) - .5, y: 8.05 - 4.6 * Math.cos(t), w: 1, a: s * a }; }); const T = ks.filter(k => k.y > 3); return [...up, ...arc(T.filter(k => !k.h), 1, 3.6), ...arc(T.filter(k => k.h).reverse(), -1, 9.4)]; }],
  wing48: [0, () => K.PRESETS.ortho[1]().map(k => k.x < 6 ? turnAt(k, 10, 6, 2) : turnAt(k, -10, 6, 2, 1.2))],
  tall42: [0, () => K.PRESETS.split42[1]().map(k => { const s = k.h ? -1 : 1; return k.y < 3.1 ? k : k.l === 'Sp' || k.l === 'Ent' ? { ...k, w: 2, a: 90, x: k.x - .5 + s * .2, y: k.y + .75 } : k.l === 'Lo' || k.l === 'Hi' ? { ...k, a: s * 20, y: k.y + .3 } : { ...k, x: k.x - s * .2, y: k.y + .3 }; })],
};
const LAY = { ...K.PRESETS, ...TILT }, only = process.argv[2]; let boards = 0, keys = 0, cases = 0, fail = 0;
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
      cases++; const c = m.cas, s = K.plateShape(m, 14, m.mcu.usb), hang = c ? hanging(m, s) : 0, q = c && K.caseShape(m, s), top = K.platePrism(K.plateShape(m, 14, m.mcu.usb)), mesh = !!q && q.parts.every(p => closed(p.tri)) && q.lugs.every(l => closed(l.tri)) && closed(top), hold = q ? picoOk(m, top, q.parts[0].tri) : '', parts = !!c && c.pads.length + c.flat.length >= 4 && c.ears.length === (split ? 2 : 0) && !!c.link === split, open = c ? c.floor.open : 0, wires = linkOk(m, split), plug = q ? plugOk(m, top, q.parts[0].tri) : '';
      if (!mesh || !parts || Math.abs(open - .48) > .012 || wires || hang || hold || plug) { fail++; console.log('失敗：底殼', name, link, m.mir ? '右半' : '左半或一體', JSON.stringify(w), { 網格封閉: mesh, 腳座和接口: parts, 底面鏤空: +open.toFixed(3), 接口銅線: wires || '合格', 外殼高度和航插: plug || '合格', 主控固定: hold || '合格', 懸空的支撐柱: hang }); }
    }
  }
  if (w === WAYS[0]) { // 穩固度：太軟會自動補強，內建範例補強後都要合格
    const it = K.firmSteps((level, aid) => { K.planCase(ms, { on: 1, link: 'm8', side: 'back', level, aid }); return ms; }, m => K.plateShape(m, 14)); let r; do r = it.next(); while (!r.done);
    const hang = ms.some(m => hanging(m, K.plateShape(m, 14))); if (!r.value || r.value.bad || hang) { fail++; console.log(hang ? '失敗：支撐柱懸空' : '失敗：太軟', name, r.value && r.value.mm); } else console.log(`${name}：最軟的鍵按 3 公斤下沉 ${r.value.mm.toFixed(2)} mm，補強 ${r.value.level} 級`);
  }
}
else { // 大的範例先跑
  const todo = Object.keys(LAY).sort((a, b) => LAY[b][1]().length - LAY[a][1]().length), run = n => new Promise(r => { let out = ''; const p = spawn(process.execPath, [fileURLToPath(import.meta.url), n], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => out += d); p.on('close', code => { const m = /^(\d+) 塊板，(\d+) 顆軸，(\d+) 個底殼，(\d+) 項失敗$/m.exec(out); if (m) { boards += +m[1]; keys += +m[2]; cases += +m[3]; fail += +m[4]; } if (!m || code) { if (!m) fail++; console.log(out.trim() || '失敗：' + n + ' 沒有跑完'); } r(); }); });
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
const page = read('index.html'), stale = ['core', 'tilt', 'kle', 'solid', 'form', 'case', 'strength', 'engine', 'view3d', 'page.ui'].filter(n => !page.includes(read(`src/${n}.js`)));
if (stale.length && !only) { fail++; console.log('失敗：index.html 不是最新，請執行 node build.mjs。不一致的檔案：', stale.join()); }
console.log(`${boards} 塊板，${keys} 顆軸，${cases} 個底殼，${fail} 項失敗`); process.exit(fail ? 1 : 0);
