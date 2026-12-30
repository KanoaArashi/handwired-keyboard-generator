// ---- 底殼 ----
// 定位板坐進底殼，四周留 gap。座標和定位板相同：z = 0 是定位板正面，往下為正；D 是殼底。左右兩半都在左半的方向計算（內側 = 右邊），右半最後再翻過去
// 高度由最高的零件決定。GX12 航插：螺帽對邊 15、對角 17，面板孔 12.2，面板最厚 4.4 mm。Type-C 轉接板：板厚 1.6、母座高 3.2，插頭外殼最大 12.35 × 6.5 mm
const CS = { gap: 0.3, wall: 3, floor: 3, top: 3.4, strut: 4, pad: 3, padR: 5.2, padD: 0.8, ear: 12, earR: 8.6, earO: 6.2, nut: 5.6, foot: 10 }, M2L = [12, 14, 16, 20, 25], M6L = [20, 25, 30, 35, 40, 45, 50, 60, 70, 80];
const LINKS = { gx: { name: '三孔航插 GX12-3' }, usbc: { name: 'Type-C 轉接板' } }, CB = { w: 20.4, l: 14 };
const up2 = v => Math.ceil(v * 5 - 1e-6) / 5, hexRing = (x, y, af, a0 = 0) => Array.from({ length: 6 }, (_, i) => { const t = a0 + i * Math.PI / 3, r = af / Math.sqrt(3); return [x + r * Math.cos(t), y + r * Math.sin(t)]; });
// 沿著一圈外框的距離 s：位置、方向、朝外的法線
function track(R) {
  const n = R.length, S = [0]; R.forEach((p, i) => { const q = R[(i + 1) % n]; S.push(S[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }); const L = S[n];
  const pt = s => { s = ((s % L) + L) % L; let a = 0, b = n - 1; while (a < b) { const c = (a + b + 1) >> 1; if (S[c] <= s) a = c; else b = c - 1; } const p = R[a], q = R[(a + 1) % n], l = S[a + 1] - S[a] || 1, t = (s - S[a]) / l, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, u, n: [u[1], -u[0]] }; };
  const flat = (s, h) => { const a = pt(s - h), b = pt(s + h), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = [(b.x - a.x) / l, (b.y - a.y) / l]; let e = 0; for (let t = -h; t <= h; t += 0.5) { const q = pt(s + t); e = Math.max(e, Math.abs((q.x - a.x) * u[1] - (q.y - a.y) * u[0])); } return { e, u, n: [u[1], -u[0]] }; };
  // 從 (x, y) 朝 (dx, dy) 射出去，打到外框的位置
  const hit = (x, y, dx, dy) => { let b = null; R.forEach((p, i) => { const q = R[(i + 1) % n], ex = q[0] - p[0], ey = q[1] - p[1], k = dx * ey - dy * ex; if (Math.abs(k) < 1e-9) return; const t = ((p[0] - x) * ey - (p[1] - y) * ex) / k, v = ((p[0] - x) * dy - (p[1] - y) * dx) / k; if (t > 0 && v >= 0 && v < 1 && (!b || t < b.t)) b = { t, s: S[i] + v * (S[i + 1] - S[i]) }; }); return b; };
  return { R, S, L, pt, flat, hit };
}
const wrap = (d, L) => { d = ((d % L) + L) % L; return d > L / 2 ? L - d : d; };
const outside = (p, h) => { let d = 0, inn = true; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l < -1e-6) inn = false; } if (inn) return 0; d = 1e9; for (let i = 0; i < h.length; i++) d = Math.min(d, ptSeg(p, h[i], h[(i + 1) % h.length])); return d; };
// 決定底殼的高度、接口、腳、USB 開口，寫進每一塊板的 m.cas。o：{ on, link, side, bw, bl }
function planCase(ms, o) {
  for (const m of ms) delete m.cas; if (!o.on || ms.some(m => m.errors.length)) return; const two = ms.length > 1, pair = two && mirrored(ms[0], ms[1], false);
  for (const [g, fl] of pair ? [[ms, [false, true]]] : ms.map((m, i) => [[m], [two && i === 1]])) { const c = designCase(g, fl, two, o); g.forEach((m, i) => { m.cas = { ...c, flip: fl[i] }; }); }
}
function designCase(g, fl, two, o) {
  const m = g[0], { W, H } = m, F = (q, r) => fl[g.indexOf(q)] ? { ...r, x: W - r.x - (r.w || 0) } : r, r0 = m.form ? m.form.ring : frameRing(W, H, 3, 0), ring = turn(fl[0] ? flipX([r0], W)[0] : r0), kind = two ? (LINKS[o.link] ? o.link : 'gx') : '', bw = o.bw || CB.w, bl = o.bl || CB.l, notes = [];
  const wz = THICK + 2 * m.d + 0.4, C = { kind, bw, bl, W, H, ring, notes }; // wz：銅線最低點再留 0.4
  if (kind === 'gx') { C.zc = up2(wz + 8.6); C.D = up2(C.zc + 9.8); } else if (kind === 'usbc') { C.D = up2(wz + 6.8) + CS.floor; C.zc = C.D - CS.floor - 5.2; } else C.D = 14.4;
  C.F = C.D - CS.floor; C.bolt = [...M2L].reverse().find(l => l <= C.D - 0.4 + 1e-6); C.zn = C.bolt - 2.2;
  const O = C.O = tidy(turn(closeP(offset([ring], CS.gap + CS.wall), 5).reduce((a, b) => area2(b) > area2(a) ? b : a))), T = track(O), scr = m.cut.filter(c => c.screw).map(c => F(m, { x: c.x, y: c.y })), E = CS.wall;
  // 主控的 USB 開口
  const u = F(m, m.mcu), side = fl[0] ? { left: 'right', right: 'left' }[m.mcu.usb] || m.mcu.usb : m.mcu.usb, dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[side], cx = u.x + u.w / 2, cy = u.y + u.h / 2, bh = Math.max(u.w, u.h) / 2;
  // 插頭寬 12.5，從主控一路通到外面。牆只要落在這條通道裡就要開口；外框在這裡轉彎時，開口會比較長
  const inWay = (x, y) => { const a = (x - cx) * dir[0] + (y - cy) * dir[1], b = Math.abs((x - cx) * dir[1] - (y - cy) * dir[0]); return a > bh && a < bh + 40 && b < 6.25; }, hitS = []; for (let s = 0; s < T.L; s += 0.25) { const p = T.pt(s); if ([0, 1.5, 3].some(t => inWay(p.x - p.n[0] * t, p.y - p.n[1] * t))) { const l = hitS[hitS.length - 1]; if (l && s - l[1] < 6) l[1] = s; else hitS.push([s, s]); } }
  if (hitS.length > 1 && hitS[0][0] < 6 && T.L - hitS[hitS.length - 1][1] < 6) { hitS[0][0] = hitS.pop()[0] - T.L; } const uh = T.hit(cx, cy, ...dir), tip = T.pt(uh.s); C.usb = (hitS.length ? hitS : [[uh.s - 6.25, uh.s + 6.25]]).map(([a, b]) => ({ s: (a + b) / 2, w: (b - a) / 2 + 0.15 })); if (C.usb.some(q => q.w > 12)) notes.push('USB 的出口剛好在外框的轉角，側壁開口會比較長。把主控往旁邊挪，讓 USB 對著直邊比較牢。'); const offUsb = (s, e) => C.usb.every(q => wrap(s - q.s, T.L) > q.w + e);
  // 接口：外框夠直、裡面沒有螺絲柱、主控、按鍵、旋鈕的地方，離主控的 USB 端最近的一處
  const ks = g.flatMap(q => [...q.keys, ...q.encs].map(k => F(q, { x: k.X, y: k.Y }))).map(q => [q.x, q.y]), notes0 = notes.length, xIn = Math.max(...O.map(p => p[0])), place = lim => { notes.length = notes0; C.link = null;
  if (kind) {
    const hw = kind === 'gx' ? 9.4 : bw / 2 + 4.4, deep = kind === 'gx' ? 18 : bl + 2.6, near = kind === 'gx' ? 4.4 : 8.5, pk = g.flatMap(q => q.keys.map(k => F(q, pocketOf(k)))), en = g.flatMap(q => q.encs.map(k => F(q, pocketOf(k)))), mc = g.map(q => F(q, q.mcu));
    const find = (want, tol) => { let best = null; for (let s = 0; s < T.L; s += 1) { const p = T.pt(s); if (p.x > lim) continue; const f = T.flat(s, kind === 'gx' ? 9.2 : bw / 2 + 0.5), d = want === 'back' ? -f.n[1] : f.n[0]; if (d < 0.97 || f.e > tol) continue; if (!offUsb(s, kind === 'gx' ? 12.5 : 11)) continue;
        const loc = (x, y) => [(x - p.x) * f.u[0] + (y - p.y) * f.u[1], -((x - p.x) * f.n[0] + (y - p.y) * f.n[1]) - E], over = (r, h, n0, n1, e) => { const c = rectRing(r.x - e, r.y - e, r.w + 2 * e, r.h + 2 * e).map(q => loc(...q)), a = c.map(q => q[0]), b = c.map(q => q[1]); return Math.max(...a) > -h && Math.min(...a) < h && Math.max(...b) > n0 && Math.min(...b) < n1; };
        if (scr.some(q => { const [t, n] = loc(q.x, q.y); return Math.abs(t) < hw + 4.3 && n < deep + 4.3; }) || en.some(r => over(r, hw, 0, deep, 0.5)) || pk.some(r => over(r, hw, 0, near, 0)) || mc.some(r => over(r, hw, 0, near, 0.6))) continue;
        const v = Math.hypot(p.x - tip.x, p.y - tip.y) + (mc.some(r => over(r, hw, near, deep, 0)) ? 25 : 0) + f.e * 20; if (!best || v < best.v) best = { v, s, x: p.x, y: p.y, u: f.u, n: f.n, e: f.e, hw, deep }; } return best; };
    const a = o.side === 'inner' ? ['inner', 'back'] : ['back', 'inner']; let L = null, at = ''; for (const tol of [0.12, 0.22]) for (const w of a) if (!L && (L = find(w, tol))) at = w; C.link = L; if (L) L.side = at; if (!L) notes.push('這個排列找不到放接口的直邊。'); else if (at !== a[0]) notes.push(a[0] === 'back' ? '後側放不下接口，改放內側。' : '內側放不下接口，改放後側。');
  }
  // 腳：外側兩個軟墊；內側兩個耳朵鎖調整腳。位置選到按鍵都落在四個支點之內
  const xs = O.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), ys = O.map(p => p[1]), ins = offset([O], -(CS.padR + 3.2), 0.05), Lk = C.link;
  const okPad = (x, y) => ins.some(r => inRing([x, y], r)) && !scr.some(q => Math.hypot(q.x - x, q.y - y) < CS.padR + 4) && !(Lk && Math.abs((x - Lk.x) * Lk.u[0] + (y - Lk.y) * Lk.u[1]) < Lk.hw + CS.padR + 1 && -((x - Lk.x) * Lk.n[0] + (y - Lk.y) * Lk.n[1]) < Lk.deep + CS.padR + 4);
  const bad = h => { let a = 0, s = 0; for (const k of ks) { const d = outside(k, h); a = Math.max(a, d); s += d; } return a * 3 + s * 0.2; }, col = x => { const v = []; for (let y = Math.min(...ys); y <= Math.max(...ys); y += 1) if (okPad(x, y)) v.push(y); return v.length ? [v[0], v[v.length - 1]] : null; };
  const pads = () => { let b = null; for (let i = 0; i < (x1 - x0) * 0.45; i++) { const x = x0 + 8.5 + i, y = col(x); if (!y || y[1] - y[0] < 40) continue; const v = bad(turn(hull([[x, y[0]], [x, y[1]], [x1, Math.max(...ys)], [x1, Math.min(...ys)]]))) + i * 0.15 - (y[1] - y[0]) * 0.1; if (!b || v < b.v) b = { v, p: [[x, y[0]], [x, y[1]]] }; } return b ? b.p : []; };
  // 平放的軟墊：往各個斜角找最遠的位置，選按鍵都落在範圍內的組合
  const G4 = []; for (let x = x0; x <= x1; x += 3) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 3) if (okPad(x, y)) G4.push([x, y]);
  const far = (sx, sy) => [20, 45, 70].map(a => { const cx = sx * Math.cos(a * Math.PI / 180), cy = sy * Math.sin(a * Math.PI / 180); return G4.reduce((p, q) => q[0] * cx + q[1] * cy > p[0] * cx + p[1] * cy + 1e-9 ? q : p); });
  const corner = fixed => { if (!G4.length) return []; let b = null; const R = [far(1, -1), far(1, 1)], Lf = fixed ? [[fixed[0]], [fixed[1]]] : [far(-1, -1), far(-1, 1)]; for (const p of Lf[0]) for (const q of Lf[1]) for (const u of R[0]) for (const v of R[1]) { const P = [p, q, u, v], h = turn(hull(P)); if (Math.hypot(u[0] - v[0], u[1] - v[1]) < 30) continue; const w = bad(h) - area2(h) / 4000; if (!b || w < b.w) b = { w, P }; } return b ? b.P : []; };
  C.pads = two ? pads() : corner(); C.flat = two && C.pads.length ? corner(C.pads).slice(2) : []; C.ears = [];
  if (two && C.pads.length) {
    const Q = []; for (let s = 0; s < T.L; s += 2) { const p = T.pt(s), f = T.flat(s, 8); const q0 = f.n[0] >= 0.93 ? 0 : Math.abs(f.n[1]) > 0.97 && p.x > x1 - 32 ? 6 : -1; if (q0 < 0 || f.e > 1.6 || !offUsb(s, 17) || (Lk && wrap(s - Lk.s, T.L) < Lk.hw + 16)) continue; Q.push({ s, w: q0, p, x: p.x + f.n[0] * CS.earO, y: p.y + f.n[1] * CS.earO, n: f.n }); }
    let b = null; for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) { const h = Math.abs(Q[i].y - Q[j].y); if (h < 32) continue; const v = bad(turn(hull([...C.pads, [Q[i].x, Q[i].y], [Q[j].x, Q[j].y]]))) - h * 0.08 + Q[i].w + Q[j].w; if (!b || v < b.v) b = { v, q: [Q[i], Q[j]].sort((a, b) => a.y - b.y) }; }
    if (b) C.ears = b.q.map(q => ({ ...q, ring: earRing(q, O) })); else notes.push('內側的直邊太短，放不下兩支調整腳。');
  }
  return !two || C.ears.length; }; if (!place(1e9) && kind && !place(xIn - 48)) place(1e9); // 接口擋到調整腳的位置時，把接口往外側挪
  const sup = [...C.pads, ...(C.ears.length ? C.ears.map(q => [q.x, q.y]) : C.flat)]; C.out = sup.length > 2 ? Math.max(...ks.map(k => outside(k, turn(hull(sup))))) : 0; return C;
}
// 耳朵：圓和外牆之間用大圓弧接起來
function earRing(q, O) { const box = [rectRing(q.p.x - 24, q.p.y - 24, 48, 48)], a = closeP(clip('or', [turn(circRing(q.x, q.y, CS.earR, 60))], clip('and', [O], box)), 7), r = clip('not', clip('and', a, [rectRing(q.p.x - 23, q.p.y - 23, 46, 46)]), offset([O], -1)); return tidy(openP(r, 0.55, 0.02).filter(p => inRing([q.x, q.y], p))[0]); }
// 墊高角度 deg 時，每支調整腳從殼底伸出多少、螺桿要多長。底座本身高 CS.foot
function legsOf(c, deg) { const t = Math.tan(deg * Math.PI / 180); return c.ears.map(q => { const p = CS.pad + t * (q.x - c.pads[0][0]), need = CS.ear + 5 + p - CS.foot; return { p, need, bolt: M6L.find(l => l >= need) || M6L[M6L.length - 1] }; }); }
const minTilt = c => c.ears.length ? Math.max(...c.ears.map(q => Math.atan2(CS.foot - CS.pad, q.x - c.pads[0][0]) * 180 / Math.PI)) : 0;

