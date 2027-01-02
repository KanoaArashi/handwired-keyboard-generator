// ---- 3D 列印定位板（STL） ----
// 列印時正面朝下，由下往上四層：首層四周退縮（避免擠邊讓孔變小）、1.4 mm 卡扣層（Choc V2 的卡筍離板面 1.65 ± 0.10 mm，板子要比 1.55 薄）、背面加厚到 THICK（軸體與旋鈕四周挖空，卡扣才扣得住；再厚軸腳就碰不到銅線）、支撐柱
// 支撐柱和螺絲柱一樣高，立在桌面或底板上，把打字的力直接傳下去。高度由最高的零件決定：USB 插頭的膠殼（中心離板面 5.3 mm，半厚約 4）和旋鈕接腳（約 9.7）
// 其餘用不到的地方全部鏤空，只留外框 RIM、肋條 RIB、軸孔外牆 WALL（mm）
const LIP = 1.4, FOOT = 0.2, EASE = 0.25, TRY = [13.8, 13.9, 14.0, 14.1, 14.2], PLUG = 28, THICK = 3, TALL = 10, RIM = 5, RIB = 4, WALL = 3, SOFT = 4;
const area2 = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const turn = (r, up = true) => (area2(r) > 0) === up ? r : [...r].reverse();
const rectRing = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const circRing = (x, y, r, n = 48) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(2 * Math.PI * i / n), y + r * Math.sin(2 * Math.PI * i / n)]);
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
// USB 缺口 notch：{ side: 開口朝哪一邊, x0, x1: 沿著板邊的範圍, y: 挖到哪裡 }。左右開口時 x、y 對調計算，swapR、swapP 換回來
const sideways = s => s === 'left' || s === 'right', swapP = (s, p) => sideways(s) ? [p[1], p[0]] : p, swapR = (s, r) => sideways(s) ? { ...r, x: r.y, y: r.x, w: r.h, h: r.w } : r;
// 圓角外框
function frameRing(W, H, r, e) {
  const out = [], arc = (cx, cy, a) => { for (let i = 0; i <= 8; i++) { const t = a + i * Math.PI / 16; out.push([cx + (r - e) * Math.cos(t), cy + (r - e) * Math.sin(t)]); } };
  arc(r, r, Math.PI); arc(W - r, r, Math.PI * 1.5); arc(W - r, H - r, 0); arc(r, H - r, Math.PI / 2); return out;
}
// 矩形聯集，回傳邊界圈。兩個挖空之間的牆薄於 0.8 mm 就打通，太薄印不出來
function unionRects(list, thin = 0.8) {
  const rs = list.map(r => ({ ...r }));
  if (thin) for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) if (i !== j) {
    const a = list[i], b = list[j], gx = b.x - a.x - a.w, gy = b.y - a.y - a.h, oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y), ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    if (gx > -1e-6 && gx < thin && oy > 0) rs.push({ x: a.x + a.w - 0.1, y: Math.max(a.y, b.y), w: gx + 0.2, h: oy }); if (gy > -1e-6 && gy < thin && ox > 0) rs.push({ x: Math.max(a.x, b.x), y: a.y + a.h - 0.1, w: ox, h: gy + 0.2 });
  }
  const uniq = v => [...v].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 1e-4), X = uniq(rs.flatMap(r => [r.x, r.x + r.w])), Y = uniq(rs.flatMap(r => [r.y, r.y + r.h]));
  const at = (A, v) => { let b = 0; A.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(A[b] - v)) b = i; }); return b; }, on = new Set();
  for (const r of rs) for (let i = at(X, r.x); i < at(X, r.x + r.w); i++) for (let j = at(Y, r.y); j < at(Y, r.y + r.h); j++) on.add(i + ',' + j);
  const has = (i, j) => on.has(i + ',' + j), E = new Map(), add = (a, b) => { const k = a.join(); if (!E.has(k)) E.set(k, []); E.get(k).push(b); };
  for (const k of on) { const [i, j] = k.split(',').map(Number); if (!has(i, j - 1)) add([i, j], [i + 1, j]); if (!has(i + 1, j)) add([i + 1, j], [i + 1, j + 1]); if (!has(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); if (!has(i - 1, j)) add([i, j + 1], [i, j]); }
  const loops = [];
  while (E.size) {
    const s = E.keys().next().value; let p = s.split(',').map(Number), d = null; const l = [];
    do { // 兩塊只在角落相碰時，優先往同一塊的方向轉，不讓兩圈連在一起
      const k = p.join(), c = E.get(k), i = c.length > 1 && d ? c.findIndex(q => (q[0] - p[0]) === -d[1] && (q[1] - p[1]) === d[0]) : 0, q = c.splice(Math.max(0, i), 1)[0]; if (!c.length) E.delete(k);
      const nd = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])]; if (!d || nd[0] !== d[0] || nd[1] !== d[1]) l.push(p); d = nd; p = q;
    } while (p.join() !== s);
    const f = l.length > 2 && ((l[0][0] === l[1][0] && l[0][0] === l[l.length - 1][0]) || (l[0][1] === l[1][1] && l[0][1] === l[l.length - 1][1])); if (f) l.shift();
    loops.push(l.map(([i, j]) => [X[i], Y[j]]));
  }
  return loops;
}
// 三角化：earcut 會略過同一直線上的點，先把座標抖動千分之一公厘再算，結果套回原座標，邊緣才不會有縫
function fillRing(outer, holes, z, up, tri) {
  let n = outer.length; const idx = new Array(holes.length);
  for (let i = 0; i < holes.length; i++) { idx[i] = n; n += holes[i].length; }
  const all = new Array(n); let ptr = 0;
  for (let i = 0; i < outer.length; i++) all[ptr++] = outer[i];
  for (let h = 0; h < holes.length; h++) { const r = holes[h]; for (let i = 0; i < r.length; i++) all[ptr++] = r[i]; }
  let want = Math.abs(area2(outer)); for (let i = 0; i < holes.length; i++) want -= Math.abs(area2(holes[i]));
  const jit = new Float64Array(n * 2); let t;
  for (let k = 0; k < 12; k++) {
    let s = 7 + k * 7919;
    for (let i = 0; i < n; i++) {
      const p = all[i];
      s = s * 16807 % 2147483647; jit[i * 2] = p[0] + (s / 2147483647 - 0.5) * 2e-3;
      s = s * 16807 % 2147483647; jit[i * 2 + 1] = p[1] + (s / 2147483647 - 0.5) * 2e-3;
    }
    t = earcut.default(jit, idx); if (t.length / 3 !== n + 2 * holes.length - 2) continue;
    let A = 0; for (let i = 0; i < t.length; i += 3) { const a = all[t[i]], b = all[t[i + 1]], c = all[t[i + 2]]; A += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); } if (Math.abs(A - want) < 1 + want * 1e-4) break;
  }
  for (let i = 0; i < t.length; i += 3) {
    let i0 = t[i], i1 = t[i + 1], i2 = t[i + 2];
    const ax = jit[i0 * 2], ay = jit[i0 * 2 + 1], bx = jit[i1 * 2], by = jit[i1 * 2 + 1], cx = jit[i2 * 2], cy = jit[i2 * 2 + 1];
    if (((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0) !== up) { const tmp = i1; i1 = i2; i2 = tmp; }
    const p0 = all[i0], p1 = all[i1], p2 = all[i2];
    tri.push([[p0[0], p0[1], z], [p1[0], p1[1], z], [p2[0], p2[1], z]]);
  }
}
function wallRing(ring, hole, z0, z1, tri) { const r = turn(ring, !hole); r.forEach((a, i) => { const b = r[(i + 1) % r.length]; tri.push([[...a, z0], [...b, z0], [...b, z1]], [[...a, z0], [...b, z1], [...a, z1]]); }); }
// ---- 二極體夾座（1N4148，DO-35 玻璃封裝） ----
// 原廠尺寸（onsemi 017AE、NXP SOD27 取最寬的範圍）：玻璃長 3.05 到 4.56、直徑 1.53 到 1.91，接腳直徑 0.46 到 0.56 mm
// 橫切面（沿接腳方向，離中心的距離）：窗口 slot、梳齒 rail、焊點凹槽 well、收邊 out。正面只看得到窗口，焊點和接腳都被 LIP 厚的板子蓋住
// 高度：接腳躺在 seat，上緣和板背差不多齊平，銅線從上面壓過去。玻璃離板面 seat + 0.26 - 0.96 = 1.7 mm，手指從 5 mm 寬的窗口碰不到
const DI = { slot: 2.5, rail: 3.8, well: 6.2, out: 6.6, end: 1.4, cap: 2.1, seat: 2.4, ease: 3.4, top: 4, ch: 0.4, r: 0.6, split: 4.4 }, TRYD = [0.5, 0.6, 0.7, 0.8, 0.9];
// ds：每顆二極體兩個焊點。vert：接腳沿 y 方向。wn：夾槽寬（可以每組不同）。lines：[a, b, 半寬]，上面有線經過的齒不要凸出板背
function cradleOf(ds, vert, wn, lines = []) {
  if (!ds.length) return null; const u0 = vert ? (ds[0][0][1] + ds[0][1][1]) / 2 : (ds[0][0][0] + ds[0][1][0]) / 2, t = ds.map(p => vert ? p[0][0] : p[0][1]).sort((a, b) => a - b), gs = [];
  t.forEach((v, i) => { if (!i || v - t[i - 1] > DI.split - 1e-6) gs.push([]); gs[gs.length - 1].push(v); });
  const at = (u, v) => vert ? [v, u0 + u] : [u0 + u, v], rect = (a, b, c, d) => { const p = at(a, c); return vert ? { x: p[0], y: p[1], w: d - c, h: b - a } : { x: p[0], y: p[1], w: b - a, h: d - c }; };
  const G = gs.map((g, gi) => {
    const w = Array.isArray(wn) ? wn[gi] : wn, s = g[0] - DI.end, e = g[g.length - 1] + DI.end, teeth = [];
    for (const m of [-1, 1]) for (let i = 0; i <= g.length; i++) { const a = i ? g[i - 1] + w / 2 : s, b = i < g.length ? g[i] - w / 2 : e, r = m < 0 ? rect(-DI.rail, -DI.slot, a, b) : rect(DI.slot, DI.rail, a, b), k = rectRing(r.x, r.y, r.w, r.h);
      const low = lines.some(([p, q, h]) => Math.min(p[0], q[0]) < r.x + r.w + h + 0.21 && Math.max(p[0], q[0]) > r.x - h - 0.21 && Math.min(p[1], q[1]) < r.y + r.h + h + 0.21 && Math.max(p[1], q[1]) > r.y - h - 0.21 && (Math.min(...k.map(c => ptSeg(c, p, q)), ...k.map((c, j) => Math.min(ptSeg(p, c, k[(j + 1) % 4]), ptSeg(q, c, k[(j + 1) % 4])))) < h + 0.2 || k.some((c, j) => segHit(p, q, c, k[(j + 1) % 4])))); teeth.push({ m, a, b, r, low, s: i > 0, e: i < g.length }); }
    return { g, w, s, e, teeth };
  });
  const v0 = t[0] - DI.cap, v1 = t[t.length - 1] + DI.cap; return { vert, u0, G, v0, v1, ...rect(-DI.out, DI.out, v0, v1), slots: G.map(q => rect(-DI.slot, DI.slot, q.s, q.e)), wells: G.flatMap(q => [rect(-DI.well, -DI.rail, q.s, q.e), rect(DI.rail, DI.well, q.s, q.e)]), teeth: G.flatMap(q => q.teeth.map(z => z.r)) };
}
// 和一整塊 THICK 厚的板子相比，體積差多少
const cradleVol = c => { const A = l => l.reduce((s, r) => s + r.w * r.h, 0); return -A(c.slots) * THICK - A(c.wells) * (THICK - LIP) + A(c.teeth) * (DI.top - THICK) - c.G.reduce((s, q) => s + 2 * q.g.length * q.w * (DI.rail - DI.slot) * (THICK - DI.seat), 0); };
// 夾座的立體：切成格子，每格一個高度，相鄰兩格的落差補上牆面。回傳三角面，以及它佔掉的外圈（板子的正反面要留洞接上）
function cradleMesh(c, T) {
  const { u0, vert, G, v0, v1 } = c, uniq = v => [...v].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 1e-4), rc = DI.slot - DI.r, Us = uniq([-1, 1].flatMap(m => [rc, DI.slot, DI.rail, DI.well, DI.out].map(v => m * v))), sp = 0.25;
  const Vs = uniq([v0, v1, ...G.flatMap(q => [q.s, q.s + DI.r, q.e - DI.r, q.e, ...q.g.flatMap(t => [t - q.w / 2 - sp, t - q.w / 2, t + q.w / 2, t + q.w / 2 + sp])])]), Zs = uniq([0, DI.ch, LIP, DI.seat, T, DI.ease, DI.top]), tri = [];
  const near = (a, b) => Math.abs(a - b) < 1e-3, grp = v => G.find(q => v > q.s && v < q.e);
  const H = (u, v) => { const q = grp(v), a = Math.abs(u); if (!q || a > DI.well) return T; if (a > DI.rail) return LIP; if (a < DI.slot) return a > rc && (v < q.s + DI.r || v > q.e - DI.r) ? -1 : 0; const z = q.teeth.find(z => z.m === Math.sign(u) && v > z.a && v < z.b); return !z ? DI.seat : z.low ? T : (z.s && v < z.a + sp) || (z.e && v > z.b - sp) ? DI.ease : DI.top; }; // -1：窗口的圓角格
  const h = Us.slice(1).map((u, i) => Vs.slice(1).map((v, j) => H((u + Us[i]) / 2, (v + Vs[j]) / 2)));
  // 正面的窗口邊緣往外斜 ch，看得更清楚，也不刮手
  const P = (u, v, z) => { if (!z) { const q = G.find(q => v > q.s - 1e-3 && v < q.e + 1e-3), a = Math.abs(u); if (q && a < DI.slot + 1e-3) { const eu = near(a, DI.slot), ev = near(v, q.s) ? -1 : near(v, q.e) ? 1 : 0; if (eu && ev) { u += Math.sign(u) * 0.55; v += ev * 0.55; } else if (eu) u += Math.sign(u) * DI.ch; else if (ev) v += ev * DI.ch; } } return vert ? [v, u0 + u, z] : [u0 + u, v, z]; };
  const put = (a, b, d, n) => { const s = [0, 1, 2].map(k => b[k] - a[k]), t = [0, 1, 2].map(k => d[k] - a[k]), x = (s[1] * t[2] - s[2] * t[1]) * n[0] + (s[2] * t[0] - s[0] * t[2]) * n[1] + (s[0] * t[1] - s[1] * t[0]) * n[2]; tri.push(x > 0 ? [a, b, d] : [a, d, b]); }, dir = (u, v, z = 0) => vert ? [v, u, z] : [u, v, z];
  const flat = (r, n) => { const c = (a, b, d) => (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (r.length === 4 && c(r[0], r[1], r[2]) * c(r[0], r[2], r[3]) <= 0) r = [...r.slice(1), r[0]]; for (let i = 1; i < r.length - 1; i++) put(r[0], r[i], r[i + 1], n); }, cell = (i, j) => i < 0 || j < 0 || i >= h.length || j >= h[0].length ? T : h[i][j];
  for (let i = 0; i < h.length; i++) for (let j = 0; j < h[0].length; j++) {
    const z = h[i][j], [a, b, s, e] = [Us[i], Us[i + 1], Vs[j], Vs[j + 1]];
    if (z > 0) { flat([[a, s], [b, s], [b, e], [a, e]].map(q => P(...q, z)), [0, 0, 1]); flat([[a, s], [b, s], [b, e], [a, e]].map(q => P(...q, 0)), [0, 0, -1]); }
    if (z < 0) { // 圓角格：外角是實心，內側是圓弧
      const q = grp((s + e) / 2), m = a > 0 ? 1 : -1, n = s < q.g[0] ? -1 : 1, cu = m * rc, cv = n < 0 ? e : s, arc = (r, y) => Array.from({ length: 7 }, (_, k) => { const t = k * Math.PI / 12; return !k ? P(cu, n < 0 ? s : e, y) : k === 6 ? P(m > 0 ? b : a, cv, y) : vert ? [cv + n * r * Math.cos(t), u0 + cu + m * r * Math.sin(t), y] : [u0 + cu + m * r * Math.sin(t), cv + n * r * Math.cos(t), y]; }), K = y => P(m > 0 ? b : a, n < 0 ? s : e, y);
      flat([K(T), ...arc(DI.r, T)], [0, 0, 1]); flat([K(0), ...arc(DI.r + DI.ch, 0)], [0, 0, -1]);
      for (let k = 1; k < Zs.length && Zs[k] <= T + 1e-6; k++) { const lo = arc(k === 1 ? DI.r + DI.ch : DI.r, Zs[k - 1]), hi = arc(DI.r, Zs[k]); for (let f = 0; f < 6; f++) { const g = (f + 0.5) * Math.PI / 12, nn = dir(-m * Math.sin(g), -n * Math.cos(g)); put(lo[f], lo[f + 1], hi[f + 1], nn); put(lo[f], hi[f + 1], hi[f], nn); } }
    }
    // 和右邊、下面那格的落差
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const y = cell(i + di, j + dj), fix = (me, ot) => me < 0 ? (ot ? T : 0) : me, A = fix(z, y), B = fix(y, z), p = di ? [b, s] : [a, e], q = [b, e]; if (near(A, B)) continue;
      for (let k = 1; k < Zs.length; k++) { const up = Zs[k], inA = up <= A + 1e-6, inB = up <= B + 1e-6; if (inA === inB) continue; const n = inA ? dir(di, dj) : dir(-di, -dj), w = [P(...p, Zs[k - 1]), P(...q, Zs[k - 1]), P(...q, up), P(...p, up)]; put(w[0], w[1], w[2], n); put(w[0], w[2], w[3], n); }
    }
  }
  // 外面再加 0.3 mm 的邊，把很多點的格線收成四個角，板子那邊只要留一個矩形洞
  const O = DI.out, m = 0.3, box = [[-O - m, v0 - m], [O + m, v0 - m], [O + m, v1 + m], [-O - m, v1 + m]], side = [Us.map(u => [u, v0]), Vs.map(v => [O, v]), [...Us].reverse().map(u => [u, v1]), [...Vs].reverse().map(v => [-O, v])];
  for (const [z, n] of [[0, [0, 0, -1]], [T, [0, 0, 1]]]) side.forEach((l, i) => { const a = P(...box[i], z), b = P(...box[(i + 1) % 4], z), q = l.map(p => dir(p[0], p[1]).slice(0, 2)).map(p => vert ? [p[0], p[1] + u0, z] : [p[0] + u0, p[1], z]); for (let k = 1; k < q.length; k++) put(a, q[k - 1], q[k], n); put(a, q[q.length - 1], b, n); });
  return { tri, ring: box.map(q => P(...q, 9).slice(0, 2)) };
}
// 正面邊緣的剖面 [離正面的高度, 往實心內縮多少]。flat：首層退縮；soft：仿生風格的圓角
const PROF = { flat: [[0, EASE], [FOOT, EASE], [FOOT, 0]], soft: [[0, 0.8], [0.2, 0.5], [0.4, 0.3], [0.6, 0.15], [0.8, 0.05], [1, 0]] };
// 任意圈往外推 e，點數不變，上下兩圈才能一點對一點接起來
function grown(r, e) { if (!e) return r; const s = area2(r) > 0 ? 1 : -1, n = r.length, N = r.map((p, i) => { const q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [s * (q[1] - p[1]) / l, -s * (q[0] - p[0]) / l]; }); return r.map((p, i) => { const a = N[(i + n - 1) % n], b = N[i], k = e / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; }); }
// 往外推 e 以後，有沒有哪一段會反過來走。有的話兩端併成一點，不然孔的邊緣會打結，網格就有破口
function unknot(r, e) { for (let g = 0; g < 60 && r.length > 8; g++) { const o = grown(r, e), n = r.length, i = r.findIndex((p, i) => { const q = r[(i + 1) % n], a = o[i], b = o[(i + 1) % n]; return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) <= 0; }); if (i < 0) break; const j = (i + 1) % n, m = [(r[i][0] + r[j][0]) / 2, (r[i][1] + r[j][1]) / 2]; r = r.map((p, k) => k === i ? m : p).filter((p, k) => k !== j); } return r; }
const grownBy = (r, e) => { const s = area2(r) > 0 ? 1 : -1, n = r.length, N = r.map((p, i) => { const q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [s * (q[1] - p[1]) / l, -s * (q[0] - p[0]) / l]; }); return r.map((p, i) => { const a = N[(i + n - 1) % n], b = N[i], k = e(i) / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; }); };
// 一圈牆從正面一路做到 LIP。at(e)：往實心內縮 e 的圈（外框變小，孔變大）
function skirt(at, hole, prof, tri) {
  let last = 0; prof.forEach(([z1, e1], i) => { last = z1; if (!i) return; const [z0, e0] = prof[i - 1], a = at(e0), b = at(e1);
    if (e0 === e1) return wallRing(a, hole, z0, z1, tri);
    const back = area2(a) > 0 === !!hole, A = back ? [...a].reverse() : a, B = back ? [...b].reverse() : b; const same = (p, q) => p[0] === q[0] && p[1] === q[1], put = (p, q, r) => { if (z0 !== z1 || !same(p, q) && !same(q, r) && !same(p, r)) tri.push([p, q, r]); }; A.forEach((p, j) => { const k = (j + 1) % A.length; put([...p, z0], [...A[k], z0], [...B[k], z1]); put([...p, z0], [...B[k], z1], [...B[j], z1]); }); }); wallRing(at(0), hole, last, LIP, tri);
}
// shape：{ W, H, holes: [貫穿孔（圈或圓）], thru: [只有貫穿、背面不加大的圓孔], pockets: [背面挖空的矩形], pico: picoShape 的結果 }
function platePrism(p, T = THICK) {
  const posts = (p.posts || []).map(q => ({ o: q.ring ? q.ring : q.r ? circRing(q.x, q.y, q.r) : softRing(rectRing(q.x, q.y, q.w, q.h), 0, 0.8), h: q.hole })), wins = p.wins || p.windows || [], prof = PROF[p.edge || 'flat'], winAt = (w, e) => p.wins ? grown(w, e) : softRing(w, e, SOFT), bolt = new Set(posts.map(q => q.h).filter(Boolean)), Z = TALL;
  const f = r => r.map(([x, y]) => [p.W - x, p.H - y]), tri = [], grow = (h, e) => f(h.r ? circRing(h.x, h.y, h.r + e) : h.a ? sqRing(h.x + h.w / 2, h.y + h.h / 2, h.w + 2 * e, h.h + 2 * e, h.a) : rectRing(h.x - e, h.y - e, h.w + 2 * e, h.h + 2 * e));
  const cr = p.cradle && cradleMesh(p.cradle, T), turnP = ([x, y, z]) => [p.W - x, p.H - y, z], cut = cr ? [f(cr.ring)] : []; if (cr) tri.push(...cr.tri.map(t => t.map(turnP)));
  const all = [...p.holes, ...p.thru], loops = (p.pLoops || pocketLoops(p.pockets)).map(f), big = loops.filter(l => area2(l) > 0), isle = loops.filter(l => area2(l) <= 0);
  const pi = p.pico, base = pi ? pi.o1 : p.ring || frameRing(p.W, p.H, 3, 0), o2 = pi ? pi.o2 : [{ o: base, hs: [] }], soften = (r, e, k) => { if (!e) return f(r); if (!pi) return f(grown(r, k * e)); const n = r.length, sharp = r.filter((q, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], t = Math.atan2(b[1] - q[1], b[0] - q[0]) - Math.atan2(q[1] - a[1], q[0] - a[0]); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > 0.6; }), at = r.map(q => Math.min(...pi.heads.map(h => Math.hypot(q[0] - h[0], q[1] - h[1])), ...sharp.map(h => Math.hypot(q[0] - h[0], q[1] - h[1]) + 2.1))); return f(grownBy(r, i => k * Math.min(e, Math.max(0, (at[i] - 2) * 0.25)))); }, outAt = e => soften(base, e, -1), ins = pi ? pi.ins : []; // 螺絲頭壓著的地方不磨圓，尖角附近只磨一點點
  fillRing(outAt(prof[0][1]), [...all.map(h => grow(h, EASE)), ...wins.map(w => f(winAt(w, prof[0][1]))), ...ins.map(r => soften(r, prof[0][1], 1)), ...cut], 0, false, tri); for (const r of ins) skirt(e => soften(r, e, 1), true, prof, tri); skirt(outAt, false, prof, tri);
  for (const h of all) { const a = grow(h, EASE), b = grow(h, 0); wallRing(a, true, 0, FOOT, tri); fillRing(a, [b], FOOT, false, tri); }
  for (const h of p.holes) wallRing(grow(h, 0), true, FOOT, LIP, tri); for (const h of p.thru) { wallRing(grow(h, 0), true, FOOT, LIP, tri); wallRing(grow(h, 0), true, LIP, bolt.has(h) ? Z : T, tri); }
  for (const b of big) fillRing(b, [...isle.filter(i => inRing(i[0], b)), ...p.holes.filter(h => inRing(f([[h.r ? h.x : h.x + h.w / 2, h.r ? h.y : h.y + h.h / 2]])[0], b)).map(h => grow(h, 0))], LIP, true, tri);
  if (pi) for (const { o, hs } of pi.floors) fillRing(turn(f(o)), hs.map(f), LIP, true, tri);
  for (const w of wins) { skirt(e => f(winAt(w, e)), true, prof, tri); wallRing(f(winAt(w, 0)), true, LIP, T, tri); }
  for (const l of big) wallRing(l, true, LIP, T, tri); for (const l of isle) { wallRing(l, false, LIP, T, tri); fillRing(l, [], T, true, tri); }
  for (const q of posts) { const o = f(q.o), h = q.h ? [grow(q.h, 0)] : []; wallRing(o, false, T, Z, tri); fillRing(turn(o), h, Z, true, tri); }
  const top = [...big, ...p.thru.filter(h => !bolt.has(h)).map(h => grow(h, 0)), ...posts.map(q => f(q.o)), ...wins.map(w => f(winAt(w, 0))), ...cut]; for (const q of o2) { const o = f(q.o), hs = q.hs.map(f); wallRing(o, false, LIP, T, tri); for (const h of hs) wallRing(h, true, LIP, T, tri); fillRing(o, [...hs, ...(o2.length > 1 ? top.filter(h => inRing(h[0], o)) : top)], T, true, tri); } return tri;
}
// 直角圈往外推 e，再把角磨圓
function softRing(l, e, r) {
  l = turn(l); const n = l.length, o = l.map((p, i) => { const a = l[(i + n - 1) % n], b = l[(i + 1) % n], N = (u, v) => [Math.sign(v[1] - u[1]), -Math.sign(v[0] - u[0])], p1 = N(a, p), p2 = N(p, b); return [p[0] + e * (p1[0] + p2[0]), p[1] + e * (p1[1] + p2[1])]; }), out = [];
  o.forEach((p, i) => {
    const a = o[(i + n - 1) % n], b = o[(i + 1) % n], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), convex = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) > 0, q = Math.min(convex ? r + e : Math.max(0.2, Math.min(r, 2.5) - e), la * 0.45, lb * 0.45);
    const A = [p[0] + (a[0] - p[0]) / la * q, p[1] + (a[1] - p[1]) / la * q], Bb = [p[0] + (b[0] - p[0]) / lb * q, p[1] + (b[1] - p[1]) / lb * q], c = [A[0] + Bb[0] - p[0], A[1] + Bb[1] - p[1]], t0 = Math.atan2(A[1] - c[1], A[0] - c[0]); let dt = Math.atan2(Bb[1] - c[1], Bb[0] - c[0]) - t0; dt = Math.atan2(Math.sin(dt), Math.cos(dt));
    for (let k = 0; k <= 8; k++) out.push([c[0] + q * Math.cos(t0 + dt * k / 8), c[1] + q * Math.sin(t0 + dt * k / 8)]);
  }); return out;
}
// 鏤空：外框、軸孔外牆、主控托架、二極體托條、肋條以外的地方全部挖穿。回傳視窗圈
function windowsOf(W, H, solids) {
  const E = 1.5, S = solids.map(r => ({ x: r.x - E, y: r.y - E, w: r.w + 2 * E, h: r.h + 2 * E })), clip = (v, m) => Math.max(0, Math.min(m, v)); // 先收 1.5 再放 1.5：窄於 3 mm 的縫不挖
  for (let turnN = 0; turnN < 6; turnN++) {
    const uniq = v => v.sort((a, b) => a - b).reduce((l, x) => l.length && x - l[l.length - 1] < 0.05 ? l : [...l, x], []), X = uniq([0, W, ...S.flatMap(r => [clip(r.x, W), clip(r.x + r.w, W)])]), Y = uniq([0, H, ...S.flatMap(r => [clip(r.y, H), clip(r.y + r.h, H)])]), free = [];
    for (let j = 0; j < Y.length - 1; j++) { let run = null; for (let i = 0; i < X.length - 1; i++) { const cx = (X[i] + X[i + 1]) / 2, cy = (Y[j] + Y[j + 1]) / 2, solid = S.some(r => cx > r.x && cx < r.x + r.w && cy > r.y && cy < r.y + r.h); if (!solid && run) run.w = X[i + 1] - run.x; else if (!solid) free.push(run = { x: X[i], y: Y[j], w: X[i + 1] - X[i], h: Y[j + 1] - Y[j] }); else run = null; } }
    const loops = unionRects(free.map(r => ({ x: r.x - E, y: r.y - E, w: r.w + 2 * E, h: r.h + 2 * E })), 0), isle = loops.find(l => area2(l) < 0);
    if (!isle) return loops.filter(l => area2(l) > 18); // 9 mm² 以下不挖
    const cx = (Math.min(...isle.map(p => p[0])) + Math.max(...isle.map(p => p[0]))) / 2, cy = (Math.min(...isle.map(p => p[1])) + Math.max(...isle.map(p => p[1]))) / 2; // 有浮空的島，用十字肋接回外框
    S.push({ x: 0, y: cy - RIB / 2 - E, w: W, h: RIB + 2 * E }, { x: cx - RIB / 2 - E, y: 0, w: RIB + 2 * E, h: H });
  }
  return [];
}
const pocketLoops = l => l.some(q => q.ring) ? clip('or', l.map(q => turn(q.ring || rr(q)))) : unionRects(l);
// 轉過的鍵：x、y、w、h 是佔的範圍，ring 是真正的形狀
const pocketOf = k => k.a ? (ring => ({ ...rr2(ring), ring, a: k.a, X: k.X, Y: k.Y }))(sqRing(k.X, k.Y, 16, 16, k.a)) : isEnc(k) ? { x: k.X - 8, y: k.Y - 9.2, w: 16, h: 18 } : k.s ? { x: k.X - k.s - 4.9, y: k.Y - 8, w: 2 * k.s + 9.8, h: 17.5 } : { x: k.X - 8, y: k.Y - 8, w: 16, h: 16 };
// Pico 的固定：元件面朝正面貼在板背，中間開窗露出電路板，兩排針腳藏在窗框後面的凹槽裡，四顆 M2 螺絲從正面穿過 Pico 自己的四個孔，背面鎖螺帽
// 座標 [橫, 縱]，原點在電路板中心，縱從 USB 那端往另一端。win、winY：窗的半寬、半長；usb：USB 座的槽半寬；rail：針腳凹槽的範圍；boss：兩端鎖螺絲的實心座從哪裡開始；hx、hy：螺絲孔；tip：排針頂端離定位板正面；nut：螺帽對邊
const PICO = { win: 6.8, winY: 21.1, usb: 4.1, rail: [7.3, 10.8], boss: 21.3, hx: 5.7, hy: 23.5, r: 1.1, tip: 9.8, nut: 4, nutH: 1.6, head: 1.9 };
const picoAt = m => { const c = m.mcu, x = c.x + c.w / 2, y = c.y + c.h / 2; return { up: ([a, b]) => [x + a, y + b], down: ([a, b]) => [x - a, y - b], left: ([a, b]) => [x + b, y - a], right: ([a, b]) => [x - b, y + a] }[c.usb]; };
const picoBox = (m, a, b, c, d) => turn([[a, b], [c, b], [c, d], [a, d]].map(picoAt(m))), picoHoles = m => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => picoAt(m)([a * PICO.hx, b * PICO.hy]));
// 窗、USB 槽、插頭要的缺口連成一塊。USB 那端的螺絲孔離槽太近，直接和槽連通，螺絲頭會蓋住
function picoCut(m, notch, shut) {
  const at = picoAt(m), P = PICO, win = turn(softRing([[-P.win, -P.winY], [P.win, -P.winY], [P.win, P.winY], [-P.win, P.winY]], 0, 2.4).map(at)), out = [picoBox(m, -P.usb, shut ? -27.3 : -90, P.usb, -P.winY + 1)];
  for (const k of [-1, 1]) { const [x, y] = at([k * P.hx, -P.hy]); out.push(circRing(x, y, P.r, 32), picoBox(m, ...(k > 0 ? [P.usb - 0.5, -P.hy - 0.7, P.hx, -P.hy + 0.7] : [-P.hx, -P.hy - 0.7, 0.5 - P.usb, -P.hy + 0.7]))); }
  if (notch) out.push(turn(rr(swapR(notch.side, { x: notch.x0, y: notch.up ? notch.y - 90 : notch.y, w: notch.x1 - notch.x0, h: 90 })))); return clip('or', [win, ...out]);
}
// 插頭缺口的開口兩側磨成圓角，不留尖角。
// 開窗以後的外框（正面那一層 o1，背面那一層 o2 再扣掉針腳的凹槽）和凹槽的底
// u 是 usbRoom 的結果。插頭前面被按鍵擋住、挖不了缺口的時候，窗就不通到板邊
// 幾圈共用的邊，頂點要一模一樣，上下兩層才接得起來：別圈的頂點落在自己的邊上就補一個
function weld(rings) {
  const seen = []; rings = rings.map(r => r.map(p => { const q = seen.find(s => Math.abs(s[0] - p[0]) < 0.012 && Math.abs(s[1] - p[1]) < 0.012); if (!q) seen.push(p); return q || p; }).filter((p, i, l) => p !== l[(i + 1) % l.length])); // 差不到 0.012 mm 的頂點當成同一點
  const all = rings.flat(); return rings.map(r => r.flatMap((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], x0 = Math.min(a[0], b[0]) - 0.01, x1 = Math.max(a[0], b[0]) + 0.01, y0 = Math.min(a[1], b[1]) - 0.01, y1 = Math.max(a[1], b[1]) + 0.01, on = [];
    for (const p of all) if (p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1) { const t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]; if (t > 0.01 && t < l - 0.01 && Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) < 0.01) on.push([t, p]); }
    return [a, ...on.sort((p, q) => p[0] - q[0]).filter((q, k, v) => !k || q[0] - v[k - 1][0] > 1e-6).map(q => q[1])]; }));
}
function picoShape(m, ring, u) {
  const P = PICO, shut = u && !u.cut, big = l => l.reduce((a, b) => area2(b) > area2(a) ? b : a), cut = picoCut(m, shut ? null : u, shut), raw = clip('not', [turn(ring)], cut), mouth = [picoBox(m, -12, -90, 12, -26.6)], all = shut ? raw : clip('or', clip('not', raw, mouth), clip('and', openP(raw, 1.2), mouth)), fine = l => { const o = []; for (const p of tidy(l)) if (!o.length || Math.hypot(p[0] - o[o.length - 1][0], p[1] - o[o.length - 1][1]) > 0.08) o.push(p); while (o.length > 3 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) <= 0.08) o.pop(); return o; }, o1 = fine(big(all)), ins = all.filter(l => area2(l) < -2).map(fine), L1 = [o1, ...ins], end = k => { const [a, b] = [P.rail[0], P.rail[1]].map(x => rayTo(ring, picoAt(m)([k * x, -25.5]), picoAt(m)([k * x, -26.5]))); return Math.min(a, b) < 2.6 ? -26.5 - Math.min(Math.max(a, b), 8) : -25.8; };
  const pk = clip('or', [picoBox(m, -P.rail[1], end(-1), -P.rail[0], 25.8), picoBox(m, P.rail[0], end(1), P.rail[1], 25.8), picoBox(m, -P.rail[0] - 0.2, -P.boss, P.rail[0] + 0.2, P.boss)]), nest = P => P.filter(l => area2(l) > 0).map(o => ({ o, hs: P.filter(h => area2(h) < 0 && inRing(h[0], o)) })), o2 = nest(clip('not', L1, pk).filter(l => Math.abs(area2(l)) > 1)), floors = nest(clip('and', L1, pk).filter(l => Math.abs(area2(l)) > 0.5));
  const part = [o1, ...ins, ...[...o2, ...floors].flatMap(q => [q.o, ...q.hs])], w = weld(part), of = r => w[part.indexOf(r)], put = q => ({ o: of(q.o), hs: q.hs.map(of) });
  return { o1: of(o1), ins: ins.map(l => turn(of(l))), o2: o2.map(put), floors: floors.map(put), heads: picoHoles(m), slot: clip('and', [turn(ring)], cut).filter(l => area2(l) > 1), holes: picoHoles(m).slice(2).map(([x, y]) => ({ x, y, r: P.r })) };
}
// 雷射切割的輪廓：外框扣掉 Pico 的窗口和 USB 槽。平板沒有針腳的凹槽，Pico 要用套筒墊高
function laserCut(m) {
  const pc = plateShape(m, 14).pico, [first, ...rest] = m.cut, r = (m.cut.find(c => c.pico) || { r: PICO.r }).r;
  return [{ t: 'poly', ring: pc.o1 }, ...pc.ins.map(ring => ({ t: 'poly', ring, hole: true })), ...rest.filter(c => !c.pico), ...pc.holes.map(h => ({ t: 'circle', x: h.x, y: h.y, r, pico: true }))];
}
// 銅線接到排針的那一端：貼著排針往上折。pts 是 [x, y, z]，最後一點是針腳的中心，線停在針的旁邊。r 是彎的半徑
function upright(pts, d, r = 1.2) {
  const n = pts.length, e = pts[n - 1], acc = [0]; for (let i = n - 2; i >= 0; i--) acc.unshift(acc[0] + Math.hypot(pts[i][0] - pts[i + 1][0], pts[i][1] - pts[i + 1][1])); const at = t => { let i = n - 2; while (i > 0 && acc[i] < t) i--; const f = (t - acc[i + 1]) / (acc[i] - acc[i + 1] || 1); return [0, 1, 2].map(k => pts[i + 1][k] + (pts[i][k] - pts[i + 1][k]) * f); };
  const s0 = 0.32 + d / 2, b = at(s0 + 0.3), l = Math.hypot(b[0] - e[0], b[1] - e[1]) || 1, u = [(b[0] - e[0]) / l, (b[1] - e[1]) / l], z = at(s0 + r)[2], out = pts.filter((q, i) => acc[i] > s0 + r + 0.05); for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI / 2, t = s0 + r - r * Math.sin(a), q = k ? [e[0] + u[0] * t, e[1] + u[1] * t] : at(s0 + r); out.push([q[0], q[1], z + r * (1 - Math.cos(a))]); }
  out.push([e[0] + u[0] * s0, e[1] + u[1] * s0, PICO.tip]); return { pts: out, u };
}
// 從 a 往 b 的方向走，多遠會碰到外框
function rayTo(ring, a, b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let far = 1e9; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], ex = q[0] - p[0], ey = q[1] - p[1], k = u[0] * ey - u[1] * ex; if (Math.abs(k) < 1e-9) return; const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / k, v = ((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) / k; if (t > 0 && v >= 0 && v <= 1) far = Math.min(far, t); }); return far; }
// USB 插頭要的空間：插頭的膠殼和定位板一樣高，板子要整個讓開。hit：這段空間裡有按鍵或走線
function usbRoom(m, usb) {
  const S = r => swapR(usb, r), u = S(m.mcu), H = sideways(usb) ? m.W : m.H, up = usb === 'up' || usb === 'left', c = u.x + u.w / 2, tip = up ? u.y : u.y + u.h, R = m.form && m.form.ring.map(p => swapP(usb, p));
  const gapAt = x => { if (!R) return up ? u.y : H - u.y - u.h; let b = 1e9; R.forEach((p, i) => { const q = R[(i + 1) % R.length]; if ((p[0] > x) !== (q[0] > x)) { const d = (p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]) - tip) * (up ? -1 : 1); if (d > -0.5) b = Math.min(b, d); } }); return b < 1e9 ? b : 0; }, far = Math.max(gapAt(c), gapAt(c - 6), gapAt(c + 6)); if (far <= 1.8) return null;
  const y0 = up ? Math.max(0, u.y - PLUG) : u.y + u.h, y1 = up ? u.y : Math.min(H, u.y + u.h + PLUG), B = { x: c - 6, y: y0, w: 12, h: y1 - y0 }, full = { x: c - 6.25, y: up ? 0 : u.y + u.h + 0.5, w: 12.5, h: far - 0.5 };
  const cross = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, edge = rectRing(B.x, B.y, B.w, B.h);
  const key = [...m.keys, ...m.encs].some(k => { const q = S(pocketOf(k)); return cross(full, { x: q.x - 1, y: q.y - 1, w: q.w + 2, h: q.h + 2 }); }), wire = m.nets.some(n => { const p = n.pts.map(q => swapP(usb, q)); return p.some((q, i) => i && (edge.some((e, j) => segHit(p[i - 1], q, e, edge[(j + 1) % 4])) || inRing(q, edge))); });
  let x0 = full.x, x1 = full.x + full.w; for (const h0 of m.cut) if (h0.screw) { const [x, y] = swapP(usb, [h0.x, h0.y]), h = { x, y, r: h0.r }; if (h.y > full.y - h.r - 1 && h.y < full.y + full.h + h.r + 1) { const e = h0.screw ? 3.2 : h.r + 1; if (h.x < c && h.x + e > x0) x0 = h.x + e; if (h.x > c && h.x - e < x1) x1 = h.x - e; } }
  const out = { side: usb, up, far, x0, x1, y: up ? u.y - 0.5 : u.y + u.h + 0.5, hit: key ? 'key' : wire ? 'wire' : '', cut: !key && x1 - x0 >= 11 }; if (out.cut && m.form) { const l = clip('not', [turn(m.form.ring)], [turn(rr(swapR(usb, { x: x0, y: up ? out.y - 90 : out.y, w: x1 - x0, h: 90 })))]).filter(r => area2(r) > 60); if (l.length !== 1) out.cut = false; } return out; // 缺口不能把板子切成兩塊
}
// 支撐柱：螺絲孔各一根圓柱，外框上每格一根，鍵與鍵之間的牆上各一根。都避開銅線、二極體、主控、旋鈕
const PW = 7, GAP = 0.5; // 柱長、柱子和線的間隙
// 圓頭長條：中心、方向、全長、寬
const pill = (x, y, dx, dy, L, w) => { const r = w / 2, s = L / 2 - r, a = Math.atan2(dy, dx), out = []; for (const k of [0, 1]) for (let i = 0; i <= 10; i++) { const t = a - Math.PI / 2 + k * Math.PI + i * Math.PI / 10, o = k ? -s : s; out.push([x + dx * o + r * Math.cos(t), y + dy * o + r * Math.sin(t)]); } return out; };
function postsOf(m, thru, notch, cradle) {
  const c = m.mcu, W = m.W, H = m.H, out = thru.filter(h => h.screw).map(h => ({ x: h.x, y: h.y, r: 2.4, hole: h })), bolts = [...out];
  const wires = q => [...[...q.nets, ...(q.lw || [])].map(n => ({ p: n.pts, e: q.d / 2 + GAP })), ...q.diodes.map(d => ({ p: d.pts, e: 1 + GAP }))], flip = ({ p, e }) => ({ p: p.map(q => [W - q[0], q[1]]), e }); // 兩半鏡射時，另一半的線也要避開，柱子才會跟著對稱
  const right = m.mate && m.mate.right !== undefined ? !!m.right : !!m.mir, lines = [...wires(m), ...(m.mate ? wires(m.mate).map(flip) : [])].flatMap(({ p, e }) => p.slice(1).map((q, i) => ({ a: p[i], b: q, e, x0: Math.min(p[i][0], q[0]) - e, x1: Math.max(p[i][0], q[0]) + e, y0: Math.min(p[i][1], q[1]) - e, y1: Math.max(p[i][1], q[1]) + e })));
  const cross = (a, b, e = 0) => a.x < b.x + b.w + e && b.x < a.x + a.w + e && a.y < b.y + b.h + e && b.y < a.y + a.h + e, boxes = [{ x: c.x - 1, y: c.y - 1, w: c.w + 2, h: c.h + 2 }, ...m.encs.map(pocketOf)]; if (m.cas) boxes.push(...caseBoxes(m.cas)); if (cradle) boxes.push(cradle, ...(m.mate && m.mate.cradle ? [{ ...m.mate.cradle, x: W - m.mate.cradle.x - m.mate.cradle.w }] : [])); if (notch) boxes.push(swapR(notch.side, { x: notch.x0 - 1.5, y: notch.up ? 0 : notch.y - 1.5, w: notch.x1 - notch.x0 + 3, h: 1.5 + (notch.up ? notch.y : (sideways(notch.side) ? W : H) - notch.y) }));
  const rim = m.form ? offset([m.form.ring], -0.45)[0] : null, free = r => {
    if (boxes.some(b => cross(r, b, 0.5)) || bolts.some(b => cross(r, { x: b.x - b.r, y: b.y - b.r, w: 2 * b.r, h: 2 * b.r }, 1.5))) return false; const k = r.ring || rectRing(r.x, r.y, r.w, r.h); if (rim && !r.ring && !k.every(q => inRing(q, rim))) return false;
    return !lines.some(l => l.x0 < r.x + r.w && l.x1 > r.x && l.y0 < r.y + r.h && l.y1 > r.y && (inRing(l.a, k) || k.some((q, i) => segHit(l.a, l.b, q, k[(i + 1) % k.length]) || ptSeg(q, l.a, l.b) < l.e || Math.min(ptSeg(l.a, q, k[(i + 1) % k.length]), ptSeg(l.b, q, k[(i + 1) % k.length])) < l.e)));
  };
  // 牆：相鄰兩鍵背面挖空之間剩下的實心條。v 為真是左右相鄰（直的牆），否則上下相鄰（橫的牆）
  const P = m.keys.filter(k => !k.a).map(k => ({ k, ...pocketOf(k) })), walls = v => { const [s, t, l, w] = v ? ['x', 'y', 'w', 'h'] : ['y', 'x', 'h', 'w'], mid = k => v ? k.Y : k.X; return P.flatMap(a => {
    const face = (b, up) => { const g = up ? b[s] - a[s] - a[l] : a[s] - b[s] - b[l], o = Math.min(a[t] + a[w], b[t] + b[w]) - Math.max(a[t], b[t]); return g > -1 && g < 9 && o > PW - 1; }, next = P.filter(b => b !== a && face(b, 1)), wall = [];
    for (const b of next) { const g = b[s] - a[s] - a[l], lo = Math.max(a[t], b[t]), hi = Math.min(a[t] + a[w], b[t] + b[w]); if (g > 2.2) wall.push({ s0: a[s] + a[l], g, lo, hi, c: (mid(a.k) + mid(b.k)) / 2, ks: [a.k, b.k] }); }
    if (!next.length) wall.push({ s0: a[s] + a[l], g: WALL, lo: a[t], hi: a[t] + a[w], c: mid(a.k), ks: [a.k] }); if (!P.some(b => b !== a && face(b, 0))) wall.push({ s0: a[s] - WALL, g: WALL, lo: a[t], hi: a[t] + a[w], c: mid(a.k), ks: [a.k] }); // 最外側的鍵，外面那一邊也要有
    return wall; }).map(q => { const p = q.s0 + q.g / 2; return { ...q, at: v ? [p, q.c] : [q.c, p] }; }).sort((a, b) => Math.abs(a.at[1] - b.at[1]) > 0.5 ? a.at[1] - b.at[1] : right ? b.at[0] - a.at[0] : a.at[0] - b.at[0]); };
  const bar = (w, v, o, n = PW) => { const g = Math.min(w.g - 0.5, 4), s = w.s0 + (w.g - g) / 2, t = w.c + o - n / 2; return { ks: w.ks, ...(v ? { x: s, y: t, w: g, h: n } : { x: t, y: s, w: n, h: g }) }; }, fits = (w, o, n = PW) => w.c + o - n / 2 > w.lo - 0.5 && w.c + o + n / 2 < w.hi + 0.5;
  const steps = v => Array.from({ length: 27 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5 * (right && !v ? -1 : 1)); // 沿著 x 挪的時候，右半往反方向試
  const add = (r, e) => { if (r.x > 0.5 && r.y > 0.5 && r.x + r.w < W - 0.5 && r.y + r.h < H - 0.5 && !out.some(q => !q.r && cross(r, q, e)) && free(r)) { out.push(r); return true; } };
  // 同一方向的牆用同一個偏移量，柱子才會排成直線；放不下的地方才各自挪
  { const v = !m.vert, w = walls(v); let best = { o: 0, n: -1 }; for (const o of steps(v)) { const n = w.filter(q => fits(q, o) && free(bar(q, v, o))).length; if (n > best.n) best = { o, n }; }
    for (const q of w) for (const o of [best.o, ...steps(v)]) if (fits(q, o) && add(bar(q, v, o), 1)) break; }
  // 還不到兩根柱子的鍵，用另一個方向的牆、較短的柱子補
  const got = k => out.filter(q => q.ks && q.ks.includes(k)).length, both = [...walls(!!m.vert).map(q => [q, !!m.vert]), ...walls(!m.vert).map(q => [q, !m.vert])];
  for (const n of [PW, 5, 3.5]) for (const [q, v] of both) if (q.ks.some(k => got(k) < 2)) for (const o of steps(v)) if (fits(q, o, n) && add(bar(q, v, o, n), 1.5)) break;
  // 轉過的鍵：柱子跟著鍵轉，貼在自己的四個邊外面
  const tilted = m.keys.filter(k => k.a), pk = tilted.length ? m.keys.map(k => [k, pocketOf(k)]) : [], inside = rim || rectRing(0.5, 0.5, W - 1, H - 1);
  for (const n of [PW, 5, 3.5]) for (const k of tilted) for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (got(k) < (n === PW ? 4 : 2)) for (const o of steps(1)) {
    if (Math.abs(o) + n / 2 > 8.5) continue; const c = turnV(ux * 9.5 - uy * o, uy * 9.5 + ux * o, k.a), ring = sqRing(k.X + c[0], k.Y + c[1], ux ? 2.4 : n, ux ? n : 2.4, k.a); if (!ring.every(q => inRing(q, inside)) || pk.some(([q, b]) => q !== k && convexHit(ring, b.ring || rr(b)))) continue;
    if (add({ ks: [k], ring, ...rr2(ring) }, 0.4)) break;
  }
  // 外框：從中間往兩邊每 19.05 mm 一根，左右對稱
  const E = 0.6, D = RIM - 2 * E, side = n => { const k = Math.floor((n / 2 - 9) / U); return Array.from({ length: 2 * k + 1 }, (_, i) => n / 2 + (i - k) * U - PW / 2); };
  if (m.form) for (const [x, y, dx, dy, L] of m.form.rim) { const ring = pill(x, y, dx, dy, L, D), v = i => ring.map(q => q[i]), x0 = Math.min(...v(0)), y0 = Math.min(...v(1)); add({ ring, x: x0, y: y0, w: Math.max(...v(0)) - x0, h: Math.max(...v(1)) - y0 }, 1); }
  else for (const x of side(W)) for (const y of [E, H - E - D]) add({ x, y, w: PW, h: D }, 1); if (!m.form) for (const y of side(H)) for (const x of [E, W - E - D]) add({ x, y, w: D, h: PW }, 1);
  const all = out.map(({ ks, ...q }) => q); return m.cas ? floorOf(m, all).posts : all;
}

const rr2 = r => { const x = r.map(p => p[0]), y = r.map(p => p[1]), a = Math.min(...x), b = Math.min(...y); return { x: a, y: b, w: Math.max(...x) - a, h: Math.max(...y) - b }; };
// 一塊定位板 → 立體形狀。hw：軸孔寬（由試片選定），其餘孔用同樣的差值補償
function plateShape(m, hw, usb = m.mcu.usb, dw = 0.7) {
  const e = (hw - 14) / 2, holes = [], thru = [], pockets = [], hs = [...m.keys, ...m.encs];
  for (const k of hs) {
    pockets.push(pocketOf(k)); if (isEnc(k)) { holes.push({ x: k.X, y: k.Y, r: ENC.hole + 0.1 + e }); continue; }
    holes.push({ x: k.X - 7 - e, y: k.Y - 7 - e, w: 14 + 2 * e, h: 14 + 2 * e, ...(k.a ? { a: k.a } : {}) }); if (k.s) for (const q of [-1, 1]) holes.push({ x: k.X + q * k.s - 3.375 - e, y: k.Y - 6 - e, w: 6.75 + 2 * e, h: 14 + 2 * e });
  }
  for (const c of m.cut) if (c.screw) thru.push({ x: c.x, y: c.y, r: 1.1 + e, screw: true }); // Pico 的四個孔由 picoShape 開
  const u = usbRoom(m, usb), notch = u && u.cut ? u : null, W = m.W, H = m.H, c = m.mcu, box = (r, e) => ({ x: r.x - e, y: r.y - e, w: r.w + 2 * e, h: r.h + 2 * e }), solids = pockets.flatMap(r => r.ring ? strips(sqRing(r.X, r.Y, 16 + 2 * WALL, 16 + 2 * WALL, r.a)) : [box(r, WALL)]), tilted = pockets.filter(r => r.ring).map(r => turn(sqRing(r.X, r.Y, 16 + 2 * WALL, 16 + 2 * WALL, r.a)));
  solids.push({ x: 0, y: 0, w: W, h: RIM }, { x: 0, y: H - RIM, w: W, h: RIM }, { x: 0, y: 0, w: RIM, h: H }, { x: W - RIM, y: 0, w: RIM, h: H });
  const frame = [rr2(picoBox(m, -13.5, u && !u.cut ? -31.5 : -28, 13.5, 29))]; solids.push(...frame); // 主控四周整片留著，窗另外開
  if (notch) { const L = sideways(notch.side) ? W : H;
    solids.push(swapR(notch.side, { x: notch.x0 - WALL, y: notch.up ? 0 : notch.y - WALL, w: notch.x1 - notch.x0 + 2 * WALL, h: notch.up ? notch.y + WALL : L - notch.y + WALL })); }
  const hold = q => { if (!q.bank) return null; const c = cradleOf(q.diodes.map(d => d.pts), !!q.vert, dw, q.nets.flatMap(n => n.pts.slice(1).map((v, i) => [n.pts[i], v, q.d / 2])).filter(([a, b]) => Math.min(a[0], b[0]) < q.box.x + q.box.w + 12 && Math.max(a[0], b[0]) > q.box.x - 12 && Math.min(a[1], b[1]) < q.box.y + q.box.h + 12 && Math.max(a[1], b[1]) > q.box.y - 12)), hit = r => r.x < c.x + c.w + 0.8 && r.x + r.w > c.x - 0.8 && r.y < c.y + c.h + 0.8 && r.y + r.h > c.y - 0.8; // 撞到別的孔就不做夾座，退回一條托條
    return !c || c.x < 1.5 || c.y < 1.5 || c.x + c.w > q.W - 1.5 || c.y + c.h > q.H - 1.5 || (q.form && !rectRing(c.x - 1.4, c.y - 1.4, c.w + 2.8, c.h + 2.8).every(p => inRing(p, q.form.ring))) || [...q.keys, ...q.encs].some(k => hit(pocketOf(k))) || q.cut.some(z => z.t === 'circle' && z.r < 2 && hit({ x: z.x - z.r, y: z.y - z.r, w: 2 * z.r, h: 2 * z.r })) ? null : c; };
  let cradle = hold(m); if (m.mate) m.mate.cradle = hold(m.mate); if (cradle && notch) { const r = swapR(notch.side, { x: notch.x0 - 0.8, y: notch.up ? -1 : notch.y - 0.8, w: notch.x1 - notch.x0 + 1.6, h: notch.up ? notch.y + 1.8 : 999 }); if (r.x < cradle.x + cradle.w && r.x + r.w > cradle.x && r.y < cradle.y + cradle.h && r.y + r.h > cradle.y) cradle = null; }
  const posts = postsOf(m, thru, notch, cradle); if (cradle) solids.push({ x: cradle.x - 1.4, y: cradle.y - 1.4, w: cradle.w + 2.8, h: cradle.h + 2.8 }); // 外圈留 1.1 mm，鏤空的圓角才不會切到夾座

  const tab = m.cas && m.cas.link && socketGap(m.cas); if (tab) solids.push(rr2(tab.solder)); // 接口缺口的四周不鏤空
  if (m.box) solids.push(m.vert ? { x: 0, y: m.box.y + m.box.h / 2 - 2.5, w: W, h: 5 } : { x: m.box.x + m.box.w / 2 - 2.5, y: 0, w: 5, h: H }); // 托住二極體本體的長條，兩端接到外框
  // 肋條：沿著鍵與鍵的分界線往外接到外框，每格一條，左右對稱的板子肋條也對稱
  const rows = m.rows.map(r => [...r].sort((a, b) => a.X - b.X)), end = r => r[r.length - 1];
  for (let i = 1; i < rows.length; i++) { const [a, b] = [rows[i - 1], rows[i]], yl = (a[0].Y + b[0].Y) / 2, yr = (end(a).Y + end(b).Y) / 2; solids.push({ x: 0, y: yl - RIB / 2, w: Math.min(a[0].X, b[0].X), h: RIB }, { x: Math.max(end(a).X, end(b).X), y: yr - RIB / 2, w: W, h: RIB }); }
    for (const [r, top] of [[rows[0], 1], [rows[rows.length - 1], 0]]) for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], x = a.a || b.a ? (a.X + b.X) / 2 : (a.X + a.w * U / 2 + b.X - b.w * U / 2) / 2; solids.push(top ? { x: x - RIB / 2, y: 0, w: RIB, h: Math.min(a.Y, b.Y) } : { x: x - RIB / 2, y: Math.max(a.Y, b.Y), w: RIB, h: H }); }
  const near = (h, w) => { const r = softRing(w, 0, SOFT); return inRing([h.x, h.y], r) || r.some((p, i) => ptSeg([h.x, h.y], p, r[(i + 1) % r.length]) < h.r + 2); };
  const form = m.form, inner = form && offset([form.ring], -RIM), room = tilted.length ? clip('not', inner || [turn(rectRing(RIM, RIM, W - 2 * RIM, H - 2 * RIM))], tilted) : inner; let wins = null, windows = [];
  if (form && m.look.bio) wins = organic(m, inner, { pockets, thru, notch, cradle, frame: tab ? [...frame, rr2(tab.solder)] : frame, W, H });
  const near2 = v => Math.round(v * 100 + 0.137) / 100, tidyR = r => { const x = near2(form.flip ? W - r.x - r.w : r.x), y = near2(r.y); return { x, y, w: near2(form.flip ? W - r.x : r.x + r.w) - x, h: near2(r.y + r.h) - y }; }, cutout = l => { if (!form) return windowsOf(W, H, l); const o = windowsOf(W, H, l.map(tidyR)); return form.flip ? flipX(o, W) : o; }; // 右半在鏡射後的座標裡算，左右才會完全一樣
  if (!wins) { windows = cutout(solids); if (room) wins = softClip(windows, room); }
  const close = h => wins ? wins.some(w => inRing([h.x, h.y], w) || w.some((p, i) => ptSeg([h.x, h.y], p, w[(i + 1) % w.length]) < h.r + 2)) : windows.some(w => near(h, w)), weak = m.look && m.look.bio && form ? [] : thru.filter(close); // 螺絲孔離視窗太近才補一塊座
  if (weak.length) windows = cutout([...solids, ...weak.map(h => ({ x: h.x - h.r - WALL, y: h.y - h.r - WALL, w: 2 * (h.r + WALL), h: 2 * (h.r + WALL) }))]);
  if (weak.length && room) wins = softClip(windows, room);
  if (wins && !(m.look && m.look.bio)) { const at = thru.filter(h => h.screw && wins.some(w => w.some((p, i) => ptSeg([h.x, h.y], p, w[(i + 1) % w.length]) < 3.1))), disc = at.map(h => circRing(h.x, h.y, 3.4, 48)); if (at.length) wins = wins.flatMap(w => clip('and', [w], disc).length ? openP(clip('not', [w], disc), 1.5).filter(r => area2(r) > 48).map(r => tidy(r)) : [w]); } // 磨圓角的時候可能又靠近螺絲柱，再讓一次
  if (wins) wins = wins.map(w => unknot(w, 0.8));
  const A = r => Math.abs(area2(r)) / 2, sum = a => a.reduce((p, q) => p + q, 0), soft = wins || windows.map(w => softRing(w, 0, SOFT)), bolt = sum(thru.map(h => Math.PI * h.r * h.r)), full = form ? area2(form.ring) / 2 : W * H - 7.7, ring0 = form ? form.ring : frameRing(W, H, 3, 0);
  // 定位板在插座的位置開缺口
  let ring = form && form.ring; if (tab) { const K = m.cas.link, kx = m.cas.flip ? W - K.x : K.x; ring = tidy(clip('not', [turn(ring0)], [tab.ring]).reduce((a, b) => area2(b) > area2(a) ? b : a)).reduce((l, p) => { const q = l[l.length - 1]; if (!q || Math.hypot(p[0] - kx, p[1] - K.y) > 14 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.3) l.push(p); return l; }, []); }
  const pico = picoShape(m, ring || ring0, u), nw = sum(pico.slot.map(A)), body = full - sum(soft.map(A)) - bolt, pLoops = pocketLoops(pockets);
  const cm3 = ((body - nw - sum(holes.map(h => h.r ? Math.PI * h.r * h.r : h.w * h.h))) * LIP + (body - nw - sum(pLoops.map(l => area2(l) / 2)) - sum(pico.floors.map(q => A(q.o) - sum(q.hs.map(A))))) * (THICK - LIP) + sum(posts.map(q => q.ring ? A(q.ring) : q.r ? Math.PI * (q.r ** 2 - q.hole.r ** 2) : q.w * q.h - 0.55)) * (TALL - THICK) + (cradle ? cradleVol(cradle) : 0)) / 1000 - (tab ? 0.18 : 0), slots = cradle ? sum(cradle.slots.map(r => r.w * r.h)) : 0;
  thru.push(...pico.holes);
  return { W, H, holes, thru, pockets, pLoops, posts, cradle, pico, usb: u, windows, soft, ...(ring ? { ring } : {}), ...(wins ? { wins } : {}), ...(form ? { edge: m.look.bio ? 'soft' : undefined } : {}), open: (sum(soft.map(A)) + nw + slots) / (form ? full : W * H), cm3 };
}
// 公差試片：5 個軸孔由小到大，旁邊圓點數就是第幾格。卡扣層、背面挖空、總厚、支撐柱都跟定位板相同
function couponShape() {
  const holes = [], thru = [], pockets = [], posts = [], x0 = 11.5, y = 10.5;
  TRY.forEach((w, i) => { const X = x0 + i * U; holes.push({ x: X - w / 2, y: y - w / 2, w, h: w }); pockets.push(pocketOf({ X, Y: y })); for (let j = 0; j <= i; j++) thru.push({ x: X + (j - i / 2) * 3.2, y: y + 11, r: 1 }); });
  for (let i = 0; i <= 5; i++) posts.push({ x: x0 + (i - 0.5) * U - 1.25, y: y - PW / 2, w: 2.5, h: PW });
  return { W: 2 * x0 + 4 * U, H: y + 14, holes, thru, pockets, posts };
}
// 二極體試片：5 個夾槽由窄到寬，圓點數就是第幾格
function clipShape() {
  const thru = [], x0 = 5, p = 7, y = 8.4, ds = TRYD.map((_, i) => [[x0 + i * p, y - SPAN / 2], [x0 + i * p, y + SPAN / 2]]);
  TRYD.forEach((_, i) => { const n = i + 1, top = Math.min(3, n); for (let j = 0; j < n; j++) { const r = j < 3 ? 0 : 1, m = r ? n - 3 : top, k = r ? j - 3 : j; thru.push({ x: x0 + i * p + (k - (m - 1) / 2) * 1.9, y: y + 8.9 + r * 1.9, r: 0.6 }); } });
  return { W: 2 * x0 + 4 * p, H: y + 13.4, holes: [], thru, pockets: [], posts: [], cradle: cradleOf(ds, true, TRYD) };
}
const volume = tri => tri.reduce((s, [a, b, c]) => s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6, 0);
function stl(tri, name) {
  const b = new ArrayBuffer(84 + tri.length * 50), v = new DataView(b); [...name.replace(/[^\x20-\x7e]/g, '')].slice(0, 79).forEach((c, i) => v.setUint8(i, c.charCodeAt(0))); v.setUint32(80, tri.length, true);
  tri.forEach(([p, q, r], i) => { const o = 84 + i * 50, u = [0, 1, 2].map(k => q[k] - p[k]), w = [0, 1, 2].map(k => r[k] - p[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; [...n.map(x => x / l), ...p, ...q, ...r].forEach((x, k) => v.setFloat32(o + k * 4, x, true)); });
  return new Uint8Array(b);
}
// 板子放不放得進列印平台（可以斜放），四周留 2 mm
const fitsBed = (w, h, bed) => { for (let a = 0; a <= 90; a++) { const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); if (w * c + h * s <= bed - 4 && w * s + h * c <= bed - 4) return a || 0.1; } return 0; };
// 一次給齊：每塊定位板、公差試片、列印說明
function printPack(ms, hw, dw = 0.7, deg = 0, preShapes) {
  const out = {}, two = ms.length > 1, shapes = preShapes || ms.map(m => plateShape(m, hw, undefined, dw));
  ms.forEach((m, i) => { const n = '定位板' + (two ? ['-左半', '-右半'][i] : ''); out[n + '.stl'] = stl(platePrism(shapes[i]), two ? ['left', 'right'][i] : 'plate'); });
  const kase = !!ms[0].cas, firm = ms.map(m => m.cas && m.cas.firm).filter(Boolean); if (kase) ms.forEach((m, i) => { const s = kaseOf(m, shapes[i]); out['底殼' + (two ? ['-左半', '-右半'][i] : '') + '.stl'] = stl(casePrint(m, s), two ? ['case left', 'case right'][i] : 'case'); if (s.lugs.length) out['腳座' + ['-左半', '-右半'][i] + '.stl'] = stl(lugPrint(m, s), ['feet left', 'feet right'][i]); });
  const held = shapes.some(s => s.cradle);
  out['公差試片.stl'] = stl(platePrism(couponShape()), 'fit test'); if (held) out['二極體試片.stl'] = stl(platePrism(clipShape()), 'diode clip test');
  out['列印說明.txt'] = `\ufeff先印「公差試片」${held ? '和「二極體試片」' : ''}，再印定位板${kase ? '，最後印底殼' : ''}。

1. 試片
   五格軸孔由小到大：${TRY.map((w, i) => `${i + 1} 個圓點 = ${w.toFixed(1)} mm`).join('、')}。卡扣結構和定位板完全一樣。
   從 3 個圓點那一格開始試，試片放桌上，軸體從正面（貼平台的那一面）壓到底。
   過關要同時符合三點：
     a. 翻到背面，軸體兩側的卡筍都彈出孔邊。
     b. 裝上鍵帽再拔鍵帽，軸體留在板上不動。
     c. 用手扭軸體，不會晃。
   過關就用這一格。軸體會動，換小一格。壓不進去，換大一格。
   不要一開始就選最小格。孔太緊時，一整排軸體會把定位板往兩邊推，板子會彎。
   如果五格的軸體都會被拔起來，用卡尺量軸孔四周的板厚，應該是 ${LIP.toFixed(1)} mm。超過 1.5 mm，卡筍就扣不住，先檢查首層和層高。
   選好後回產生器「2 定位板」，在「軸孔寬」選那一格，重新存檔。${held ? `

   二極體試片：五格夾槽由窄到寬，${TRYD.map((w, i) => `${i + 1} 個圓點 = ${w.toFixed(1)} mm`).join('、')}。
   只用 1N4148，DO-35 玻璃封裝。接腳拉直，剪成總長 12 mm。
   從 3 個圓點那一格開始，從有齒的那一面把接腳壓到底。壓接腳，不要壓玻璃。
   倒過來輕甩不會掉，就是過關。會掉，換窄一格。壓不到底，換寬一格。
   選好後在產生器點「二極體」，在「夾槽寬」選那一格，重新存檔。` : ''}

2. 列印設定
   方向：檔案已經擺好，正面朝下，不用支撐，不要翻面，也不要鏡像。
   首層 0.2 mm，層高 0.2 mm。這樣卡扣層剛好是 7 層，1.4 mm。這兩個數字不要改，卡扣層的厚度決定軸體扣不扣得住。
   外牆 4 圈，填充 100%。強度是用實心計算的。
   支撐柱是直接往上長的，不需要支撐材。

3. 目前這份檔案
   適用軸體：凱華 Choc V2（十字軸心，矮軸）。MX 高軸、Choc V1 都不能用。
   軸孔寬 ${hw.toFixed(1)} mm。軸孔四周厚 ${LIP} mm（原廠圖：卡筍離板面 1.65 ± 0.10 mm）。其餘地方厚 ${THICK} mm，再厚，軸腳就碰不到銅線。
   ${ms[0].look && ms[0].look.bio ? `鏤空風格：仿生。外框寬 ${RIM} mm，洞和洞之間最窄 ${PM.strut} mm，正面邊緣磨圓 0.8 mm` : `鏤空風格：規則。外框寬 ${RIM} mm，肋條寬 ${RIB} mm`}。軸孔背面四邊各挖深 1 mm，讓卡筍彈得開。
   支撐柱的柱底離板子正面 ${TALL} mm，比 USB 插頭和旋鈕的接腳都高。插頭膠殼的厚度要在 7.5 mm 以內。
   2u 以上的鍵沒有衛星軸，只靠一顆軸，按邊緣會傾斜。
${held ? `   二極體夾座：正面窗口寬 ${2 * DI.slot} mm，邊緣外斜 ${DI.ch} mm。玻璃最長 4.56、最粗 1.91 mm 都放得下（onsemi 與 NXP 原廠圖）。
   夾槽寬 ${dw.toFixed(1)} mm。玻璃低於板面約 1.7 mm。以硬的圓頭計算，直徑 12 mm（成人手指）最多伸進窗口 0.8 mm，直徑 8 mm 最多 1.3 mm，都碰不到玻璃。
   焊點和接腳在背面的凹槽裡，正面有 ${LIP} mm 厚的板子蓋住，從正面摸不到。背面的齒比玻璃高，板子平放時不會壓到玻璃。
` : ''}   主控：Pico 有零件的那一面朝前，從窗口看得到。兩排針腳藏在背面的凹槽裡，正面有 1.4 mm 厚的板子蓋住。凹槽深 1.6 mm，所以有零件那面的針尾要剪到 1.5 mm 以內。
   ${ms[0].form ? '外框、螺絲孔、支撐柱' : '支撐柱'}都跟著目前的走線排。排列、走線、鏤空風格改過，要重新存檔再印，外殼也要跟著改。

${kase ? caseNotes(ms, deg) : `4. 外殼
   底部做成平的，用 M2 螺絲從螺絲柱鎖上去，讓所有支撐柱都貼到底。兩根柱子之間的空隙可以讓線材穿出去。
   還沒做外殼時，放在平的桌面上打字，不要拿在手上用力壓。
`}
5. 強度依據
   結構計算條件：單顆鍵受力 30 N（約 3 公斤）、材料彈性模數 1.9 GPa、實心。
${kase ? `   裝上底殼：${firm.length ? `這份排列最軟的鍵下沉約 ${Math.max(...firm.map(f => f.mm)).toFixed(1)} mm，訂的上限是 ${MAT.ok} mm。` : ''}這是快速估算。和完整結構計算比對過，整塊板最軟的那顆鍵大多高估一到五成，偏保守；單顆鍵的誤差可能到一倍。平常打字的力約是這裡的十分之一。
` : ''}   支撐柱貼著平面時：以 7 種內建範例、多種擺法計算，受力的鍵下沉不到 0.2 mm。
   只鎖螺絲、底下懸空時：會彎 2 到 6 mm，應力 12 到 23 MPa。所以底下一定要有底殼或平面。
   這是計算結果，沒有實際列印測試。
`;
  return out;
}
