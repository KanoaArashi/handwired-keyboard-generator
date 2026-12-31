// 不需要安裝任何套件：node test/check.mjs。每個範例開一個程序同時跑；只查一個範例：node test/check.mjs split42
// 用內建範例產生板子，檢查：走線間距、每顆軸的 ①② 有沒有接對線、定位板、底殼、腳座的網格是否封閉、底面鏤空是不是 48%、接口的三條銅線有沒有碰到別人、穩固度夠不夠、index.html 是否由目前的原始碼產生
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const earcut = require('../vendor/earcut.min.js'), Clipper = require('../vendor/clipper.min.js');
const K = new Function('earcut', 'ClipperLib', ['core', 'solid', 'form', 'case', 'strength'].map(n => read(`src/${n}.js`)).join('') + ';return { build, buildPair, check, mirrorPos, fitForm, plateShape, platePrism, planCase, caseShape, lugPrint, firmSteps, ptSeg, PRESETS }')(earcut, Clipper);

// Choc V2 焊盤座標，取自 kiswitch 的 SW_Kailh_Choc_V2_1.00u.kicad_mod，刻意不用 src/ 裡的常數
const PAD = [[0, -5.9], [5, -3.8]], ccw = ([x, y]) => [y, -x];
const gap = (c, hx, hy, a, b) => { let m = 99; const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .05)); for (let i = 0; i <= n; i++) m = Math.min(m, Math.hypot(Math.max(0, Math.abs(a[0] + (b[0] - a[0]) * i / n - c[0]) - hx), Math.max(0, Math.abs(a[1] + (b[1] - a[1]) * i / n - c[1]) - hy))); return m; };
function pins(m) {
  let bad = 0; const [hx, hy] = m.mir ? [.4, .15] : [.15, .4], wires = [...m.nets, ...(m.bank ? [] : m.diodes)];
  for (const k of m.keys) {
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
  for (let i = 0; i < 3; i++) { for (let j = 0; j < i; j++) if (near(run[i], run[j]) < m.d + .3) return `${m.lw[i].id} 和 ${m.lw[j].id} 太近`; for (const q of m.joints) if (!q.mcu && near(run[i], dot([q.x, q.y])) < m.d / 2 + 1) return `${m.lw[i].id} 離焊點太近`; for (const q of m.cut) if (q.screw && near(run[i], dot([q.x, q.y])) < m.d / 2 + 2.4) return `${m.lw[i].id} 碰到螺絲柱`; }
  return '';
}
// 支撐柱要站在底面上，不能整根懸在洞的上面。s 是 plateShape 的結果，要在它算完之後馬上檢查
function hanging(m, s) {
  const c = m.cas, inside = (x, y, r) => { let v = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) v = !v; return v; };
  return s.posts.filter(q => { const xs = q.ring ? q.ring.map(p => p[0]) : q.r ? [q.x - q.r, q.x + q.r] : [q.x, q.x + q.w], ys = q.ring ? q.ring.map(p => p[1]) : q.r ? [q.y - q.r, q.y + q.r] : [q.y, q.y + q.h], x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0; let on = 0, n = 0; for (let i = .5; i < 6; i++) for (let j = .5; j < 6; j++) { const x = x0 + w * i / 6, y = y0 + h * j / 6; n++; if (!c.floor.holes.some(r => inside(c.flip ? m.W - x : x, y, r))) on++; } return on < .8 * n; }).length;
}
const only = process.argv[2]; let boards = 0, keys = 0, cases = 0, fail = 0;
const WAYS = [{ side: 'right', pos: 0, bs: 'top' }, { side: 'right', pos: 0 }, { side: 'top', pos: .5, bs: 'top' }];
if (only && !K.PRESETS[only]) { console.log('沒有這個範例：', only, '。可用：', Object.keys(K.PRESETS).join()); process.exit(1); }
if (only) for (const name of [only]) for (const w of WAYS) {
  const ks = K.PRESETS[name][1]().map((k, i) => ({ ...k, id: i })), split = ks.some(k => k.h), o = { board: 'pico', dio: split || w.bs ? 'bank' : 'key', usb: 'up', d: .8, ...w };
  const ms = split ? K.buildPair(ks.filter(k => !k.h), ks.filter(k => k.h), { ...o, serial: true }, { ...o, serial: true, ...K.mirrorPos({ usb: 'up', ...w }) }) : [K.build(ks, o)];
  if (ms.some(m => m.errors.length)) { console.log('失敗', name, JSON.stringify(w), ms.flatMap(m => m.errors).join()); fail++; continue; }
  K.fitForm(ms, { fit: 1, bio: w.bs === 'top' });
  for (const m of ms) {
    boards++; keys += m.keys.length; const wire = K.check(m).ok, pin = pins(m), mesh = closed(K.platePrism(K.plateShape(m, 14, m.mcu.usb)));
    if (!wire || pin || !mesh) { fail++; console.log('失敗', name, m.mir ? '右半' : '左半或一體', JSON.stringify(w), { 走線: wire, 接錯的軸: pin, 網格封閉: mesh }); }
  }
  for (const link of split ? ['m8', 'gx'] : ['m8']) { // 底殼：分離式的每塊板兩種接口各做一次
    K.planCase(ms, { on: 1, link, side: 'back' });
    for (const m of ms) {
      cases++; const c = m.cas, s = K.plateShape(m, 14, m.mcu.usb), hang = c ? hanging(m, s) : 0, q = c && K.caseShape(m, s), mesh = !!q && q.parts.every(p => closed(p.tri)) && q.lugs.every(l => closed(l.tri)) && closed(K.platePrism(K.plateShape(m, 14, m.mcu.usb))), parts = !!c && c.pads.length + c.flat.length >= 4 && c.ears.length === (split ? 2 : 0) && !!c.link === split, open = c ? c.floor.open : 0, wires = linkOk(m, split);
      if (!mesh || !parts || Math.abs(open - .48) > .012 || wires || hang) { fail++; console.log('失敗：底殼', name, link, m.mir ? '右半' : '左半或一體', JSON.stringify(w), { 網格封閉: mesh, 腳座和接口: parts, 底面鏤空: +open.toFixed(3), 接口銅線: wires || '合格', 懸空的支撐柱: hang }); }
    }
  }
  if (w === WAYS[0]) { // 穩固度：太軟會自動補強，內建範例補強後都要合格
    const it = K.firmSteps((level, aid) => { K.planCase(ms, { on: 1, link: 'm8', side: 'back', level, aid }); return ms; }, m => K.plateShape(m, 14)); let r; do r = it.next(); while (!r.done);
    const hang = ms.some(m => hanging(m, K.plateShape(m, 14))); if (!r.value || r.value.bad || hang) { fail++; console.log(hang ? '失敗：支撐柱懸空' : '失敗：太軟', name, r.value && r.value.mm); } else console.log(`${name}：最軟的鍵按 3 公斤下沉 ${r.value.mm.toFixed(2)} mm，補強 ${r.value.level} 級`);
  }
}
else { // 大的範例先跑
  const todo = Object.keys(K.PRESETS).sort((a, b) => K.PRESETS[b][1]().length - K.PRESETS[a][1]().length), run = n => new Promise(r => { let out = ''; const p = spawn(process.execPath, [fileURLToPath(import.meta.url), n], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => out += d); p.on('close', code => { const m = /^(\d+) 塊板，(\d+) 顆軸，(\d+) 個底殼，(\d+) 項失敗$/m.exec(out); if (m) { boards += +m[1]; keys += +m[2]; cases += +m[3]; fail += +m[4]; } if (!m || code) { if (!m) fail++; console.log(out.trim() || '失敗：' + n + ' 沒有跑完'); } r(); }); });
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, availableParallelism())) }, async () => { while (todo.length) await run(todo.shift()); }));
}
const page = read('index.html'), stale = ['core', 'solid', 'form', 'case', 'strength', 'view3d', 'page.ui'].filter(n => !page.includes(read(`src/${n}.js`)));
if (stale.length && !only) { fail++; console.log('失敗：index.html 不是最新，請執行 node build.mjs。不一致的檔案：', stale.join()); }
console.log(`${boards} 塊板，${keys} 顆軸，${cases} 個底殼，${fail} 項失敗`); process.exit(fail ? 1 : 0);