// 一疊水平切片。每片 { z0, z1, add, cut }，同一高度先聯集再挖
function stack(items) {
  const zs = [...new Set(items.flatMap(q => [q.z0, q.z1]).map(z => +z.toFixed(4)))].sort((a, b) => a - b), tri = []; let vol = 0;
  for (let k = 1; k < zs.length; k++) { const a = zs[k - 1], b = zs[k], on = items.filter(q => q.z0 < b - 1e-6 && q.z1 > a + 1e-6), A = on.flatMap(q => q.raw ? q.add : (q.add || []).map(r => turn(r))), X = on.flatMap(q => q.cut || []).map(r => turn(r)); if (!A.length) continue; let P = clip('or', A); if (X.length) P = clip('not', P, X); vol += areaOf(P) * (b - a); slab(P, a, b, tri); }
  return { tri, vol: vol / 1000 };
}
// 去掉離直線不到 e 的點（Douglas–Peucker），檔案才不會太大
function thin(r, e) {
  const n = r.length; if (n < 9) return r; let far = 0, d0 = 0; r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > d0) { d0 = d; far = i; } }); const keep = new Uint8Array(n); keep[0] = keep[far] = 1;
  const go = [[0, far], [far, n]]; while (go.length) { const [a, b] = go.pop(); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = ptSeg(r[i], r[a], r[b % n]); if (d > m) { m = d; k = i; } } if (m > e) { keep[k] = 1; go.push([a, k], [k, b]); } } const o = r.filter((p, i) => keep[i]); return o.length > 2 ? o : r;
}
function slab(P, a, b, tri) {
  const R = P.map(r => thin(tidy(r), 0.02)).filter(r => r.length > 2 && Math.abs(area2(r)) > 0.04), out = R.filter(r => area2(r) > 0), hol = R.filter(r => area2(r) < 0), own = new Map(out.map(r => [r, []]));
  for (const h of hol) { const o = out.filter(r => inRing(h[0], r)).sort((x, y) => area2(x) - area2(y))[0]; if (o) own.get(o).push(h); }
  for (const [o, hs] of own) { fillRing(o, hs, a, false, tri); fillRing(o, hs, b, true, tri); wallRing(o, false, a, b, tri); for (const h of hs) wallRing(h, true, a, b, tri); }
}
// 側壁：把牆攤平成長條，在 (s, z) 平面上挖洞，再捲回外框。holes 是 (s, z) 的圈，bev 是外側洞緣斜進去的量。外框第一點是接縫，不能有洞跨過
function wallShell(O, I, z0, z1, holes, bev, tri) {
  const T = track(O), n = O.length, snap = new Map(), q3 = v => Math.round(v * 200) / 200; T.S.forEach(s => { for (const d of [-1, 0, 1]) snap.set(Math.round(s * 200) + d, s); }); const sn = v => snap.get(Math.round(v * 200)) ?? q3(v), fix = r => r.map((p, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], ds = b[0] - a[0], dz = b[1] - a[1], g = Math.round(p[0]); return Math.abs(ds) > 0.9 * Math.abs(dz) && Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(b[0] - p[0], b[1] - p[1])) > 0.95 ? [sn(g), p[1] + (sn(g) - p[0]) * dz / ds] : [sn(p[0]), p[1]]; }); // 點沿著洞緣滑到每 1 mm 的格線上，三角面才不會太多
  const hs = holes.map(h => { const r = turn(h.r), e = h.bev === false ? 0 : bev; return [fix(e ? grown(r, e) : r), fix(r)]; }), G = [0, 1].map(k => hs.map(h => h[k])), S = [...new Set([...T.S, ...hs.flat().flatMap(r => r.map(p => p[0]))])].sort((a, b) => a - b), at = new Map(S.map((s, i) => [s, i]));
  const seg = []; { let i = 0; S.forEach((s, k) => { while (i < n - 1 && T.S[i + 1] <= s + 1e-9 && k < S.length - 1) i++; seg.push(i); }); }
  const P = (s, z, t) => { const k = at.get(s), i = k === S.length - 1 ? 0 : seg[k], f = k === S.length - 1 ? 0 : (s - T.S[i]) / (T.S[i + 1] - T.S[i]), j = (i + 1) % n, a = O[i], b = O[j], c = I[i], d = I[j], w = t / CS.wall, x0 = a[0] + (b[0] - a[0]) * f, y0 = a[1] + (b[1] - a[1]) * f, x1 = c[0] + (d[0] - c[0]) * f, y1 = c[1] + (d[1] - c[1]) * f; return [x0 + (x1 - x0) * w, y0 + (y1 - y0) * w, z]; };
  // 每條洞緣在所有直線 S 上切開
  const cutUp = (a, b) => { const i = at.get(a[0]), j = at.get(b[0]), o = [a]; if (i < j) for (let k = i + 1; k < j; k++) o.push([S[k], a[1] + (b[1] - a[1]) * (S[k] - a[0]) / (b[0] - a[0])]); else for (let k = i - 1; k > j; k--) o.push([S[k], a[1] + (b[1] - a[1]) * (S[k] - a[0]) / (b[0] - a[0])]); o.push(b); return o; };
  const depth = [0, bev ? Math.min(0.8, bev * 1.3) : 0], edges = G.map(R => R.map(r => r.map((p, i) => cutUp(p, r[(i + 1) % r.length]))));
  for (const [k, t] of [[0, 0], [1, CS.wall]]) {
    const E = Array.from({ length: S.length }, () => []), pts = Array.from({ length: S.length }, () => []); for (const r of edges[k]) for (const e of r) for (let i = 1; i < e.length; i++) { const [a, b] = [e[i - 1], e[i]], ia = at.get(a[0]), ib = at.get(b[0]); pts[ia].push(a[1]); if (ia === ib) continue; E[Math.min(ia, ib)].push(ia < ib ? [a[1], b[1]] : [b[1], a[1]]); }
    for (let i = 0; i < S.length - 1; i++) { const e = E[i].sort((a, b) => a[0] + a[1] - b[0] - b[1]), lim = [[z0, z0], ...e, [z1, z1]];
      for (let j = 0; j < lim.length; j += 2) { const lo = lim[j], hi = lim[j + 1], ch = (c, u, v) => [u, ...[...new Set(pts[c])].filter(z => z > u + 1e-9 && z < v - 1e-9).sort((a, b) => a - b), ...(v > u + 1e-9 ? [v] : [])], A = ch(i, lo[0], hi[0]), B = ch(i + 1, lo[1], hi[1]); let a = 0, b = 0;
        while (a < A.length - 1 || b < B.length - 1) { const adv = b >= B.length - 1 || (a < A.length - 1 && A[a + 1] < B[b + 1]), pa = P(S[i], A[a], t), pb = P(S[i + 1], B[b], t), pc = adv ? P(S[i], A[++a], t) : P(S[i + 1], B[++b], t); tri.push(k ? [pb, pa, pc] : [pa, pb, pc]); } } }
  }
  for (let i = 0; i < S.length - 1; i++) { const a = [0, CS.wall].map(t => P(S[i], z0, t)), b = [0, CS.wall].map(t => P(S[i + 1], z0, t)), c = [0, CS.wall].map(t => P(S[i], z1, t)), d = [0, CS.wall].map(t => P(S[i + 1], z1, t)); tri.push([a[0], b[1], b[0]], [a[0], a[1], b[1]], [c[0], d[0], d[1]], [c[0], d[1], c[1]]); }
  // 洞的內壁：外側的圈（外斜）接到 depth，再直直通到內側
  const band = (A, ta, B, tb) => { let i = 0, j = 0; const la = A.length - 1, lb = B.length - 1; while (i < la || j < lb) { const adv = j >= lb || (i < la && (i + 1) / la <= (j + 1) / lb), p = P(A[i][0], A[i][1], ta), q = P(B[j][0], B[j][1], tb), r = adv ? P(A[++i][0], A[i][1], ta) : P(B[++j][0], B[j][1], tb); tri.push([q, p, r]); } };
  edges[0].forEach((r, h) => r.forEach((e, i) => { const f = edges[1][h][i]; const lv = hs[h][0] !== hs[h][1] && bev && holes[h].bev !== false; if (lv) { band(e, 0, f, depth[1]); band(f, depth[1], f, CS.wall); } else band(e, 0, f, CS.wall); }));
}
// 牆頂一圈：外緣照 prof 的輪廓收邊
function rimShell(O, I, prof, z1, tri) {
  const lv = [...prof.filter(p => p[0] < z1), [z1, 0]].map(([z, e]) => [z, grown(O, -e)]), n = O.length, Q = (a, b, c, d) => tri.push([a, b, c], [a, c, d]);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (let k = 1; k < lv.length; k++) { const [za, A] = lv[k - 1], [zb, B] = lv[k]; Q([...A[i], za], [...A[j], za], [...B[j], zb], [...B[i], zb]); } const [z0, A] = lv[0], B = lv[lv.length - 1][1]; Q([...I[i], z0], [...I[j], z0], [...A[j], z0], [...A[i], z0]); Q([...B[i], z1], [...B[j], z1], [...I[j], z1], [...I[i], z1]); Q([...I[j], z0], [...I[i], z0], [...I[i], z1], [...I[j], z1]); }
}
// 側面的洞。segs：牆上可以挖的區段 [a, b]，zt 到 zb 是可以挖的高度
function sideHoles(segs, zt, zb, bio) {
  const out = [], h = zb - zt;
  for (const [a, b] of segs) {
    const L = b - a; if (L < 11) continue;
    if (!bio) { const n = Math.max(1, Math.round(L / U)), p = L / n; for (let i = 0; i < n; i++) out.push(softRing(rectRing(a + i * p + CS.strut / 2, zt, p - CS.strut, h), 0, Math.min(SOFT, h / 2 - 0.05))); continue; }
    // 仿生：斜的骨架，寬窄交錯；牆夠高時上下兩排錯開
    const t = PM.strut, x0 = a + 1.2, x1 = b - 1.2, tall = h > 12, n = Math.max(1, Math.round((x1 - x0) / (tall ? 15.5 : 14))), w = Array.from({ length: n }, (_, i) => [1, 1.28, 0.86, 1.14][i % 4]), sum = w.reduce((p, q) => p + q, 0); let x = x0; const X = [x0, ...w.map(v => x += v * (x1 - x0) / sum)], lean = i => i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * h * (tall ? 0.2 : 0.28);
    for (let i = 0; i < n; i++) {
      const l = i ? t / 2 : 0, r = i < n - 1 ? t / 2 : 0, q = [[X[i] + l - lean(i), zt], [X[i + 1] - r - lean(i + 1), zt], [X[i + 1] - r + lean(i + 1), zb], [X[i] + l + lean(i), zb]];
      const split = tall && i % 2 === 1 && X[i + 1] - X[i] > 12; if (!split) { out.push(...stone(q)); continue; }
      const f = i % 4 === 1 ? 0.6 : 0.46, k = v => zt + h * v, on = (e, v) => [q[e === 0 ? 0 : 1][0] + (q[e === 0 ? 3 : 2][0] - q[e === 0 ? 0 : 1][0]) * v, k(v)], up = f - 0.08, g = t * 0.3 / h; // 磨圓後會再縮，中間的骨架先留細一點
      // 上下兩顆。上面那顆的底可以斜，下面那顆的頂要平，才印得起來
      out.push(...stone([q[0], q[1], on(1, (i % 4 === 1 ? f : up) - g), on(0, (i % 4 === 1 ? up : f) - g)]), ...stone([on(0, f + g), on(1, f + g), q[2], q[3]]));
    }
  }
  return out;
}
// 四邊形磨成鵝卵石
function stone(q) { const p = turn(q), A = area2(p) / 2; if (A < 14) return []; const L = p.reduce((s, a, i) => s + Math.hypot(a[0] - p[(i + 1) % 4][0], a[1] - p[(i + 1) % 4][1]), 0), n = Math.max(26, Math.round(L / 1.4)), r = blur(along0(p, n), Math.round((n / 13) ** 2)); return clip('and', [r], [p]).filter(r => area2(r) > 20).map(r => tidy(r, 0.012)); }
// 側壁的孔是立著印的，孔頂懸空：平的一段不超過 b，兩邊用 45° 收，就不用支撐。在孔裡找面積最大的放法
function arch(r, b, bio) {
  const ys = r.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), d = 0.25, V = [];
  for (let y = y0 + d / 2; y < y1; y += d) { let l = 1e9, h = -1e9; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if ((p[1] > y) !== (q[1] > y)) { const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); l = Math.min(l, x); h = Math.max(h, x); } }); V.push([y, l, h]); }
  let best = null, full = 0; for (const [, l, h] of V) full += h - l;
  for (let i = 0; i < V.length * 0.6; i += 2) { const [y, l, h] = V[i], w = Math.min(b, h - l), free = h - l - w; for (let k = 0; k <= 6; k++) { const a = l + free * k / 6; let A = 0; for (let j = i; j < V.length; j++) A += Math.max(0, Math.min(V[j][2], a + w + V[j][0] - y) - Math.max(V[j][1], a - V[j][0] + y)); if (!best || A > best.A) best = { A, a, w, y: y - d / 2 }; } }
  if (!best || best.A > full * 0.985) return [r];
  const { a, w, y } = best, k = y1 - y + 1, out = clip('and', [turn(r)], [[[a, y], [a + w, y], [a + w + k, y + k], [a - k, y + k]]]).filter(q => area2(q) > 28);
  return out.map(q => { const L = q.reduce((t, p, i) => t + Math.hypot(p[0] - q[(i + 1) % q.length][0], p[1] - q[(i + 1) % q.length][1]), 0), e = blur(along0(q, Math.max(26, Math.round(L / 1.4))), bio ? 4 : 2); return tidy(clip('and', [turn(e)], [q])[0] || q, 0.012); });
}
// 螺帽凹槽的天花板分三層搭橋：先留長條，再留方孔，最後才是圓孔，不用支撐材也印得平
const nutTrap = (x, y, r, af, z, zEnd) => { const h = hexRing(x, y, af, Math.PI / 6), sq = rectRing(x - r, y - r, 2 * r, 2 * r); return [{ z0: z, z1: zEnd, cut: [h] }, { z0: z - 0.2, z1: z, cut: clip('and', [turn(h)], [rectRing(x - r, y - 30, 2 * r, 60)]) }, { z0: z - 0.4, z1: z - 0.2, cut: [sq] }]; };
const egg = (x, y, a, n = 2.7) => Array.from({ length: 44 }, (_, i) => { const t = 2 * Math.PI * i / 44, c = Math.cos(t), s = Math.sin(t); return [x + Math.sign(c) * Math.abs(c) ** (2 / n) * a, y + Math.sign(s) * Math.abs(s) ** (2 / n) * a]; });
// 一塊定位板對應的底殼。p 是 plateShape 的結果。回傳三角面（左半的方向，z 往下）、體積、開孔率
function caseShape(m, p) {
  const c = m.cas, { W, H, F: Fz, D, O, link: K } = c, fl = c.flip, bio = !!(m.look && m.look.bio), X = P => fl ? flipX(P, W) : P.map(r => turn(r)), R1 = r => fl ? { ...r, x: W - r.x - (r.w || 0) } : r, items = [], cut = [], keep = [], I0 = offset([O], -CS.wall);
  const loc = (t, n) => K ? [K.x + K.u[0] * t - K.n[0] * (CS.wall + n), K.y + K.u[1] * t - K.n[1] * (CS.wall + n)] : null, box = (t0, t1, n0, n1) => turn([loc(t0, n0), loc(t1, n0), loc(t1, n1), loc(t0, n1)]);
  // 底座：對準定位板每一根支撐柱
  const foot = p.posts.map(q => { if (q.r) return null; const r = q.ring ? turn(q.ring) : rr(q); return X([r])[0]; }).filter(Boolean).flatMap(r => offset([r], 0.4)), scr = p.posts.filter(q => q.r).map(q => R1({ x: q.x, y: q.y }));
  if (foot.length) items.push({ z0: TALL, z1: Fz, add: foot }); keep.push(...offset(foot, 0.1));
  for (const s of scr) { items.push({ z0: TALL, z1: Fz, add: [circRing(s.x, s.y, 4)] }, { z0: TALL, z1: c.zn - 0.4, cut: [circRing(s.x, s.y, 1.2, 24)] }, ...nutTrap(s.x, s.y, 1.2, 4.3, c.zn, D)); keep.push(circRing(s.x, s.y, 4.6)); }
  const pads = [...c.pads, ...c.flat]; for (const [x, y] of pads) { cut.push({ z0: D - CS.padD, z1: D, cut: [circRing(x, y, CS.padR)] }); keep.push(circRing(x, y, CS.padR + 2)); }
  for (const e of c.ears) { items.push({ z0: D - CS.ear, z1: D, add: [e.ring] }, { z0: D - CS.ear, z1: D - CS.nut - 0.4, cut: [circRing(e.x, e.y, 3.25)] }, ...nutTrap(e.x, e.y, 3.25, 10.3, D - CS.nut, D)); const b = [e.p.x - e.n[0] * 3, e.p.y - e.n[1] * 3]; keep.push(circRing(...b, 12)); }
  // 接口的座
  const T0 = track(O), side = [], zone = c.usb.map(q => [q.s, q.w + 3.2]), open = [];
  if (K && c.kind === 'gx') { zone.push([K.s, 10.8]); side.push({ s: K.s, r: a => circRing(a, c.zc, 6.1, 60) }); cut.push({ z0: Fz, z1: D, cut: [box(-9.6, 9.6, 0, 4.4)] }); }
  if (K && c.kind === 'usbc') {
    const w = c.bw / 2, l = c.bl, a = Fz - 2, z = c.D - 0.6; zone.push([K.s, 10.2]); side.push({ s: K.s, r: v => softRing(rectRing(v - 6.7, c.zc - 3.7, 13.4, 7.4), 0, 2) });
    for (const q of [-1, 1]) { const b = (t0, t1, n0, n1) => box(Math.min(q * t0, q * t1), Math.max(q * t0, q * t1), n0, n1), sn = l * 0.5; items.push({ z0: a, z1: Fz, add: [b(w - 2.2, w + 4.4, -0.3, l + 2.4)] }, { z0: a - 1.4, z1: a, add: [b(w + 0.2, w + 4.4, -0.3, sn - 2.4), b(w + 0.2, w + 4.4, sn + 2.4, l + 2.4)] }, { z0: a, z1: z, cut: [circRing(...loc(q * (w + 1.2), sn), 0.85, 20)] }); keep.push(b(w - 3, w + 5.2, -1, l + 3.2)); }
    items.push({ z0: a - 1.4, z1: Fz, add: [box(-w + 1, w - 1, l + 0.3, l + 2.4)] }); keep.push(box(-w, w, l - 0.6, l + 3.2));
  }
  c.screws = scr; for (const e of c.ears) { const q = clip('and', [turn(e.ring)], offset([O], 0.4)).flat().map(v => { let b = null; for (let s = e.s - 30; s < e.s + 30; s += 0.5) { const z = T0.pt(s), d = Math.hypot(z.x - v[0], z.y - v[1]); if (!b || d < b.d) b = { d, s: s - e.s }; } return b.s; }); zone.push([e.s + (Math.max(...q) + Math.min(...q)) / 2, (Math.max(...q) - Math.min(...q)) / 2 + 1.2]); }
  // 底面的洞：定位板的鏤空同位置、每顆軸體底下一個、主控和二極體底下也開
  const inner = offset([O], -(CS.gap + CS.wall + RIM)), wins = X((p.soft || []).map(w => [...w])), keyR = [...m.keys.map(k => [k, 7]), ...m.encs.map(k => [k, 7.4])].map(([k, a]) => { const q = R1({ x: k.X, y: k.Y }); return bio ? egg(q.x, q.y, a + 0.5) : softRing(rectRing(q.x - a, q.y - a, 2 * a, 2 * a), 0, 2.5); });
  const u = R1(m.mcu), lay = u.w > u.h, picoR = Array.from({ length: 4 }, (_, i) => { const t = (i - 1.5) * 13.1, x = u.x + u.w / 2 + (lay ? t : 0), y = u.y + u.h / 2 + (lay ? 0 : t), a = lay ? 4.9 : 8, b = lay ? 8 : 4.9; return softRing(rectRing(x - a, y - b, 2 * a, 2 * b), 0, bio ? 4.6 : 2.5); });
  const dio = p.cradle ? p.cradle.slots.map(R1).map(r => softRing(r.w > r.h ? rectRing(r.x, r.y - 0.8, r.w, r.h + 1.6) : rectRing(r.x - 0.8, r.y, r.w + 1.6, r.h), 0, 3)) : [];
  const first = [...keyR, ...picoR, ...dio].map(r => turn(r)), W2 = clip('not', wins, [...offset(first, 3.4), ...keep.map(r => turn(r))]), all = clip('and', [...clip('not', clip('or', first), keep.map(r => turn(r))), ...W2], inner), soft = P => openP(P, bio ? 2 : 1.6, 0.03).filter(r => area2(r) > 28).map(r => tidy(r));
  let holes = soft(all.filter(r => area2(r) > 0));
  // 剩下還是實心的大塊，再補洞
  { const rest = openP(clip('not', inner, [...offset(holes, 3.4, 0.05), ...offset(keep.map(r => turn(r)), 0.6, 0.05), ...(K ? [box(-K.hw, K.hw, -1, 6)] : [])]), 2.2, 0.05).filter(r => Math.abs(area2(r)) > 40); if (rest.length) { const more = bio ? cellsOf(rest, PM.strut, 200) : gridCells(rest); holes.push(...soft(clip('and', more.map(r => turn(r)), rest))); } }
  c.open = areaOf(holes) / (area2(O) / 2); const plate = [turn(O)], ch = bio ? [[0.6, 0.12], [0.4, 0.3], [0.2, 0.55]] : [[0.2, 0.25]], body = clip('not', plate, holes); // 殼底朝下的邊緣磨圓，最底一層退縮
  items.push({ z0: Fz, z1: D - ch[0][0], add: body, raw: 1 }); ch.forEach(([h, e], i) => items.push({ z0: D - h, z1: D - (ch[i + 1] ? ch[i + 1][0] : 0), add: offset(body, -e), raw: 1 }));
  const st = stack([...items, ...cut]), tri = st.tri;
  // 側壁：接縫放在第一個實心區的起點
  const s0 = zone[0][0] - zone[0][1] + 0.3, A = T0.pt(s0), k = T0.S.findIndex((s, i) => i && s > ((s0 % T0.L) + T0.L) % T0.L) , O1 = [[A.x, A.y], ...(k < 0 ? O : [...O.slice(k), ...O.slice(0, k)]).filter(p => Math.hypot(p[0] - A.x, p[1] - A.y) > 0.05)], T1 = track(O1), pos = s => (((s - s0) % T0.L) + T0.L) % T0.L;
  // 開口兩邊的直邊上多放一點，內外兩面的孔才會正對
  const more = [...(K ? [pos(K.s) - 7.2, pos(K.s) + 7.2] : []), ...c.usb.flatMap(q => [pos(q.s) - q.w - 0.6, pos(q.s) + q.w + 0.6])].map(s => [((s % T1.L) + T1.L) % T1.L]).filter(([s]) => T1.S.every(v => Math.abs(v - s) > 0.3)), O2 = [...O1.map((p, i) => [T1.S[i], p]), ...more.map(([s]) => { const p = T1.pt(s); return [s, [p.x, p.y]]; })].sort((a, b) => a[0] - b[0]).map(q => q[1]), I2 = grown(O2, -CS.wall), T = track(O2);
  const z = zone.map(([s, w]) => [pos(s) - w, pos(s) + w]).sort((a, b) => a[0] - b[0]), segs = []; let e = 0; for (const [a, b] of z) { if (a - e > 0) segs.push([e, a]); e = Math.max(e, b); } if (T.L - e > 0) segs.push([e, T.L]);
  const zb = Fz - 0.8, sh = sideHoles(segs, CS.top, zb, bio).flatMap(r => { const x = r.map(p => p[0]), a = Math.min(...x), b = Math.max(...x), f = bio ? 12 : 13; return arch(r, T.flat((a + b) / 2, f / 2).e > 0.6 ? 5 : f, bio); }), usbH = c.usb.map(q => ({ r: softRing(rectRing(pos(q.s) - q.w, 1.4, 2 * q.w, 8.2), 0, 1.2), bev: false })), wall = [...sh.map(r => ({ r })), ...usbH, ...side.map(q => ({ r: q.r(pos(q.s)), bev: false }))];
  const tw = [], tr = []; wallShell(O2, I2, 1, Fz, wall, bio ? 0.5 : 0, tw); rimShell(O2, I2, bio ? PROF.soft : [[0, 0]], 1, tr);
  const Aw = T.L * Fz, Ah = wall.reduce((s, h) => s + Math.abs(area2(h.r)) / 2, 0); c.sideOpen = sh.reduce((s, r) => s + Math.abs(area2(r)) / 2, 0) / (T.L * D);
  return { tri: [...tri, ...tw, ...tr], parts: [{ n: 'floor', tri }, { n: 'wall', tri: tw }, { n: 'rim', tri: tr }], vol: st.vol + (Aw - Ah) * CS.wall * 0.985 / 1000, holes, sideN: sh.length, side: sh };
}
// 規則風格：實心大塊用 19.05 的格子切開，肋條寬 RIB
function gridCells(P) { const xs = P.flat().map(p => p[0]), ys = P.flat().map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, nx = Math.max(1, Math.round(w / U)), ny = Math.max(1, Math.round(h / U)), a = w / nx, b = h / ny, out = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push(rectRing(x0 + i * a + (i ? RIB / 2 : 0), y0 + j * b + (j ? RIB / 2 : 0), a - (i ? RIB / 2 : 0) - (i < nx - 1 ? RIB / 2 : 0), b - (j ? RIB / 2 : 0) - (j < ny - 1 ? RIB / 2 : 0))); return out; }
// 列印方向：殼底貼平台，不用翻面
function casePrint(m, s) { const c = m.cas, f = c.flip, t = s.tri.map(q => q.map(([x, y, z]) => [f ? c.W - x : x, c.H - y, c.D - z])); if (f) t.forEach(q => q.reverse()); let a = 1e9, b = 1e9; for (const q of t) for (const p of q) { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; } for (const q of t) for (const p of q) { p[0] -= a; p[1] -= b; } return t; }
const caseBox = c => { const P = [c.O, ...c.ears.map(e => e.ring)].flat(), x = P.map(p => p[0]), y = P.map(p => p[1]); return [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)]; };
// 接口在定位板底下佔的範圍（這塊板自己的方向），支撐柱要讓開
function linkBox(c) { const K = c.link, h = K.hw - (c.kind === 'gx' ? 0 : 0.2), P = [[-h, 0], [h, 0], [h, K.deep], [-h, K.deep]].map(([t, n]) => [K.x + K.u[0] * t - K.n[0] * (CS.wall + n), K.y + K.u[1] * t - K.n[1] * (CS.wall + n)]), x = P.map(p => c.flip ? c.W - p[0] : p[0]), y = P.map(p => p[1]), x0 = Math.min(...x), y0 = Math.min(...y); return { x: x0, y: y0, w: Math.max(...x) - x0, h: Math.max(...y) - y0 }; }
const KASE = new WeakMap(), kaseOf = (m, p) => { if (!KASE.has(m.cas)) KASE.set(m.cas, caseShape(m, p || plateShape(m, 14))); return KASE.get(m.cas); };
// 接線對照：Pico 腳號、訊號、接口的腳
const LINKW = { gx: [['39', 'VSYS（供電）', '1 號腳'], ['38', 'GND', '2 號腳'], ['1', 'GP0（傳資料）', '3 號腳']], usbc: [['39', 'VSYS（供電）', 'VBUS'], ['38', 'GND', 'GND'], ['1', 'GP0（傳資料）', 'D+']] };
const linkText = c => !c || !c.link ? '' : c.kind === 'gx' ? '兩邊的插座都這樣接，插座背面印有腳號。連接線兩頭同號相接。' : '兩片轉接板都這樣接，CC、D-、SBU 不接。左右之間用一條能傳資料的 C 對 C 線，只能充電的線不行。這個孔不能插電腦或充電器。';
// 底殼說明檔的內容：零件表與組裝順序
function caseNotes(ms, deg) {
  const cs = ms.map(m => m.cas), c = cs[0], k = c.ears.length, on = k && deg >= Math.max(...cs.map(minTilt)), leg = on ? cs.flatMap(q => legsOf(q, deg)) : [], L = Math.max(0, ...leg.map(q => q.bolt)), n = cs.reduce((s, q) => s + q.screws.length, 0), two = ms.length > 1, li = [];
  li.push(`M2 螺絲（圓頭或杯頭）長 ${c.bolt} mm：${n} 顆。M2 六角螺帽：${n} 顆。`);
  if (c.link) li.push(c.kind === 'gx' ? 'GX12-3 三孔航空插座（鎖在面板上的那種）2 個、GX12-3 插頭 2 個、三芯線 1 條（外徑 5 mm 以內）。' : `Type-C 母座轉接板 2 片（板寬 ${c.bw}、板長 ${c.bl}、板厚 1.6 mm，有引出 VBUS、GND、D+）、M2 × 6 mm 自攻螺絲 4 顆、能傳資料的 C 對 C 線 1 條。`);
  if (on) li.push(`M6 調整腳（螺桿長 ${L} mm，底座能擺動的最好）：4 支。M6 六角螺帽：8 顆。`); li.push(`半球形橡膠墊（直徑 10 mm、高 3 到 4 mm）：${(on ? 2 : 4) * ms.length} 顆。`);
  const st = []; if (c.link) st.push(c.kind === 'gx' ? '三條線先焊在插座背面，每個焊點套熱縮管，線長留 120 mm。插座從外面穿進側壁的圓孔，墊片和螺帽從裡面套進線、鎖緊。' : '轉接板的母座朝外，平放在底殼的座上，板邊頂住側壁內側。兩側各鎖一顆 M2 自攻螺絲，用螺絲頭壓住板邊。母座前緣要和板邊齊平，或凸出 1 mm 以內。');
  if (c.link) st.push('接線：' + LINKW[c.kind].map(([p, s, q]) => `Pico 第 ${p} 腳 ${s}${/\w$/.test(s) ? ' ' : ''}接 ${q}`).join('；') + '。' + linkText(c)); if (on) st.push('M6 螺帽壓進耳朵底下的六角槽。調整腳從下面鎖進去，上面再套一顆螺帽。調到想要的高度後，把上面那顆鎖緊。');
  st.push('先把韌體燒好、線都量過，再裝定位板。定位板放進底殼，正面和底殼上緣齊平。'); st.push(`M2 螺絲從正面鎖下去，螺帽從底下放進六角槽，槽邊點一滴膠，螺帽就不會掉。全部先鎖一半，再輪流鎖緊。之後要拆，從正面轉開這 ${cs[0].screws.length} 顆螺絲，定位板就能整片拿起來。`); st.push(on ? '外側兩個圓形淺槽貼橡膠墊。' : '底下四個圓形淺槽貼橡膠墊。');
  const h = on ? cs.map((q, i) => `${two ? ['左半', '右半'][i] : ''}後腳 ${legsOf(q, deg)[0].p.toFixed(0)} mm、前腳 ${legsOf(q, deg)[1].p.toFixed(0)} mm`) : [];
  return `4. 底殼
   檔案：${two ? '底殼-左半.stl、底殼-右半.stl' : '底殼.stl'}。已經擺好，殼底貼平台，不用支撐，列印設定和定位板相同。
   側壁孔頂和接口開口的上緣是懸空搭橋，多在 13 mm 以內。切片軟體如果提示懸空，不要加支撐，橋接風扇開到最大。
   高 ${c.D.toFixed(1)} mm（不含腳），由${c.link ? (c.kind === 'gx' ? '三孔航插的螺帽（對角 17 mm）' : 'Type-C 轉接板') : '支撐柱和 USB 插頭'}決定。定位板四周留 ${CS.gap} mm 的縫。

   零件：
${li.map(t => '     ' + t).join('\n')}

   組裝順序：
${st.map((t, i) => `     ${i + 1}. ${t}`).join('\n')}
${on ? `
   墊高 ${deg}°：從殼底量到桌面，${[...new Set(h.map(t => t.replace(/^[左右]半/, '')))].length === 1 ? '兩半都是' + h[0].replace(/^[左右]半/, '') : h.join('；')}。腳座高度以 ${CS.foot} mm 計算，高度可以無段微調。
   第一次用先從小角度開始，手腕覺得不舒服就調低。
` : ''}   三條線插拔之前，先拔掉電腦的 USB。同時只插一邊的 USB。
`;
}
