const mean = a => a.reduce((p, q) => p + q, 0) / a.length;
// ---- 貼合外框與仿生鏤空 ----
// 多邊形的聯集、交集、縮放用 Clipper（Angus Johnson，Boost Software License 1.0）。座標單位 mm，內部放大一萬倍取整數
const CL = ClipperLib, SCL = 1e4, PM = { rim: 5, strut: 3, cell: 330, snug: 7.5,  screw: 3.4, span: 62 };
const toC = r => { const n = r.length, out = new Array(n); for (let i = 0; i < n; i++) out[i] = { X: Math.round(r[i][0] * SCL), Y: Math.round(r[i][1] * SCL) }; return out; }, fromC = r => { const n = r.length, out = new Array(n); for (let i = 0; i < n; i++) out[i] = [r[i].X / SCL, r[i].Y / SCL]; return out; };
function clip(op, A, B = []) { const c = new CL.Clipper(4), out = new CL.Paths(); if (A.length) c.AddPaths(A.map(toC), 0, true); if (B.length) c.AddPaths(B.map(toC), 1, true); c.Execute({ or: 1, and: 0, not: 2 }[op], out, 1, 1); return out.map(fromC); }
function offset(P, d, tol = 0.012) { if (!P.length) return []; const o = new CL.ClipperOffset(2, tol * SCL), out = new CL.Paths(); o.AddPaths(P.map(toC), 1, CL.EndType.etClosedPolygon); o.Execute(out, d * SCL); return out.map(fromC); }
const areaOf = P => P.reduce((s, r) => s + area2(r) / 2, 0), openP = (P, r, tol) => offset(offset(P, -r, tol), r, tol), closeP = (P, r, tol) => offset(offset(P, r, tol), -r, tol), rr = r => rectRing(r.x, r.y, r.w, r.h);
// 去掉幾乎重疊和幾乎在同一直線上的點
function tidy(r, e = 0.006) { let l = r.filter((p, i) => { const q = r[(i + r.length - 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; }); for (let g = 1; g;) { g = 0; const n = l.length; l = l.filter((p, i) => { if (g || n < 8) return true; const a = l[(i + n - 1) % n], b = l[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 3 && ptSeg(p, a, b) < e) { g = 0; return i % 2 === 0 || ptSeg(p, a, b) > e / 2; } return true; }); } return l; }

// 板子必須蓋到的東西，各自往外留的寬度和長方形外框相同，所以最外側的邊不會跑出去。一律化成矩形。下緣另外算：鍵帽下面固定 EDGE，銅線下面 LOWW
function contentOf(m, flip) {
  const c = m.mcu, ends = c.w > c.h ? [1, 7] : [7, 1], P = [...m.keys.filter(k => !k.a).map(k => [k.X - k.w * U / 2 - 8, k.Y - U / 2 - 8, k.X + k.w * U / 2 + 8, k.Y + lowOf(k)]), ...m.encs.map(k => [k.X - U / 2 - 8, k.Y - U / 2 - 8, k.X + U / 2 + 8, k.Y + lowOf(k)]), [c.x - ends[0], c.y - ends[1], c.x + c.w + ends[0], c.y + c.h + ends[1]]]; // 主控兩個短邊可以貼到板邊 1 mm
  if (m.box) P.push([m.box.x - 7, m.box.y - 7, m.box.x + m.box.w + 7, m.box.y + m.box.h + 7]);
  const n0 = P.length, inside = r => P.some((q, i) => i < n0 && q[0] <= r[0] && q[1] <= r[1] && q[2] >= r[2] && q[3] >= r[3]);
  for (const n of m.nets) for (let i = 1; i < n.pts.length; i++) { const [a, b] = [n.pts[i - 1], n.pts[i]], r = [Math.min(a[0], b[0]) - 7, Math.min(a[1], b[1]) - 7, Math.max(a[0], b[0]) + 7, Math.max(a[1], b[1]) + LOWW]; if (!inside(r)) P.push(r); }
  return P.map(([a, b, c, d]) => [Math.max(0, a), Math.max(0, b), Math.min(m.W, c), Math.min(m.low, d)]).map(r => flip ? [m.W - r[2], r[1], m.W - r[0], r[3]] : r).concat(m.keys.filter(k => k.a).map(k => { const q = turn(sqRing(k.X, k.Y, (k.w - 1) * U + 2 * CAPH, 2 * CAPH, k.a)), c = q.reduce((a, b) => b[1] > a[1] ? b : a), x = c[0] + (k.X - c[0]) * 0.4, y = k.Y + lowOf(k), r = clip('or', [...offset([q], EDGE - SHELL), rectRing(x - 9, y - 7, 18, 7)]); // 最低的角底下留一段平的，磨圓以後才不會少於 EDGE
    return { ring: flip ? flipX(r, m.W)[0] : r[0] }; }));
}
// 左右對稱時外框取兩半的聯集，但下緣各自跟著自己的鍵走：另一半的零件超出這一半下緣的部分切掉
function clipLow(C, own) {
  const R = own.map(r => r.ring ? [Math.min(...r.ring.map(p => p[0])), 0, Math.max(...r.ring.map(p => p[0])), Math.max(...r.ring.map(p => p[1]))] : r), xs = [...new Set(R.flatMap(r => [r[0], r[2]]))].sort((a, b) => a - b), x0 = xs[0], x1 = xs[xs.length - 1];
  const low = x => { const v = Math.max(x0 + 1e-3, Math.min(x1 - 1e-3, x)), l = R.filter(r => r[0] <= v && r[2] >= v).map(r => r[3]); return l.length ? Math.max(...l) : Infinity; };
  return C.flatMap(r => { const [a, b, c, d] = r.ring ? [Math.min(...r.ring.map(p => p[0])), Math.min(...r.ring.map(p => p[1])), Math.max(...r.ring.map(p => p[0])), Math.max(...r.ring.map(p => p[1]))] : r, cut = [a, ...xs.filter(x => x > a + 1e-3 && x < c - 1e-3), c], out = [];
    if (cut.slice(1).every((x, i) => low((cut[i] + x) / 2) >= d - 1e-6)) return [r]; for (let i = 1; i < cut.length; i++) { const e = Math.min(d, low((cut[i - 1] + cut[i]) / 2)); if (e > b + 1) out.push([cut[i - 1], b, cut[i], e]); }
    return r.ring ? clip('and', [r.ring], out.map(([a, b, c, d]) => rectRing(a, b, c - a, d - b))).map(ring => ({ ring })) : out; });
}
// 兩半的鍵在下緣的高低不一樣嗎（鏡射後每 1 mm 比一次）
function lowDiff([a, b]) { const f = (m, fl) => { const K = [...m.keys, ...m.encs].map(k => [(fl ? m.W - k.X : k.X), (k.w - 1) * U / 2 + CAPH, k.Y + lowOf(k)]); return x => Math.max(-1, ...K.filter(q => Math.abs(q[0] - x) < q[1]).map(q => q[2])); }, p = f(a, false), q = f(b, true); for (let x = 0; x < a.W; x++) { const u = p(x), v = q(x); if (Math.abs(u - v) > 0.05) return true; } return false; }
const flipX = (P, W) => P.map(r => r.map(([x, y]) => [W - x, y]).reverse());
// 外框：差不到 snug 的邊先對齊成一直線（下緣只差 1 mm 以內才對齊，不然會超過 EDGE），再把凹角補成大圓弧、凸角磨圓。中間形成的洞一律補滿，要不要鏤空由後面決定
function outlineOf(C, W, H, k) {
  const tilted = C.filter(r => r.ring).map(r => r.ring); C = C.filter(r => !r.ring); // 轉過的鍵照實際形狀包
  for (const [i, s] of [[0, 1], [1, 1], [2, -1], [3, -1]]) { const v = [...new Set(C.map(r => r[i] * s))].sort((a, b) => a - b), to = new Map(); let L = -1e9; for (const x of v) { if (x > L + (i === 3 ? 1 : PM.snug)) L = x; to.set(x, L); } C = C.map(r => { const q = [...r]; q[i] = to.get(r[i] * s) * s; return q; }); }
  const seen = new Set(); C = C.filter(r => { const t = r.map(v => v.toFixed(2)).join(); return !seen.has(t) && seen.add(t); }); C = C.filter((r, i) => !C.some((q, j) => j !== i && q[0] <= r[0] + 1e-6 && q[1] <= r[1] + 1e-6 && q[2] >= r[2] - 1e-6 && q[3] >= r[3] - 1e-6 && (j < i || q.some((v, n) => Math.abs(v - r[n]) > 1e-6))));
  const big = P => P.length ? [P.reduce((a, b) => area2(b) > area2(a) ? b : a)] : [], B = rectRing(0, 0, W, H), U0 = clip('or', [...C.map(([a, b, c, d]) => rectRing(a, b, c - a, d - b)), ...tilted]); let P = closeP(U0, k.close).filter(r => area2(r) > 0);
  for (let R = k.close; P.length > 1 && R < 200; R *= 2) P = closeP(U0, R).filter(r => area2(r) > 0); // 離得太遠的零件也要連成一塊
  P = clip('and', big(P), [B]); const B2 = rectRing(0, 0, W, H + 60); P = clip('not', [B2], openP(clip('not', [B2], P), 5)); // 離長方形不到 10 mm 的縫補平，下緣不補
  P = clip('and', openP(big(P), k.round), [B]); let r = big(P)[0];
  if (k.flow) { const L = r.reduce((s, q, i) => s + Math.hypot(q[0] - r[(i + 1) % r.length][0], q[1] - r[(i + 1) % r.length][1]), 0); r = blur(along0(r, Math.round(L / 1.2)), k.flow); } // 仿生：轉折處再揉順，外框最多縮 0.3 mm
  return tidy(r);
}
// 沿著外框內縮 d 的路徑，每 st mm 一點，從上緣正中央開始，左右對稱的外框就會得到左右對稱的點
function along(ring, d, st, mx) {
  const P = offset([ring], -d); if (!P.length) return []; let r = P.reduce((a, b) => area2(b) > area2(a) ? b : a), h = null; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if ((p[0] > mx) !== (q[0] > mx)) { const y = p[1] + (q[1] - p[1]) * (mx - p[0]) / (q[0] - p[0]); if (!h || y < h[1]) h = [i, y]; } }); if (h) r = [[mx, h[1]], ...r.slice(h[0] + 1), ...r.slice(0, h[0] + 1)];
  const L = r.map((p, i) => Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1])), T = L.reduce((a, b) => a + b, 0), n = Math.max(1, Math.round(T / st)), out = []; let i = 0, s = 0;
  for (let k = 0; k < n; k++) { const t = k * T / n; while (s + L[i] < t) s += L[i++]; const a = r[i], b = r[(i + 1) % r.length], l = L[i] || 1, q = (t - s) / l; out.push([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, (b[0] - a[0]) / l, (b[1] - a[1]) / l]); } return out;
}
// 外框支撐柱的位置：每一格一根，轉彎的地方改用短的
function rimOf(ring, W) { const D = RIM - 1.2, A = along(ring, RIM / 2, 1, W / 2), n = Math.max(3, Math.round(A.length / U)), I = offset([ring], -0.25), ok = (p, l) => I.length && pill(...p, l, D).every(q => inRing(q, I[0])); return Array.from({ length: n }, (_, i) => A[Math.round(i * A.length / n) % A.length]).flatMap(p => { const l = [PW, 5.4, D].find(l => ok(p, l)); return l ? [[...p, l]] : []; }); }
// 螺絲孔：先挑最靠近四個角的位置，再把沿邊距離拉太開的地方補上
function screwsOf(ring, ms, flips, W, H, notch, even, no) {
  const A = along(ring, PM.screw, 1.5, W / 2), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), bad = new Set(), box = (r, e) => A.forEach((p, i) => { if (p[0] > r.x - e && p[0] < r.x + r.w + e && p[1] > r.y - e && p[1] < r.y + r.h + e) bad.add(i); }), out = [];
  ms.forEach((m, j) => { const F = r => flips[j] ? { ...r, x: W - r.x - r.w } : r; box(F(m.mcu), 4.4); if (m.box) box(F(m.box), 4); for (const k of [...m.keys, ...m.encs]) box(F(pocketOf(k)), 3.2);
    const e = 2.85 + m.d / 2; for (const n of m.nets) for (let i = 1; i < n.pts.length; i++) { const [a, b] = [n.pts[i - 1], n.pts[i]].map(q => flips[j] ? [W - q[0], q[1]] : q), x0 = Math.min(a[0], b[0]) - e, x1 = Math.max(a[0], b[0]) + e, y0 = Math.min(a[1], b[1]) - e, y1 = Math.max(a[1], b[1]) + e; A.forEach((p, t) => { if (p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1 && !bad.has(t) && ptSeg(p, a, b) < e) bad.add(t); }); } });
  const ok = A.filter((p, i) => !bad.has(i) && !(notch && inRing(p, notch)) && !(no && no(p[0], p[1]))); if (!ok.length) return [];
  // 左右對稱的板子：螺絲成對放，靠近中線的直接放在中線上
  if (even) { const mid = p => ok.filter(q => Math.abs(q[0] - W / 2) < 0.8).reduce((a, b) => !a || D(b, p) < D(a, p) ? b : a, null), add = s => { const c = Math.abs(s[0] - W / 2) < PM.span / 3 && mid(s); if (c && D(c, s) < PM.span / 2.5) out.push([W / 2, c[1]]); else out.push(s, [W - s[0], s[1]]); }; for (const c of [[0, 0], [0, H]]) add(ok.reduce((a, b) => D(b, c) < D(a, c) - 1e-6 ? b : a)); for (let g = 0; g < 8; g++) { const far = ok.filter(p => p[0] <= W / 2 + 1).map(p => [Math.min(...out.map(q => D(p, q))), p]).reduce((a, b) => b[0] > a[0] + 1e-6 ? b : a, [0]); if (far[0] < PM.span) break; add(far[1]); } return out.map(p => [r3(p[0]), r3(p[1])]); }
  for (const c of [[0, 0], [W, 0], [0, H], [W, H]]) { const s = ok.reduce((a, b) => D(b, c) < D(a, c) - 1e-6 ? b : a); if (!out.some(q => D(q, s) < 30)) out.push(s); }
  for (let g = 0; g < 10; g++) { const far = ok.map(p => [Math.min(...out.map(q => D(p, q))), p]).reduce((a, b) => b[0] > a[0] + 1e-6 ? b : a); if (far[0] < PM.span) break; out.push(far[1]); }
  return out.map(p => [r3(p[0]), r3(p[1])]);
}
// 仿生風格的視窗。右半在鏡射後的座標裡算再翻回來，左右才會完全對稱
const CELLS = new Map();
function organic(m, inner, { pockets, thru, notch, cradle, frame, W, H }) {
  const fl = !!m.form.flip, R = v => Math.round(v * 100 + 0.137) / 100, F = r => fl ? { ...r, x: W - r.x - r.w } : r, q = l => l.map(F).map(r => [r.x, r.y, r.w, r.h].map(R)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]), I = fl ? flipX(inner, W) : inner, c = m.mcu;
  const hard = q([...frame, ...(cradle ? [{ x: cradle.x - 1.4, y: cradle.y - 1.4, w: cradle.w + 2.8, h: cradle.h + 2.8 }] : m.box ? [m.vert ? { x: m.box.x - 2, y: m.box.y + m.box.h / 2 - 2.5, w: m.box.w + 4, h: 5 } : { x: m.box.x + m.box.w / 2 - 2.5, y: m.box.y - 2, w: 5, h: m.box.h + 4 }] : []), ...(notch ? [swapR(notch.side, { x: notch.x0 - WALL, y: notch.up ? 0 : notch.y - WALL, w: notch.x1 - notch.x0 + 2 * WALL, h: notch.up ? notch.y + WALL : 999 })] : [])]);
  const pk = q(pockets.filter(r => !r.ring)), pr = pockets.filter(r => r.ring).map(r => (fl ? flipX([turn(r.ring)], W)[0] : turn(r.ring)).map(p => p.map(R))), sc = q(thru.map(h => ({ x: h.x, y: h.y, w: 0, h: h.r + (h.screw ? WALL : 2.2) }))), ring = I.map(r => r.map(p => p.map(R))), draft = !!m.look.draft, key = JSON.stringify([draft, hard, pk, sc, ring, ...pr]); let w = CELLS.get(key);
  if (!w) { const solid = clip('or', [...offset(pk.map(([x, y, w, h]) => rectRing(x + 0.3, y + 0.3, w - 0.6, h - 0.6)).concat(pr.length ? offset(pr, -0.3) : []), WALL + 0.3), ...hard.map(([x, y, w, h]) => rectRing(x, y, w, h)), ...sc.map(([x, y, , r]) => circRing(x, y, r, 24))].map(r => turn(r))); w = cellsOf(openP(clip('not', ring, solid), 1.3), PM.strut, PM.cell, draft); if (CELLS.size > 40) CELLS.clear(); CELLS.set(key, w); }
  return fl ? flipX(w, W) : w;
}
// 仿生鏤空：把可以挖的區域切成大小接近的細胞，細胞之間留 t 寬的骨架，每個洞再磨成鵝卵石形狀
function cellsOf(F, t, A0, draft) {
  const D2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, out = [], outer = F.filter(r => area2(r) > 0), holes = F.filter(r => area2(r) < 0);
  for (const o of outer) {
    const comp = [o, ...holes.filter(h => inRing(h[0], o))], A = areaOf(comp); if (A < 14) continue; const xs = o.map(p => p[0]), ys = o.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), st = A > 900 ? 2 : 1, S = [];
    for (let y = y0 + st / 2; y < y1; y += st) { const X = []; for (const r of comp) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y)) X.push(r[i][0] + (y - r[i][1]) * (r[j][0] - r[i][0]) / (r[j][1] - r[i][1])); X.sort((a, b) => a - b); for (let x = x0 + st / 2, i = 0; x < x1; x += st) { while (i < X.length && X[i] < x) i++; if (i % 2) S.push([x, y]); } }
    if (!S.length) continue; const n = Math.max(1, Math.round(A / A0), Math.round(Math.hypot(x1 - x0, y1 - y0) / 34)); let C = [S.reduce((a, b) => b[0] + b[1] * 1.3 < a[0] + a[1] * 1.3 ? b : a)], d = S.map(p => D2(p, C[0]));
    while (C.length < Math.min(n, S.length)) { let b = 0; d.forEach((v, i) => { if (v > d[b] + 1e-9) b = i; }); C.push(S[b]); d = d.map((v, i) => Math.min(v, D2(S[i], S[b]))); }
    for (let it = 0; it < 7; it++) { const acc = C.map(() => [0, 0, 0]); for (const p of S) { let b = 0, v = 1e9; for (let i = 0; i < C.length; i++) { const w = D2(p, C[i]); if (w < v - 1e-9) { v = w; b = i; } } acc[b][0] += p[0]; acc[b][1] += p[1]; acc[b][2]++; } C = C.map((c, i) => acc[i][2] ? [acc[i][0] / acc[i][2], acc[i][1] / acc[i][2]] : c); }
    for (const c of C) {
      let poly = [[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x1 + 1, y1 + 1], [x0 - 1, y1 + 1]];
      for (const q of C) if (q !== c) { const L = Math.sqrt(D2(q, c)); if (L < 1e-6) continue; const nx = (q[0] - c[0]) / L, ny = (q[1] - c[1]) / L, w = nx * (q[0] + c[0]) / 2 + ny * (q[1] + c[1]) / 2 - t / 2; poly = half(poly, nx, ny, w); if (poly.length < 3) break; }
      if (poly.length < 3) continue; const bx = [0, 1].map(i => [Math.min(...poly.map(p => p[i])), Math.max(...poly.map(p => p[i]))]), near = r => [0, 1].every(i => Math.min(...r.map(p => p[i])) < bx[i][1] && Math.max(...r.map(p => p[i])) > bx[i][0]); let P = clip('and', [turn(poly)], comp.filter((r, i) => !i || near(r)));
      for (const h of P.filter(r => area2(r) < 0)) { const x = mean(h.map(p => p[0])), y = mean(h.map(p => p[1])); P = clip('not', P, [rectRing(x - t / 2, y0 - 2, t, y1 - y0 + 4), rectRing(x0 - 2, y - t / 2, x1 - x0 + 4, t)]); } // 洞裡有浮空的島，用十字骨架接住
      for (const p of P.filter(r => area2(r) > 0)) for (const e of eggs(p, t)) out.push(...pebble(e, draft));
    }
  }
  // 大洞之間剩下的實心三角地帶，再補小洞
  const rest = out.length && !draft ? openP(clip('not', F, offset(out, t, 0.05)), 2, 0.05) : []; for (const p of rest.filter(r => area2(r) > 50)) if (!rest.some(h => area2(h) < 0 && inRing(h[0], p))) for (const e of eggs(p, t)) out.push(...pebble(e));
  return out;
}
// 半平面 nx·x + ny·y ≤ k 裁多邊形（凸多邊形，或只需要近似時用）
function half(p, nx, ny, k) { const r = [], s = q => nx * q[0] + ny * q[1] - k; p.forEach((a, i) => { const b = p[(i + 1) % p.length], u = s(a), v = s(b); if (u <= 0) r.push(a); if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const w = u / (u - v); r.push([a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]); } }); return r; }
// 有明顯凹角的細胞從凹角切開，切口留骨架，直到每一塊都接近凸的，磨圓後才會是完整的卵形
function eggs(p, t) {
  const out = [], todo = [turn(p)];
  for (let g = 0; todo.length && g < 24; g++) {
    const q = todo.pop(), A = area2(q) / 2; if (A < 20) continue; const h = hull(q), deep = q.reduce((b, v) => { let d = 1e9; for (let i = 0; i < h.length; i++) d = Math.min(d, ptLine(v, h[i], h[(i + 1) % h.length])); return d > b[0] && h.indexOf(v) < 0 && reflex(q, v) ? [d, v] : b; }, [0, null]);
    if (deep[0] < 0.7) { out.push(q); continue; } let best = null; const v = deep[1];
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, nx = Math.cos(a), ny = Math.sin(a), k = nx * v[0] + ny * v[1], r = half(q, nx, ny, k), s = r.length > 2 ? area2(r) / 2 : 0, o = A - s, sc = s + 0.35 * Math.max(0, o - t * 8); const hh = r.length > 2 ? area2(hull(r)) / 2 : 1; const v2 = sc - 1.2 * (hh - s); if (!best || v2 > best[0] + 1e-9) best = [v2, nx, ny, k]; }
    const [, nx, ny, k] = best, R = 400, side = (s, k) => { const c = [nx * k, ny * k], u = [-ny * R, nx * R], w = [-nx * R * s, -ny * R * s]; return turn([[c[0] + u[0], c[1] + u[1]], [c[0] - u[0], c[1] - u[1]], [c[0] - u[0] + w[0], c[1] - u[1] + w[1]], [c[0] + u[0] + w[0], c[1] + u[1] + w[1]]]); };
    todo.push(...clip('and', [q], [side(1, k)]).filter(r => area2(r) > 0), ...clip('and', [q], [side(-1, k + t)]).filter(r => area2(r) > 0));
  }
  return out;
}
const ptLine = (p, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L; };
const reflex = (q, v) => { const i = q.indexOf(v), a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length]; return (v[0] - a[0]) * (b[1] - v[1]) - (v[1] - a[1]) * (b[0] - v[0]) < 0; };
function hull(p) { const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), run = l => { const h = []; for (const q of l) { while (h.length > 1 && X(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; }; return [...run(s), ...run(s.reverse())]; }
function pebble(p, draft) {
  const A = area2(p) / 2; if (A < 20) return []; if (draft) return [blur(along0(p, 40), 6)]; // 拖曳途中只揉順，放開後才磨圓
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.length; i++) { const x = p[i][0], y = p[i][1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const rMax = Math.min(x1 - x0, y1 - y0) / 2;
  let O = null; for (const r of [9, 7.5, 6, 5, 4, 3, 2.2, 1.5]) { if (r > rMax + 0.05 || Math.PI * r * r > A * 1.05) continue; const o = openP([p], r, 0.05).filter(q => area2(q) > 40); if (areaOf(o) > 0.91 * A) { O = o; break; } } if (!O) O = openP([p], 1.2).filter(q => area2(q) > 40);
  return O.flatMap(o => { // 直邊揉成弧線，再裁回原本的細胞裡，骨架不會變細
    const L = o.reduce((s, q, i) => s + Math.hypot(q[0] - o[(i + 1) % o.length][0], q[1] - o[(i + 1) % o.length][1]), 0), n = Math.max(24, Math.round(L / 0.9)); let r = along0(o, n); const it = Math.round(Math.min(40, (n / 14) ** 2 * 1.2)); r = blur(r, it);
    return openP(clip('and', [r], [o]), 1.6, 0.03).filter(q => area2(q) > 40).map(q => tidy(area2(q) > 0.9995 * area2(hull(q)) ? q : closeP([thin(q, 0.004)], 2, 0.03)[0])); }); // 本來就是凸的不必再揉
}
const blur = (r, it) => { const n = r.length; for (let k = 0; k < it; k++) r = r.map((q, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; }); return r; };
const along0 = (r, n) => { const L = r.map((p, i) => Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1])), T = L.reduce((a, b) => a + b, 0), out = []; let i = 0, s = 0; for (let k = 0; k < n; k++) { const t = k * T / n; while (s + L[i] < t) s += L[i++]; const a = r[i], b = r[(i + 1) % r.length], q = (t - s) / (L[i] || 1); out.push([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]); } return out; };
// 直條風格：原本的矩形視窗裁進新外框，角落依大小磨圓
const softClip = (wins, inner) => clip('and', wins.map(w => turn(w)), inner).filter(r => area2(r) > 0).flatMap(p => {
  const A = area2(p) / 2, r0 = [4, 3, 2.5].find(r => areaOf(openP([p], r).filter(q => area2(q) > 24)) > 0.9 * A) || 2, out = []; // 細脖子會被磨斷，斷開的兩塊之間留 RIB 寬
  for (const o of openP([p], r0).filter(q => area2(q) > 24)) out.push(...(out.length ? openP(clip('not', [o], offset(out, RIB)), 2).filter(q => area2(q) > 24) : [o])); return out; }).map(q => tidy(closeP([q], 2).reduce((a, b) => area2(b) > area2(a) ? b : a))); // 實心的尖角也磨圓，首層退縮時才不會交叉
// 算好整把鍵盤的外框、螺絲孔、外框支撐柱的位置，寫回每一塊板。look：{ fit: 外框貼著零件, bio: 仿生鏤空 }。兩半的外框尺寸與主控對稱時，用兩半的聯集，結果一定對稱
function fitForm(ms, look) {
  for (const m of ms) { m.look = look; delete m.form; if (m.pal) { m.mate = m.pal; delete m.pal; } } if (ms.some(m => m.errors.length) || (!look.fit && !look.bio && ms.every(m => m.low > m.H - 0.01))) return;
  const k = look.bio ? { close: 18, round: 8.5, flow: 8 } : { close: 12, round: 6, flow: 5 }, two = ms.length > 1 && (ms[0].duo ??= mirrored(ms[0], ms[1], false)), put = (m, ring, sc, rim, nt, flip) => { m.form = { ring, rim, flip, nt }; m.cut = m.cut.filter(c => !c.screw).map((c, i) => i ? c : { t: 'poly', ring, x: 0, y: 0, w: m.W, h: m.H, r: 0 }).concat(sc.map(([x, y]) => ({ t: 'circle', x, y, r: 1.1, screw: true }))); };
  // g：一起算的板子；i：外框套在哪一塊。外框一律在左半的座標裡算，右半（fl[i]）最後再翻回去
  const ringOf = C => outlineOf(C, ms[0].W, ms[0].H, k), box = m => [[0, 0, m.W, m.low]], go = (ring, g, fl, i, even) => {
    const m = g[i], W = m.W, mine = fl[i] ? flipX([ring], W)[0] : ring, u = usbRoom({ ...m, form: { ring: mine }, cut: m.cut.filter(c => !c.screw) }, m.mcu.usb), nt = u && u.cut ? rr(swapR(u.side, { x: u.x0 - 4, y: u.up ? -9 : u.y - 4, w: u.x1 - u.x0 + 8, h: u.up ? u.y + 13 : 999 })) : null;
    return [screwsOf(ring, g, fl, W, m.H, nt && fl[i] ? flipX([nt], W)[0] : nt, even), look.draft ? [] : rimOf(ring, W)];
  }, lay = (m, ring, sc, rim, nt0, flip) => { const W = m.W, r = flip ? flipX([ring], W)[0] : ring, u = usbRoom({ ...m, form: { ring: r }, cut: m.cut.filter(c => !c.screw) }, m.mcu.usb); put(m, r, flip ? sc.map(([x, y]) => [r3(W - x), y]) : sc, flip ? rim.map(([x, y, dx, dy, l]) => [W - x, y, -dx, dy, l]) : rim, u && u.cut ? rr(swapR(u.side, { x: u.x0 - 4, y: u.up ? -9 : u.y - 4, w: u.x1 - u.x0 + 8, h: u.up ? u.y + 13 : 999 })) : null, flip); };
  if (!two) for (const m of ms) { const ring = outlineOf(look.fit ? (m.even ? [...contentOf(m, false), ...contentOf(m, true)] : contentOf(m, false)) : box(m), m.W, m.H, k), g = m.even ? [m, m] : [m], [s, a] = go(ring, g, [false, true], 0, !!m.even); lay(m, ring, s, a, null, false); }
  else {
    const C = ms.map((m, i) => look.fit ? contentOf(m, i === 1) : box(m)), odd = lowDiff(ms);
    if (!odd) { const ring = ringOf([...C[0], ...C[1]]), [s, a] = go(ring, ms, [false, true], 0, false); ms.forEach((m, i) => lay(m, ring, s, a, null, i === 1)); }
    else ms.forEach((m, i) => { const ring = ringOf([...C[i], ...clipLow(C[1 - i], C[i])]), [s, a] = go(ring, [m], [i === 1], 0, false); lay(m, ring, s, a, null, i === 1); m.form.odd = true; if (m.mate) { m.pal = m.mate; } });
    if (odd) for (const m of ms) delete m.mate; // 下緣不同，兩半的外框和底殼各算各的
  }
}
