// ---- 旋轉過的按鍵 ----
// k.a：順時針角度，繞著自己的中心轉。x、y、w 是轉之前的位置，所以中心永遠是 (x + w/2, y + 0.5)
const turnV = (x, y, a) => { const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [x * c - y * s, x * s + y * c]; };
const angOf = a => { const v = ((+a || 0) % 180 + 180) % 180; return r3(v > 90 ? v - 180 : v); }; // 轉 180° 和沒轉一樣，存成 -90 到 90
const spanOf = k => { // 轉過以後佔的範圍（u）
  if (!k.a) return [k.x, k.y, k.x + k.w, k.y + 1]; const t = k.a * Math.PI / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)), w = (k.w * c + s) / 2, h = (k.w * s + c) / 2, x = k.x + k.w / 2, y = k.y + 0.5; return [x - w, y - h, x + w, y + h];
};
const capPts = (k, e = 0) => { const w = k.w / 2 + e, h = 0.5 + e, x = k.x + k.w / 2, y = k.y + 0.5; return [[-w, -h], [w, -h], [w, h], [-w, h]].map(p => { const q = k.a ? turnV(p[0], p[1], k.a) : p; return [x + q[0], y + q[1]]; }); };
// 兩顆鍵帽是否重疊：分離軸。留 0.02u，貼著排的鍵算出來的小數誤差不算重疊
const capHit = (a, b) => convexHit(capPts(a, -0.01), capPts(b, -0.01));
function convexHit(P, Q) {
  for (const r of [P, Q]) for (let i = 0; i < r.length; i++) { const e = r[(i + 1) % r.length], nx = e[1] - r[i][1], ny = r[i][0] - e[0], f = p => p[0] * nx + p[1] * ny, s = P.map(f), t = Q.map(f); if (Math.max(...s) <= Math.min(...t) || Math.max(...t) <= Math.min(...s)) return false; }
  return true;
}
// 兩個鍵帽邊到邊的距離（u）
function capGap(a, b) {
  if (!a.a && !b.a) return Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - 1, b.y - a.y - 1));
  if (capHit(a, b)) return 0; const P = capPts(a), Q = capPts(b); let m = 1e9; for (const [S, T] of [[P, Q], [Q, P]]) for (const p of S) for (let i = 0; i < 4; i++) m = Math.min(m, ptSeg(p, T[i], T[(i + 1) % 4])); return m;
}
const sqRing = (x, y, w, h, a) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(p => { const q = turnV(p[0], p[1], a); return [x + q[0], y + q[1]]; });
// 轉過的方塊切成 1 mm 高、完全在方塊裡面的橫條，給只會算正矩形的地方用
function strips(r) { const x = r.map(p => p[0]), y = r.map(p => p[1]), out = [], at = v => { const X = []; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if ((p[1] > v) !== (q[1] > v)) X.push(p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1])); }); return [Math.min(...X), Math.max(...X)]; }; for (let v = Math.ceil(Math.min(...y)); v + 1 <= Math.max(...y); v++) { const [a, b] = at(v + 1e-6), [c, d] = at(v + 1 - 1e-6), x0 = Math.ceil(Math.max(a, c)), x1 = Math.floor(Math.min(b, d)); if (x1 - x0 >= 1) { const l = out[out.length - 1]; if (l && l.x === x0 && l.w === x1 - x0) l.h++; else out.push({ x: x0, y: v, w: x1 - x0, h: 1 }); } } return out; }
// 走線先把轉過的鍵當成窄一點的正鍵算（中心相同，內切圓不會相碰），再用 toPins 把鍵旁邊那一小段線改接到真正的接腳
const straight = k => k.a ? { ...k, x: k.x + k.w / 2 - 0.35, w: 0.7, w0: k.w } : k, unstraight = k => { if (k.w0) { k.x = k.cx - k.w0 / 2; k.w = k.w0; delete k.w0; } };

const REACH = 9.3; // 只改這個半徑（mm）以內的線
function toPins(m) {
  if (m.bent || m.errors.length) return m; m.bent = 1; const rk = m.keys.filter(k => k.a); if (!rk.length) return m;
  // 右半在鏡射座標裡算，走法才會和左半一致
  const mir = !!m.mir, fx = mir ? x => m.W - x : x => x, d = m.d, need = d / 2 + 0.7, gap = d + 0.2, core = SW.post + d / 2 + 0.1, a0 = mir ? SW.A2 : SW.A, b0 = mir ? SW.B2 : SW.B, side = !m.vert, byKey = !m.bank;
  const N = m.nets.map(n => ({ n, id: n.id, hi: n.hi, raw: n.raw.map(q => [fx(q[0]), ...q.slice(1)]), pts: n.pts.map(q => [fx(q[0]), q[1]]), was: n.len })), of = new Map(N.map(w => [w.id, w]));
  const J = m.joints.map(j => ({ j, x: fx(j.x), y: j.y, net: j.net })), D = byKey ? m.diodes.map(q => ({ k: q.key, q, pts: q.pts.map(p => [fx(p[0]), p[1]]) })) : [], posts = m.keys.map(k => [fx(k.X), k.Y]);
  // 圓角的弧線有很多小段，比對距離時先簡化（誤差 0.02 mm 以內）
  const thin = p => { if (p.length < 3) return p; const r = [p[0]]; let a = 0; for (let i = 2; i < p.length; i++) { let ok = i - a < 9; for (let j = a + 1; ok && j < i; j++) ok = ptSeg(p[j], p[a], p[i]) < 0.02; if (!ok) { r.push(p[i - 1]); a = i - 1; } } r.push(p[p.length - 1]); return r; };
  for (const w of N) w.th = thin(w.pts); let L = N; // L：目前這顆鍵附近的線
  const dist = (p, l) => { let b = 1e9; for (let i = 1; i < l.length; i++) { const v = ptSeg(p, l[i - 1], l[i]); if (v < b) b = v; } return b; };
  const segGap = (a, b, c, e) => segHit(a, b, c, e) ? 0 : Math.min(ptSeg(a, c, e), ptSeg(b, c, e), ptSeg(c, a, b), ptSeg(e, a, b));
  const curve = raw => round(raw, m.round);
  // 這條線在圓 c 附近要避開的東西。skip：還沒重新走的線，先當作不存在
  function around(w, c, R, skip) {
    const o = { cir: [], same: [], other: [], jo: [] }, inR = (x, y, e) => Math.abs(x - c[0]) < R + e && Math.abs(y - c[1]) < R + e;
    for (const j of J) if (inR(j.x, j.y, 3)) { o.jo.push([j.x, j.y]); if (j.net !== w.id) o.cir.push([j.x, j.y, need]); }
    for (const p of posts) if (inR(p[0], p[1], 4)) o.cir.push([p[0], p[1], core]);
    for (const v of L) if (v !== w && !(skip && skip.has(v))) for (let i = 1; i < v.th.length; i++) { const a = v.th[i - 1], b = v.th[i]; if (Math.max(a[0], b[0]) < c[0] - R - 2 || Math.min(a[0], b[0]) > c[0] + R + 2 || Math.max(a[1], b[1]) < c[1] - R - 2 || Math.min(a[1], b[1]) > c[1] + R + 2) continue; (v.hi === w.hi ? o.same : o.other).push([a, b]); }
    for (const q of D) { const row = 'R' + q.k.row; if (w.id !== row) for (let i = 1; i < q.pts.length; i++) if (inR(q.pts[i][0], q.pts[i][1], 8)) o.same.push([q.pts[i - 1], q.pts[i], 1]); }
    return o;
  }
  // 起點或終點本來就離得比較近的，門檻降到那個距離（不低於合格標準）
  const relax = (o, ends, mar) => ({ jo: o.jo, other: o.other, cir: o.cir.map(q => [q[0], q[1], Math.min(q[2] + mar, Math.max(q[2] + 0.01, Math.min(...ends.map(p => Math.hypot(p[0] - q[0], p[1] - q[1])))))]), same: o.same.map(s => [s[0], s[1], Math.min(gap + mar, Math.max(gap + 0.01, Math.min(...ends.map(p => ptSeg(p, s[0], s[1])))))]) });
  const okSeg = (a, b, o) => { for (const q of o.cir) if (ptSeg(q, a, b) < q[2] - 1e-6) return false; for (const s of o.same) if (segGap(a, b, s[0], s[1]) < s[2] - 1e-6) return false; for (const s of o.other) { const h = segHit(a, b, s[0], s[1]); if (h && o.jo.some(j => Math.hypot(j[0] - h[0], j[1] - h[1]) < 2.1)) return false; } return true; };
  const okPts = (p, o) => { for (let i = 1; i < p.length; i++) if (!okSeg(p[i - 1], p[i], o)) return false; return true; };
  // 0.4 mm 方格上找最短路，再拉直
  const ST = 0.4, n = Math.ceil(2 * (REACH + 0.4) / ST) + 1, flag = new Uint8Array(n * n), G = new Float64Array(n * n), from = new Int32Array(n * n), DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(q => [...q, Math.hypot(...q) * ST]);
  function path(c, S, T, o) {
    if (okSeg(S, T, o)) return [S, T];
    const x0 = c[0] - (n - 1) / 2 * ST, y0 = c[1] - (n - 1) / 2 * ST, X = i => x0 + i % n * ST, Y = i => y0 + (i / n | 0) * ST, cell = p => Math.max(0, Math.min(n - 1, Math.round((p[0] - x0) / ST))) + n * Math.max(0, Math.min(n - 1, Math.round((p[1] - y0) / ST)));
    flag.fill(0); const box = (ax, ay, bx, by, e, fn) => { const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - e - x0) / ST)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + e - x0) / ST)), j0 = Math.max(0, Math.ceil((Math.min(ay, by) - e - y0) / ST)), j1 = Math.min(n - 1, Math.floor((Math.max(ay, by) + e - y0) / ST)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * n + i, x0 + i * ST, y0 + j * ST); };
    for (let i = 0; i < n * n; i++) if (Math.hypot(X(i) - c[0], Y(i) - c[1]) > REACH + 0.3) flag[i] = 1;
    for (const q of o.cir) box(q[0], q[1], q[0], q[1], q[2], (i, x, y) => { if (Math.hypot(x - q[0], y - q[1]) < q[2]) flag[i] = 1; });
    for (const s of o.same) box(s[0][0], s[0][1], s[1][0], s[1][1], s[2], (i, x, y) => { if (!(flag[i] & 1) && ptSeg([x, y], s[0], s[1]) < s[2]) flag[i] |= 1; });
    for (const s of o.other) box(s[0][0], s[0][1], s[1][0], s[1][1], d * 0.9, (i, x, y) => { if (flag[i] & 1) return; const v = ptSeg([x, y], s[0], s[1]); if (v < d * 0.9) flag[i] |= 2; if (v < 0.36 && o.jo.some(j => Math.hypot(j[0] - x, j[1] - y) < 2.3)) flag[i] |= 1; });
    const s = cell(S), t = cell(T); for (const p of [S, T]) box(p[0], p[1], p[0], p[1], 0.75, (i, x, y) => { if (Math.hypot(x - p[0], y - p[1]) < 0.75) flag[i] &= 2; });
    G.fill(1e9); G[s] = 0; from[s] = -1; const heap = [[Math.hypot(X(s) - X(t), Y(s) - Y(t)), s]], push = (f, i) => { let k = heap.length; heap.push([f, i]); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= f) break; heap[k] = heap[p]; k = p; } heap[k] = [f, i]; }, pop = () => { const r = heap[0], z = heap.pop(); if (heap.length) { let k = 0; for (;;) { let q = 2 * k + 1; if (q >= heap.length) break; if (q + 1 < heap.length && heap[q + 1][0] < heap[q][0]) q++; if (heap[q][0] >= z[0]) break; heap[k] = heap[q]; k = q; } heap[k] = z; } return r; };
    while (heap.length) {
      const [f, i] = pop(); if (i === t) break; if (f > G[i] + Math.hypot(X(i) - X(t), Y(i) - Y(t)) + 1e-6) continue; const u = i % n, v = i / n | 0;
      for (const [a, b, l] of DIR) { const p = u + a, q = v + b; if (p < 0 || q < 0 || p >= n || q >= n) continue; const j = q * n + p; if (flag[j] & 1) continue; const g = G[i] + l * (flag[j] & 2 ? 2 : 1); if (g < G[j] - 1e-9) { G[j] = g; from[j] = i; push(g + Math.hypot(X(j) - X(t), Y(j) - Y(t)), j); } }
    }
    if (G[t] > 1e8) return null; const p = [T]; for (let i = from[t]; i >= 0 && i !== s; i = from[i]) p.push([X(i), Y(i)]); p.push(S); p.reverse(); return pull(p, o);
  }
  const pull = (p, o) => { const r = [p[0]]; for (let i = 0; i < p.length - 1;) { let j = p.length - 1; while (j > i + 1 && !okSeg(p[i], p[j], o)) j--; r.push(p[j]); i = j; } return r; };
  // 轉角的圓弧往內側切不超過 0.12 mm
  const arc = (a, b, c) => { const u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]), t = Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))); return Math.min(m.round, 0.24 / Math.max(0.02, Math.sin(t / 2))); };
  const smoothed = p => p.map((q, i) => i && i < p.length - 1 && q.length < 3 ? [q[0], q[1], arc(p[i - 1], q, p[i + 1])] : q);
  // 線在圓裡的那一段。at：要經過的焊點原本的位置（沒有就是路過的線）
  function runs(raw, c, at) {
    const inC = p => Math.hypot(p[0] - c[0], p[1] - c[1]) < REACH, cutAt = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], ex = a[0] - c[0], ey = a[1] - c[1], A = dx * dx + dy * dy, B = 2 * (ex * dx + ey * dy), C = ex * ex + ey * ey - REACH * REACH, q = B * B - 4 * A * C; if (!A || q <= 0) return []; const s = Math.sqrt(q); return [(-B - s) / 2 / A, (-B + s) / 2 / A].filter(t => t > 1e-9 && t < 1 - 1e-9).map(t => [t, [a[0] + dx * t, a[1] + dy * t]]); };
    const ev = []; for (let i = 0; i < raw.length; i++) { if (i) for (const [t, p] of cutAt(raw[i - 1], raw[i])) ev.push({ i: i - 1 + t, p }); } // 依序的進出點
    const out = []; let a = inC(raw[0]) ? { i: 0, end: 1 } : null; for (const e of ev) if (a) { out.push({ a, b: e }); a = null; } else a = e; if (a) out.push({ a, b: { i: raw.length - 1, end: 1 } });
    return out.map(r => ({ E: r.a.end ? null : r.a.p, X: r.b.end ? null : r.b.p, pre: r.a.end ? [] : raw.slice(0, Math.floor(r.a.i) + 1), post: r.b.end ? [] : raw.slice(Math.floor(r.b.i) + 1), mid: raw.slice(Math.ceil(r.a.i), Math.floor(r.b.i) + 1) })).filter(r => !at || dist(at, [r.E, ...r.mid, r.X].filter(Boolean).length > 1 ? [r.E, ...r.mid, r.X].filter(Boolean) : [r.mid[0], r.mid[0]]) < 0.05);
  }
  const MAR = 0.14, fail = [];
  function lay(w, c, at, to, skip) { // 重新走一條線在圓裡的部分；成功就回傳新的 raw
    const r = runs(w.raw, c, at)[0]; if (!r) return null; const o = around(w, c, REACH, skip), leg = (S, T) => { for (const mar of [MAR, 0.03]) { const q = relax(o, [S, T], mar), p = path(c, S, T, q); if (p && okPts(p, relax(o, [S, T], 0.02))) return p; } return null; };
    let mid; if (to) { const u = r.E ? leg(r.E, to) : [to], v = u && (r.X ? leg(to, r.X) : [to]); if (!v) return null; mid = [...u.slice(0, -1), [to[0], to[1], 0], ...v.slice(1)]; } else { if (!r.E || !r.X) return null; mid = leg(r.E, r.X); if (!mid) return null; }
    const a = r.pre.length, raw = smoothed([...r.pre, ...mid, ...r.post]), pts = curve(raw), o2 = relax(o, [r.E, r.X, to].filter(Boolean), 0); if (!okPts(pts.filter(p => Math.hypot(p[0] - c[0], p[1] - c[1]) < REACH), o2)) return null; return { raw, pts };
  }
  for (const k of rk) {
    const c = [fx(k.X), k.Y], RN = REACH + 3; L = N.filter(w => w.th.some((q, i) => i && Math.max(q[0], w.th[i - 1][0]) > c[0] - RN && Math.min(q[0], w.th[i - 1][0]) < c[0] + RN && Math.max(q[1], w.th[i - 1][1]) > c[1] - RN && Math.min(q[1], w.th[i - 1][1]) < c[1] + RN)); const ang = mir ? -k.a : k.a, own = J.filter(j => j.j.key === k && j.j.pin), jA = own.find(j => j.j.pin === 'A'), jB = own.find(j => j.j.pin === 'B'); if (!jA || !jB) continue;
    const wA = of.get(jA.net), wB = of.get(jB.net), dd = D.find(q => q.k === k), keep = () => ({ J: own.map(j => [j.x, j.y]), W: L.map(w => [w.raw, w.pts, w.th]), d: dd && dd.pts }), back = s => { own.forEach((j, i) => { [j.x, j.y] = s.J[i]; }); L.forEach((w, i) => { [w.raw, w.pts, w.th] = s.W[i]; }); if (dd) dd.pts = s.d; }, start = keep(), nA = [jA.x, jA.y], nB = [jB.x, jB.y], ends = []; let best = null;
    for (const q of [0, 1, -1, 2]) for (const sw of [0, 1]) {
      const t = ang + 90 * q, e = angOf(t) , eff = Math.abs(((t % 360) + 540) % 360 - 180), pin = (v, thru) => { const f = thru ? 1 - 0.45 / Math.hypot(...v) : 1, p = turnV(v[0] * f, v[1] * f, t); return [c[0] + p[0], c[1] + p[1]]; };
      const pA = pin(sw ? b0 : a0, side), pB = pin(sw ? a0 : b0, !side); back(start); let ok = true;
      jA.x = pA[0]; jA.y = pA[1]; jB.x = pB[0]; jB.y = pB[1];
      if (dd) { dd.pts = [pB, ...start.d.slice(1)]; for (const s of [[dd.pts[0], dd.pts[1]], [dd.pts[1], dd.pts[2]]]) if (ptSeg(pA, ...s) < need + 0.1 || ptSeg(c, ...s) < SW.post + 0.4) ok = false; if (!ok) continue; }
      const mine = [[wA, nA, pA], [wB, nB, pB]].filter(z => z[0]);
      if (best) { let lb = (sw ? 0.8 : 0) + eff * 0.02; mine.forEach(([w, at, to], i) => { const r = ends[i] ??= runs(w.raw, c, at)[0]; if (r) lb += [r.E, r.X].reduce((s, p) => s + (p ? Math.hypot(p[0] - to[0], p[1] - to[1]) : 0), 0) - len([r.E, ...r.mid, r.X].filter(Boolean)); }); if (lb >= best.cost) continue; } // 直線距離都比目前最好的長，不用試
      const hot = new Set(L.filter(w => w !== wA && w !== wB && ([pA, pB].some(p => dist(p, w.th) < need + 0.02) || dd && w.id !== 'R' + k.row && dd.pts.some((p, i) => i && w.th.some((z, h) => h && segGap(w.th[h - 1], z, dd.pts[i - 1], p) < gap)))));
      const tryAll = (order, skip) => { // 先走自己的兩條，再走被擋到的
        const s = keep(), left = new Set([...skip, ...mine.map(z => z[0])]);
        for (const [w, at, to] of order) { const r = lay(w, c, at, to, new Set([...left].filter(z => z !== w))); if (!r) { back(s); return false; } w.raw = r.raw; w.pts = r.pts; w.th = thin(r.pts); left.delete(w); }
        for (const w of [...skip].sort((a, b) => dist(c, a.th) - dist(c, b.th))) { const r = lay(w, c, null, null, new Set([...left].filter(z => z !== w))); if (!r) { back(s); return false; } w.raw = r.raw; w.pts = r.pts; w.th = thin(r.pts); left.delete(w); }
        return true;
      };
      const rest = new Set(L.filter(w => w !== wA && w !== wB && !w.hi && w.n.kind === 'key' && dist(c, w.th) < REACH - 0.5)); // 路過的單鍵線：擠不下時整束一起讓
      ok = tryAll(mine, hot) || tryAll([...mine].reverse(), hot) || (rest.size > hot.size && (tryAll(mine, new Set([...hot, ...rest])) || tryAll([...mine].reverse(), new Set([...hot, ...rest])))); if (!ok) continue;
      const cost = L.reduce((s, w, i) => s + (w.pts === start.W[i][1] ? 0 : len(w.pts) - len(start.W[i][1]) + (w === wA || w === wB ? 0 : 1.5)), 0) + (sw ? 0.8 : 0) + eff * 0.02;
      if (!best || cost < best.cost - 1e-6) best = { cost, s: keep(), sw, t };
    }
    if (best) { back(best.s); k.sa = r3(mir ? -best.t : best.t); k.sw = best.sw; } else { back(start); const pin = v => { const p = turnV(v[0], v[1], ang); return [c[0] + p[0], c[1] + p[1]]; }; [jA.x, jA.y] = pin(a0); [jB.x, jB.y] = pin(b0); if (dd) dd.pts = [pin(b0), ...start.d.slice(1)]; k.sa = k.a; k.sw = 0; fail.push(k); }
  }
  // 拉直：轉過的鍵附近，拿掉多餘的轉折，同一欄轉過的鍵才會是一條直線
  L = N; for (let it = 0; it < 3; it++) { let hit = 0; for (const w of N) for (let i = 1; i < w.raw.length - 1; i++) {
    const p = w.raw[i]; if (p[2] === 0 || !rk.some(k => Math.hypot(fx(k.X) - p[0], k.Y - p[1]) < REACH + 1)) continue; const a = w.raw[i - 1], b = w.raw[i + 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], R = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2 + 1; if (R > 12) continue; // 只拉直相鄰兩顆鍵之間，外面的線保持橫平豎直
    const o = relax(around(w, mid, R), [a, b], 0.1); if (!okSeg(a, b, o)) continue; const raw = w.raw.filter((_, j) => j !== i).map(q => q.length > 2 && q[2] !== 0 ? [q[0], q[1]] : q), r2 = smoothed2(raw, w.raw), pts = curve(r2); if (!okPts(pts.filter(q => Math.hypot(q[0] - mid[0], q[1] - mid[1]) < R + 2), relax(around(w, mid, R + 2), [a, b], 0))) continue; w.raw = r2; w.pts = pts; w.th = thin(pts); hit++; i--;
  } if (!hit) break; }
  function smoothed2(raw, old) { const had = new Map(old.map(q => [q[0] + ',' + q[1], q])); return raw.map((q, i) => { const h = had.get(q[0] + ',' + q[1]); return h && (h.length < 3 || h[2] === 0) ? h : i && i < raw.length - 1 ? [q[0], q[1], arc(raw[i - 1], q, raw[i + 1])] : [q[0], q[1]]; }); }
  for (const j of J) { j.j.x = fx(j.x); j.j.y = j.y; } for (const q of D) q.q.pts = q.pts.map(p => [fx(p[0]), p[1]]);
  for (const w of N) { w.n.raw = w.raw.map(q => [fx(q[0]), ...q.slice(1)]); w.n.pts = w.pts.map(q => [fx(q[0]), q[1]]); w.n.len = len(w.n.pts); }
  if (fail.length) m.stuck = fail.map(k => k.id); return m;
}
