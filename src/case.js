// ---- 底殼 ----
// 定位板坐進底殼，四周留 gap。座標和定位板相同：z = 0 是定位板正面，往下為正；D 是殼底。左右兩半都在左半的方向計算（內側 = 右邊），右半最後再翻過去
const CS = { high: 15, gap: 0.3, wall: 3, floor: 3, top: 3.4, strut: 4, pad: 3, padR: 5.2, padD: 0.8, ear: 12, earO: 12, nut: 5.6, foot: 10 }, M2L = [12, 14, 16, 20, 25], M6L = [20, 25, 30, 35, 40, 45, 50, 60, 70, 80];
// M8 三孔母座，板前鎖：法蘭和焊杯在裡面，螺帽從外面鎖。座鎖在另外印的接口區塊上，區塊焊完線才從外面套上去，兩顆 M2 鎖到側壁。法蘭 13 mm、前端 9.5 mm、總長 19.2 mm 照 Kris 給的圖，其他從照片量，腳號照 A 編碼
// n 的方向：0 是側壁內側面，往板內為正，側壁外面是 -wall。w：定位板凸片的半寬（蓋住側壁的缺口），bw：區塊半寬，bolt：M2 離中心，hw、near：側壁內側兩塊 M2 螺帽座的範圍，mid、deep：三條銅線進來的範圍，pin：焊杯離中心，tail：焊杯尾端，cup：銅線出焊杯後保持直的到這裡再加 1 mm
// fl：法蘭半徑，leg：區塊背面的凹槽深，容得下法蘭加橡膠圈，face：面板厚，hole：面板孔半徑（M10 螺紋），long：插座總長，shell：前端半徑，nut：螺帽對邊
const LINKS = { m8: { name: 'M8 三孔航插', w: 3.4, bw: 13, bolt: 10, hw: 13.6, near: 4.2, mid: 4, deep: 9, pin: 1.78, tail: 0.5, cup: 1.5, zc: 7.5, fl: 6.5, leg: 4, face: 2.5, hole: 5.2, long: 19.2, shell: 4.75, nut: 13 } }, LINKD = 0.5; // 焊杯最多放 0.25 mm²，接口的三條線固定用 0.5 mm 漆包線
// 腳座：另外印的零件，兩顆 M3 鎖在側壁上。nose：最凸處離牆，span：沿著牆單邊的長度，bolt：M3 離中心，三種孔距，zs：M3 離殼底，ins：熱熔銅螺母的孔徑一半，boss：側壁內側加厚的深度，grip：螺絲頭底下的厚度
const LUG = { nose: 21.4, bolt: [13, 11, 15], zs: 6.2, ins: 2, boss: 4.4, hole: 3.4, bw: 4, grip: 4, head: 3.2, span: [28, 25, 22], gap: 0.15, low: 8 };
const up2 = v => Math.ceil(v * 5 - 1e-6) / 5, hexRing = (x, y, af, a0 = 0) => Array.from({ length: 6 }, (_, i) => { const t = a0 + i * Math.PI / 3, r = af / Math.sqrt(3); return [x + r * Math.cos(t), y + r * Math.sin(t)]; });
// 以側壁上一點為原點的座標：t 沿著牆，n 從側壁內側往板內量（外側面是 -wall）
const wallAt = K => { const loc = (t, n) => [K.x + K.u[0] * t - K.n[0] * (CS.wall + n), K.y + K.u[1] * t - K.n[1] * (CS.wall + n)]; return { loc, box: (t0, t1, n0, n1) => turn([loc(t0, n0), loc(t1, n0), loc(t1, n1), loc(t0, n1)]) }; };
// 在牆面上的 (t, z) 平面畫形狀，沿 n 疊起來。items 和 stack 相同，z0、z1 換成 n 的範圍
function wallStack(K, items) { const { loc } = wallAt(K), st = stack(items); return { tri: st.tri.map(q => q.map(([t, z, n]) => [...loc(t, n), z]).reverse()), vol: st.vol }; }
// 沿著一圈外框的距離 s：位置、方向、朝外的法線
function track(R) {
  const n = R.length, S = [0]; R.forEach((p, i) => { const q = R[(i + 1) % n]; S.push(S[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }); const L = S[n];
  const pt = s => { s = ((s % L) + L) % L; let a = 0, b = n - 1; while (a < b) { const c = (a + b + 1) >> 1; if (S[c] <= s) a = c; else b = c - 1; } const p = R[a], q = R[(a + 1) % n], l = S[a + 1] - S[a] || 1, t = (s - S[a]) / l, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, u, n: [u[1], -u[0]] }; };
  const flat = (s, h) => {
    const sa = ((s - h) % L + L) % L, a = pt(sa), b = pt(s + h), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
    let lo = 0, hi = n - 1; while (lo < hi) { const c = (lo + hi + 1) >> 1; if (S[c] <= sa) lo = c; else hi = c - 1; }
    let e = 0, span = 2 * h, k = (lo + 1) % n;
    for (let cnt = 0; cnt < n; cnt++) { const d = (S[k] - sa + L) % L; if (d >= span || d === 0) break; const q = R[k], v = Math.abs((q[0] - a.x) * uy - (q[1] - a.y) * ux); if (v > e) e = v; k = (k + 1) % n; }
    return { e, u: [ux, uy], n: [uy, -ux] };
  };
  // 從 (x, y) 朝 (dx, dy) 射出去，打到外框的位置
  const hit = (x, y, dx, dy) => { let b = null; R.forEach((p, i) => { const q = R[(i + 1) % n], ex = q[0] - p[0], ey = q[1] - p[1], k = dx * ey - dy * ex; if (Math.abs(k) < 1e-9) return; const t = ((p[0] - x) * ey - (p[1] - y) * ex) / k, v = ((p[0] - x) * dy - (p[1] - y) * dx) / k; if (t > 0 && v >= 0 && v < 1 && (!b || t < b.t)) b = { t, s: S[i] + v * (S[i + 1] - S[i]) }; }); return b; };
  return { R, S, L, pt, flat, hit };
}
const wrap = (d, L) => { d = ((d % L) + L) % L; return d > L / 2 ? L - d : d; };
const outside = (p, h) => { let d = 0, inn = true; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l < -1e-6) inn = false; } if (inn) return 0; d = 1e9; for (let i = 0; i < h.length; i++) d = Math.min(d, ptSeg(p, h[i], h[(i + 1) % h.length])); return d; };
// 決定底殼的高度、接口、腳、USB 開口，寫進每一塊板的 m.cas；接口的三條銅線寫進 m.lw。o：{ on, link, side, feet, soft }
function planCase(ms, o) {
  for (const m of ms) { delete m.cas; delete m.lw; } if (!o.on || ms.some(m => m.errors.length)) return; const two = ms.length > 1, pair = two && mirrored(ms[0], ms[1], false);
  for (const [g, fl] of pair ? [[ms, [false, true]]] : ms.map((m, i) => [[m], [two && i === 1]])) {
    const m = g[0], W = m.W, mine = m.cut.filter(c => c.screw).map(c => ({ x: fl[0] ? W - c.x : c.x, y: c.y })), move = two && !!m.form, best = tryCase(g, fl, two, o, move ? [] : mine); // 先排接口、腳座、軟墊和銅線，螺絲再避開它們
    if (move) { const c = best.c, no = noScrew(c), sc = screwsOf(c.ring, g.map((q, i) => ({ ...q, nets: [...q.nets, ...(best.lw[i] || [])] })), fl, W, m.H, fl[0] && m.form.nt ? flipX([m.form.nt], W)[0] : m.form.nt, false, no); if (sc.length > 3) { g.forEach((q, i) => { q.cut = q.cut.filter(c => !c.screw).concat(sc.map(([x, y]) => ({ t: 'circle', x: fl[i] ? r3(W - x) : x, y, r: 1.1, screw: true }))); }); c.scr = sc.map(([x, y]) => ({ x, y })); clearOf(c); } else Object.assign(best, tryCase(g, fl, two, o, mine)); }
    if (best.c.link && !best.lw.every(Boolean)) best.c.notes.push('接口的三條銅線在這個排列找不到不碰別人的路，圖上不畫，請自己拉。把主控或二極體組挪開一點就會有。');
    g.forEach((m, i) => { m.cas = { ...best.c, flip: fl[i] }; m.lw = best.lw.every(Boolean) ? best.lw[i] || [] : []; });
  }
}
function tryCase(g, fl, two, o, scr) {
  const maps = two ? g.map(m => linkMap(scr.length ? m : { ...m, cut: m.cut.filter(q => !q.screw) })) : [], skip = [], shared = {}; let best = null;
  // 接口的位置試幾處，挑兩半的銅線加起來最短、轉彎最少的
  for (let k = 0; k < (best && best.cost < 1e5 ? 5 : 12); k++) { const c = designCase(g, fl, two, o, scr, skip, maps, shared), lw = c.link ? g.map((m, i) => linkWires(m, { ...c, flip: fl[i] }, maps[i])) : [], cost = !c.link ? 1e6 : lw.every(Boolean) ? lw.reduce((s, q) => s + q[0].cost, 0) : 1e5; if (!best || cost < best.cost - 1) best = { c, lw, cost }; if (!c.link || best.cost < 1e5 && (cost > best.cost + 15 || maps.reduce((s, q) => s + q.work, 0) > 9e4)) break; skip.push(c.link.s); } return best;
}
// 半徑 r 的柱子會不會碰到接口的範圍：兩塊螺帽座，和中間三條銅線進來的地方
const inLink = (L, t, n, r) => (Math.abs(t) < L.hw + r && n < L.near + r) || (Math.abs(t) < L.mid + r && n < L.deep + r);
const atL = (K, x, y) => [(x - K.x) * K.u[0] + (y - K.y) * K.u[1], -((x - K.x) * K.n[0] + (y - K.y) * K.n[1]) - CS.wall];
// 螺絲不能放的地方：接口、每一個可選腳位的 M3、軟墊。換腳位的時候定位板不用重印
const noScrew = c => { const L = c.link, E = c.opts.flatMap(p => p.q.map(q => ({ ...q.p, u: q.u, n: q.n, b: q.b }))), P = [...c.pads, ...c.flat]; return (x, y) => (L && inLink(L, ...atL(L, x, y), 4.3)) || P.some(p => Math.hypot(p[0] - x, p[1] - y) < CS.padR + 4) || E.some(e => (([t, n]) => n < LUG.boss + 2.9 && Math.abs(Math.abs(t) - e.b) < 6.1)(atL(e, x, y))); };
// 側壁加厚的地方碰到螺絲柱就縮窄
function clearOf(c) { for (const e of c.ears) for (const q of e.bolts) q.c = [-1, 1].map(j => Math.min(LUG.bw, ...c.scr.map(s => atL(q, s.x, s.y)).filter(([t, n]) => n < LUG.boss + 2.9 && t * j > 0).map(([t]) => t * j - 2.9))); }
function designCase(g, fl, two, o, scr, skip = [], maps = [], shared = null) {
  const m = g[0], { W, H } = m, F = (q, r) => fl[g.indexOf(q)] ? { ...r, x: W - r.x - (r.w || 0) } : r, r0 = m.form ? m.form.ring : frameRing(W, H, 3, 0), kind = two ? (LINKS[o.link] ? o.link : 'm8') : '', LK = LINKS[kind], notes = [];
  if (shared && !shared.O) {
    shared.ring = turn(fl[0] ? flipX([r0], W)[0] : r0);
    shared.O = tidy(turn(closeP(offset([shared.ring], CS.gap + CS.wall), 5).reduce((a, b) => area2(b) > area2(a) ? b : a)));
    shared.T = track(shared.O);
    const xs = shared.O.map(p => p[0]), ys = shared.O.map(p => p[1]); shared.box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    shared.ins = offset([shared.O], -(CS.padR + 3.2), 0.05);
    shared.g4 = []; for (let x = shared.box[0]; x <= shared.box[1]; x += 3) for (let y = shared.box[2]; y <= shared.box[3]; y += 3) if (shared.ins.some(r => inRing([x, y], r))) shared.g4.push([x, y]);
    shared.pk = g.flatMap(q => q.keys.map(k => F(q, pocketOf(k)))); shared.en = g.flatMap(q => q.encs.map(k => F(q, pocketOf(k)))); shared.mc = g.map(q => F(q, q.mcu));
    // 銅線圓點放進 16 mm 空間格，檢查接口時只查附近的圓點
    if (LK) { const G = 16, grid = new Map(); for (const q of g) for (const d of wireDots(q, r => F(q, r).x)) { const k = (Math.floor(d[0] / G) + 500) * 4096 + Math.floor(d[1] / G) + 500; let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(d); } shared.wgrid = grid; }
  }
  const ring = shared ? shared.ring : turn(fl[0] ? flipX([r0], W)[0] : r0), C = { kind, W, H, ring, notes, scr };
  const O = C.O = shared ? shared.O : tidy(turn(closeP(offset([ring], CS.gap + CS.wall), 5).reduce((a, b) => area2(b) > area2(a) ? b : a))), T = shared ? shared.T : track(O), E = CS.wall;
  const [x0, x1, y0, y1] = shared ? shared.box : (() => { const xs = O.map(p => p[0]), ys = O.map(p => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; })();
  const lv = o.level || 0; C.wide = x1 - x0 > (lv > 0 ? 100 : 200); C.th = lv > 1 || (two && x1 - x0 > 206) ? 4 : CS.floor; C.reach = lv > 2 ? 21 : FLOOR.reach; C.aid = o.aid || []; C.D = LK ? CS.high : Math.min(CS.high, 11.4 + C.th); if (LK) C.zc = LK.zc; // 所有外殼都不超過 15 mm。 又長又裝腳的半邊，底面厚 4 mm。level 是自動補強的程度：1 中間加軟墊，2 底面加厚，3 支撐柱加密。aid：太軟的鍵的位置，旁邊多立一根支撐柱
  C.F = C.D - C.th; C.bolt = [...M2L].reverse().find(l => l <= C.D - 0.4 + 1e-6); C.zn = C.bolt - 2.2; C.zs = C.D - LUG.zs;
  // 主控的 USB 開口
  let tip;
  if (shared && shared.usb) { C.usb = shared.usb; tip = shared.tip; } else {
    const u = F(m, m.mcu), side = fl[0] ? { left: 'right', right: 'left' }[m.mcu.usb] || m.mcu.usb : m.mcu.usb, dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[side], cx = u.x + u.w / 2, cy = u.y + u.h / 2, bh = Math.max(u.w, u.h) / 2;
    const inWay = (x, y) => { const a = (x - cx) * dir[0] + (y - cy) * dir[1], b = Math.abs((x - cx) * dir[1] - (y - cy) * dir[0]); return a > bh && a < bh + 40 && b < 6.25; }, hitS = []; for (let s = 0; s < T.L; s += 0.25) { const p = T.pt(s); if ([0, 1.5, 3].some(t => inWay(p.x - p.n[0] * t, p.y - p.n[1] * t))) { const l = hitS[hitS.length - 1]; if (l && s - l[1] < 6) l[1] = s; else hitS.push([s, s]); } }
    if (hitS.length > 1 && hitS[0][0] < 6 && T.L - hitS[hitS.length - 1][1] < 6) { hitS[0][0] = hitS.pop()[0] - T.L; } const uh = T.hit(cx, cy, ...dir); tip = T.pt(uh.s); C.usb = (hitS.length ? hitS : [[uh.s - 6.25, uh.s + 6.25]]).map(([a, b]) => ({ s: (a + b) / 2, w: (b - a) / 2 + 0.15 }));
    if (shared) { shared.usb = C.usb; shared.tip = tip; }
  }
  if (C.usb.some(q => q.w > 12)) notes.push('USB 的出口剛好在外框的轉角，側壁開口會比較長。把主控往旁邊挪，讓 USB 對著直邊比較牢。'); const offUsb = (s, e) => C.usb.every(q => wrap(s - q.s, T.L) > q.w + e);
  const ks = C.ks = g.flatMap(q => [...q.keys, ...q.encs].map(k => F(q, { x: k.X, y: k.Y }))).map(q => [q.x, q.y]), notes0 = notes.length;
  const ins = shared ? shared.ins : offset([O], -(CS.padR + 3.2), 0.05), bad = h => { let a = 0, s = 0; for (const k of ks) { const d = outside(k, h); a = Math.max(a, d); s += d; } return a * 3 + s * 0.2; };
  // 接口：外框夠直、裡面沒有螺絲柱、主控、按鍵、旋鈕的地方，離主控的 USB 端最近的一處
  const pk = shared ? shared.pk : g.flatMap(q => q.keys.map(k => F(q, pocketOf(k)))), en = shared ? shared.en : g.flatMap(q => q.encs.map(k => F(q, pocketOf(k)))), mc = shared ? shared.mc : g.map(q => F(q, q.mcu));
  const wgrid = LK ? (shared ? shared.wgrid : (() => { const G = 16, grid = new Map(); for (const q of g) for (const d of wireDots(q, r => F(q, r).x)) { const k = (Math.floor(d[0] / G) + 500) * 4096 + Math.floor(d[1] / G) + 500; let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(d); } return grid; })()) : null;
  const rooms = LK ? linkRoom(LK, m.d) : null, tabZ = LK ? tabZone(LK) : null, wHit = (p, loc) => { const G = 16, rad = LK.hw + m.d + 5, ix0 = Math.floor((p.x - rad) / G), ix1 = Math.floor((p.x + rad) / G), iy0 = Math.floor((p.y - rad) / G), iy1 = Math.floor((p.y + rad) / G); for (let ix = ix0; ix <= ix1; ix++) for (let iy = iy0; iy <= iy1; iy++) { const b = wgrid.get((ix + 500) * 4096 + iy + 500); if (!b) continue; for (let i = 0; i < b.length; i++) { const d = b[i], [t, n] = loc(d[0], d[1]); if (n > -4) for (let j = 0; j < rooms.length; j++) if (Math.abs(t) < rooms[j][0] + d[2] && n < rooms[j][1] + d[2]) return true; } } return false; };
  const place = (lim, swap) => { notes.length = notes0; C.link = null;
    if (LK && lim) {
      const { hw, mid, near, deep } = LK, find = (want, tol) => { let best = null; for (let s = 0; s < T.L; s += 1) { const p = T.pt(s); if (p.x > lim || skip.some(q => wrap(q - s, T.L) < 8)) continue; const f = T.flat(s, LK.bw + 0.5), d = want === 'back' ? -f.n[1] : f.n[0]; if (d < 0.97 || f.e > tol || !offUsb(s, LK.bw + 3)) continue;
        const loc = (x, y) => [(x - p.x) * f.u[0] + (y - p.y) * f.u[1], -((x - p.x) * f.n[0] + (y - p.y) * f.n[1]) - E], over = (r, h, n0, n1, e) => { const c = rectRing(r.x - e, r.y - e, r.w + 2 * e, r.h + 2 * e).map(q => loc(...q)), a = c.map(q => q[0]), b = c.map(q => q[1]); return Math.max(...a) > -h && Math.min(...a) < h && Math.max(...b) > n0 && Math.min(...b) < n1; };
        if (scr.some(q => inLink(LK, ...loc(q.x, q.y), 4.3)) || en.some(r => over(r, hw, 0, near, 0.5) || over(r, mid, 0, deep, 0.5)) || pk.some(r => over(r, hw, 0, near, 0)) || mc.some(r => over(r, hw, 0, near, 0.6))) continue;
        if (wHit(p, loc)) continue; // 螺帽座的位置不能有銅線、焊點、二極體
        const S = linkStart({ x: p.x, y: p.y, u: f.u, n: f.n }, LK, C.zc, m.d); if (maps.some((q, i) => S.some(([x, y]) => q.hits(fl[i] ? W - x : x, y)) || q.tips.some(([x, y]) => { const [t, n] = loc(fl[i] ? W - x : x, y); return tabZ.some(([h, a, b]) => Math.abs(t) < h && n > a && n < b); }))) continue; // 銅線下降的地方、主控的焊盤前面都要空著
        const v = Math.hypot(p.x - tip.x, p.y - tip.y) + (mc.some(r => over(r, mid, near, deep, 0)) ? 25 : 0) + f.e * 20; if (!best || v < best.v) best = { v, s, x: p.x, y: p.y, u: f.u, n: f.n, e: f.e, hw, mid, near, deep, w: LK.w, bw: LK.bw }; } return best; };
      const a = o.side === 'inner' ? ['inner', 'back'] : ['back', 'inner']; let L = null, at = ''; const go = swap ? [a[1]] : a; for (const tol of [0.12, 0.22]) for (const w of go) if (!L && (L = find(w, tol))) at = w; C.link = L; if (L) L.side = at; if (!L) notes.push('這個排列找不到放接口的直邊。'); else if (at !== a[0]) notes.push(swap ? `接口放${a[0] === 'back' ? '後側' : '拇指側'}，腳座就沒有地方鎖，改放${at === 'back' ? '後側' : '拇指側'}。` : a[0] === 'back' ? '後側放不下接口，改放拇指側。' : '拇指側放不下接口，改放後側。');
    }
    // 腳：底下一定有四個軟墊，平放就能用。要墊高時，內側再鎖兩個腳座，外側兩個軟墊當支點
    const Lk = C.link, okExtra = (x, y) => !scr.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 < (CS.padR + 4) ** 2);
    const okPad = (x, y) => ins.some(r => inRing([x, y], r)) && okExtra(x, y);
    const col = x => { const Y = []; for (const r of ins) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][0] > x) !== (r[j][0] > x)) Y.push(r[i][1] + (x - r[i][0]) * (r[j][1] - r[i][1]) / (r[j][0] - r[i][0])); if (Y.length < 2) return null; Y.sort((a, b) => a - b); let lo = 1e9, hi = -1e9; for (let t = 0; t + 1 < Y.length; t += 2) { const a = Math.ceil(Y[t] - y0) + y0, b = Y[t + 1]; for (let y = a; y <= b; y += 1) if (okExtra(x, y)) { if (y < lo) lo = y; if (y > hi) hi = y; } } return lo <= hi ? [lo, hi] : null; };
    const pads = () => { let b = null; for (let i = 0; i < (x1 - x0) * 0.45; i++) { const x = x0 + 8.5 + i, y = col(x); if (!y || y[1] - y[0] < 40) continue; const v = bad(turn(hull([[x, y[0]], [x, y[1]], [x1, y1], [x1, y0]]))) + i * 0.15 - (y[1] - y[0]) * 0.1; if (!b || v < b.v) b = { v, p: [[x, y[0]], [x, y[1]]] }; } return b ? b.p : []; };
    // 平放的軟墊：往各個斜角找最遠的位置，選按鍵都落在範圍內的組合
    const G4 = shared ? shared.g4.filter(([x, y]) => okExtra(x, y)) : (() => { const g4 = []; for (let x = x0; x <= x1; x += 3) for (let y = y0; y <= y1; y += 3) if (okPad(x, y)) g4.push([x, y]); return g4; })();
    const far = (sx, sy) => [20, 45, 70].map(a => { const cx = sx * Math.cos(a * Math.PI / 180), cy = sy * Math.sin(a * Math.PI / 180); return G4.reduce((p, q) => q[0] * cx + q[1] * cy > p[0] * cx + p[1] * cy + 1e-9 ? q : p); });
    const corner = fixed => { if (!G4.length) return []; let b = null; const R = [far(1, -1), far(1, 1)], Lf = fixed ? [[fixed[0]], [fixed[1]]] : [far(-1, -1), far(-1, 1)]; for (const p of Lf[0]) for (const q of Lf[1]) for (const u of R[0]) for (const v of R[1]) { const P = [p, q, u, v], h = turn(hull(P)); if (Math.hypot(u[0] - v[0], u[1] - v[1]) < 30) continue; const w = bad(h) - area2(h) / 4000; if (!b || w < b.w) b = { w, P }; } return b ? b.P : []; };
    C.pads = two ? pads() : corner(); C.flat = two && C.pads.length ? corner(C.pads).slice(2) : []; C.ears = []; C.opts = [];
    if (C.wide && C.pads.length) { let b = null; for (let i = -30; i <= 30; i += 2) { const x = (x0 + x1) / 2 + i, y = col(x); if (!y || y[1] - y[0] < 40) continue; const v = Math.abs(i) - (y[1] - y[0]); if (!b || v < b.v) b = { v, p: [[x, y[0]], [x, y[1]]] }; } if (b) C.flat = [...C.flat, ...b.p]; } // 長的板子中間再加兩個軟墊
    if (two && C.pads.length) {
      // 每個能鎖腳座的地方：外框夠順，兩顆 M3 的裡面沒有螺絲柱，離 USB 和接口夠遠
      const H0 = (B, t) => LUG.nose * (1 + Math.cos(Math.PI * t / B)) / 2, P = []; for (const B of LUG.span) { const Q = []; for (let s = 0; s < T.L; s += 2) {
        if (!offUsb(s, B + 1) || (Lk && wrap(s - Lk.s, T.L) < Lk.bw + B + 2)) continue;
        const fB = T.flat(s, B); if (fB.e > 9) continue; const p = T.pt(s);
        for (const b of LUG.bolt) {
          if (H0(B, b + LUG.head) < LUG.grip) continue;
          const f = T.flat(s, b + 2), inner = f.n[0] >= 0.8 && f.n[1] < 0.2, top = f.n[1] < -0.97 && p.x > x1 - (x1 - x0) * 0.4; if ((!inner && !top) || f.e > 2.2) continue; // 只准在拇指側和上緣。下緣是手掌進來的地方，不放
          const low = inner ? Math.max(...O.filter(q => q[0] > p.x - 45).map(q => q[1])) - T.pt(s + B * 0.757).y : 25; if (low < LUG.low) continue; // 拇指側的腳座，凸出超過 3 mm 的部分要離下緣夠遠
          if ([-b, b].some(t => { const n = T.flat(s + t, 2.6).n; return n[0] * f.n[0] + n[1] * f.n[1] < 0.93 || T.flat(s + t, 5).e > 1.2; })) continue; // 螺絲要盡量正對著牆鎖進去，附近的牆也不能彎得太急
          const near = scr.map(q => atL({ ...p, u: f.u, n: f.n }, q.x, q.y)).filter(q => q[1] < LUG.boss + 2.9); if (near.some(([t]) => Math.abs(Math.abs(t) - b) < 6.1)) continue; // 離螺絲柱太近，換一個孔距
          Q.push({ s, B, b, p, low, e: fB.e, u: f.u, n: f.n, x: p.x + f.n[0] * CS.earO, y: p.y + f.n[1] * CS.earO, inner }); break; }
      }
        for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) { const a = Q[i], b = Q[j], h = Math.hypot(a.x - b.x, a.y - b.y); if (h < 32 || wrap(a.s - b.s, T.L) < 2 * B + 2) continue; const H = turn(hull([...C.pads, [a.x, a.y], [b.x, b.y]])); P.push({ v: bad(H) - Math.min(h, 90) * 0.08 + (a.inner ? 0 : 24) + (b.inner ? 0 : 24) + (a.e + b.e) + (28 - B) * 0.5 - (Math.min(a.low, 25) + Math.min(b.low, 25)) * 0.1, out: Math.max(...ks.map(k => outside(k, H))), q: [a, b].sort((a, b) => a.y - b.y) }); } }
      P.sort((a, b) => a.v - b.v); for (const c of P) { if (C.opts.length > 3) break; if (C.opts.length && c.out > C.opts[0].out + 8) continue; if (C.opts.every(q => Math.max(...q.q.map((e, i) => wrap(e.s - c.q[i].s, T.L))) > 21)) C.opts.push(c); }
      C.at = Math.min(o.feet || 0, Math.max(0, C.opts.length - 1)); if (C.opts.length) C.ears = C.opts[C.at].q.map(q => lugOf(q, O, T)); else notes.push('腳座只裝在拇指側和上緣，不裝下緣，免得擋手。這個排列的這兩邊太短，鎖不下兩個腳座，只能平放。'); clearOf(C);
    }
    return !two ? 0 : C.opts.length ? C.opts[0].out : 1e9; }; // 最外面的鍵離腳墊圍成的範圍多遠
  // 接口擋到腳座的位置時（沒有接口的話會穩得多），把接口往外側挪，再不行就換一邊
  const spots = [[1e9], ...(LK ? [x1 - 48, x1 - 75, x1 - 100].map(v => [v]) : []), ...(LK ? [[1e9, 1], [x1 - 75, 1], [x1 - 100, 1]] : [])]; let bestAt = null, last = null;
  for (const q of spots) { if (q[1] && bestAt.v < 1e9) break; const v = place(...q) + (LK && !C.link ? 1e9 : 0); last = q; if (!bestAt || v < bestAt.v - 3) bestAt = { v, q }; if (v <= 12 || !LK) break; if (q === spots[0]) { const S = shared || {}; S.ideal ??= place(0); last = null; if (v <= S.ideal + 3) break; } } if (bestAt.q !== last) place(...bestAt.q);
  const sup = [...C.pads, ...(C.ears.length ? C.ears.map(q => [q.x, q.y]) : C.flat)]; C.out = sup.length > 2 ? Math.max(...ks.map(k => outside(k, turn(hull(sup))))) : 0; return C;
}
// 腳座的外形：厚度照餘弦曲線從 0 長到 nose 再回到 0，兩端和側壁相切。側壁往外彎的那一頭直接切進牆裡，不順著牆繞
function lugOf(q, O, T) {
  const { B } = q, h = t => LUG.nose * (1 + Math.cos(Math.PI * t / B)) / 2, at = t => { const p = T.pt(q.s + t), n = T.flat(q.s + t, 2.5).n; return { p, n, w: (p.x - q.p.x) * q.n[0] + (p.y - q.p.y) * q.n[1] }; }, hollow = [-1, 1].map(k => at(k * B).w > 0.3), up = [], dn = [];
  for (let t = -B; t <= B + 1e-6; t += 1) { const { p, n, w } = at(t), e = h(t); up.push(hollow[t < 0 ? 0 : 1] ? [q.p.x + q.u[0] * t + q.n[0] * Math.max(e, w - 0.5), q.p.y + q.u[1] * t + q.n[1] * Math.max(e, w - 0.5)] : [p.x + n[0] * e, p.y + n[1] * e]); dn.push([p.x - n[0], p.y - n[1]]); }
  const r = 44, near = clip('and', [O], [rectRing(q.p.x - r, q.p.y - r, 2 * r, 2 * r)]), body = closeP(clip('or', [turn([...up, ...dn.reverse()])], near), 7, 0.02), P = clip('not', body, offset([O], LUG.gap)), ring = tidy(openP(P, 0.7, 0.02).filter(p => inRing([q.x, q.y], p))[0], 0.01);
  const bolts = [-1, 1].map(k => { const x = q.p.x + k * q.b * q.u[0], y = q.p.y + k * q.b * q.u[1], a = T.hit(x - q.n[0] * 12, y - q.n[1] * 12, ...q.n), p = a && T.pt(a.s); return p ? { s: a.s, x: p.x, y: p.y, u: q.u, n: q.n } : null; }).filter(Boolean); return { ...q, ring, bolts };
}
// 腳座的實體，座標和底殼相同。M3 的孔是橫的，照每層 0.2 mm 疊出來
const LUGS = new WeakMap();
function lugSolid(e, c, i, skin) {
  let m = LUGS.get(e); const key = `${c.D}|${c.zs}|${i}|${skin ? 1 : 0}`; if (m && m.has(key)) return m.get(key);
  const D = c.D, z = c.zs, items = [], ch = [[0.6, 0.12], [0.4, 0.3], [0.2, 0.55]], R = [turn(e.ring)], a = D - CS.ear; items.push({ z0: a + 0.6, z1: D - 0.6, add: R, raw: 1 }); ch.forEach(([h, d], k) => { const h1 = ch[k + 1] ? ch[k + 1][0] : 0, P = offset(R, -d); items.push({ z0: D - h, z1: D - h1, add: P, raw: 1 }, { z0: a + h1, z1: a + h, add: P, raw: 1 }); });
  for (const b of e.bolts) { const { box } = wallAt(b), w = CS.wall; for (let k = -16; k < 16; k++) { const y = (k + 0.5) * 0.2, q = r => Math.sqrt(Math.max(0, r * r - y * y)), s = q(LUG.head), t = q(1.7), Z = { z0: z + k * 0.2, z1: z + (k + 1) * 0.2 }; items.push({ ...Z, cut: [box(-s, s, -w - 40, -w - LUG.gap - LUG.grip), ...(t ? [box(-t, t, -w - 40, 0)] : [])] }); } }
  for (let k = 0; k <= i; k++) items.push({ z0: D - 0.6, z1: D, cut: [circRing(e.x + e.n[0] * 7.4 + e.u[0] * (k - i / 2) * 2.6 - e.n[0] * 0.3, e.y + e.n[1] * 7.4 + e.u[1] * (k - i / 2) * 2.6 - e.n[1] * 0.3, 0.8, 16)] }); // 底下的圓點：一點是後面那支，兩點是前面那支
  const st = stack([...items, { z0: a, z1: D - CS.nut - 0.4, cut: [circRing(e.x, e.y, 3.25)] }, ...nutTrap(e.x, e.y, 3.25, 10.3, D - CS.nut, D)], skin);
  if (!m) LUGS.set(e, m = new Map()); m.set(key, st); return st;
}
const lugSide = (e, c) => { const k = e.inner ? 1 : 0, v = c.O.map(p => p[k]), a = Math.min(...v), t = ((k ? e.p.y : e.p.x) - a) / (Math.max(...v) - a); return k ? '拇指側' + (t < 0.36 ? '偏上' : t > 0.64 ? '偏下' : '中間') : '上緣' + (t > 0.8 ? '靠內' : t > 0.68 ? '中間偏內' : '中間'); };
// 墊高角度 deg 時，每支調整腳從殼底伸出多少、螺桿要多長。底座本身高 CS.foot
function legsOf(c, deg) { const t = Math.tan(deg * Math.PI / 180); return c.ears.map(q => { const p = CS.pad + t * (q.x - c.pads[0][0]), need = CS.ear + 5 + p - CS.foot; return { p, need, bolt: M6L.find(l => l >= need) || M6L[M6L.length - 1] }; }); }
const minTilt = c => c.ears.length ? Math.max(...c.ears.map(q => Math.atan2(CS.foot - CS.pad, q.x - c.pads[0][0]) * 180 / Math.PI)) : 0;

// ---- 接口的三條銅線 ----
// 走在第三層：其他銅線的下面、主控板的下面，所以可以跨過任何一條線，只要避開焊點、軸、旋鈕、二極體、螺絲柱。角度、轉角半徑、並排間距和其他銅線相同
// M8 的三支腳離中心都是 1.78 mm。站在殼內看焊腳、定位板在上：4 號朝上時 1 號在左、3 號在右。rot：4 號朝 0 定位板、1 左、2 底面、3 右
// 左右兩半的銅線到接口的先後不同，把插座轉到對應的方向，銅線不用交叉，兩半的同號腳也都是同一條線
const m8Pin = (slot, rot) => { let [x, y] = { 1: [-1, 0], 3: [1, 0], 4: [0, 1] }[slot]; for (let i = 0; i < rot; i++) [x, y] = [-y, x]; return [x * LINKS.m8.pin, y * LINKS.m8.pin]; };
const zLink = d => Math.max(THICK + 2.5 * d + 0.2, THICK + 1 + 1.5 * d + 0.3), LPIN = [['VSYS', 39], ['GND', 38], ['GP4', 6]];
// 障礙：圓 [x, y, r] 和矩形 [x0, y0, x1, y1]。cost 是能過但最好不要過的地方：二極體上方、主控板上方
function linkMap(m) {
  const d = m.d, u = m.mcu, ring = m.form ? m.form.ring : frameRing(m.W, m.H, 3, 0), inn = offset([turn(ring)], -(1 + d / 2)), e = d / 2 + 0.35, R = (r, v) => [r.x - v, r.y - v, r.x + r.w + v, r.y + r.h + v];
  const cir = [...m.joints.filter(j => !j.mcu).map(j => [j.x, j.y, Math.max(1.05, d / 2 + 0.45) + e]), ...m.keys.map(k => [k.X, k.Y, SW.post + e]), ...m.cut.filter(q => q.screw).map(q => [q.x, q.y, 2.4 + 0.25 + e])], body = R(u, 0.3 + e), rec = m.encs.map(k => R(pocketOf(k), e)), cost = [[...body, 1.5], ...(m.box ? [[...R(m.box, 0.5), 1.5]] : [])];
  if (!m.bank) for (const q of m.diodes) { const [a, b] = q.pts.slice(-2); cost.push([Math.min(a[0], b[0]) - 1.5, Math.min(a[1], b[1]) - 1.5, Math.max(a[0], b[0]) + 1.5, Math.max(a[1], b[1]) + 1.5, 1.5]); }
  // 接好線的排針、Pico 背面的四個螺帽、USB 插頭的通道
  for (const j of m.joints) if (j.mcu) { const p = u.pads.find(q => Math.hypot(q.x - j.x, q.y - j.y) < 0.1); cir.push([j.x - p.in[0] * 0.45, j.y - p.in[1] * 0.45, 0.42 + d / 2 + e]); } for (const [x, y] of picoHoles(m)) cir.push([x, y, 2.35 + e]);
  { const q = picoBox(m, -6.25, -90, 6.25, -25.5), x = q.map(p => p[0]), y = q.map(p => p[1]); rec.push([Math.min(...x) - e, Math.min(...y) - e, Math.max(...x) + e, Math.max(...y) + e]); }
  const hits = (x, y) => cir.some(q => (x - q[0]) ** 2 + (y - q[1]) ** 2 < q[2] * q[2]) || rec.some(r => x > r[0] && x < r[2] && y > r[1] && y < r[3]) || !inn.some(r => inRing([x, y], r)); const tips = [6, 38, 39].map(n => u.pads.find(p => p.pin === n)).filter(Boolean).map(p => [p.x - p.in[0] * 2.8, p.y - p.in[1] * 2.8]); return { cir, rec, cost, inn, hits, e, tips };
}
// 螺帽座佔的範圍 [半寬, 從, 到]，接口的銅線不能進來
const tabZone = L => [[L.hw + 0.5, -4, L.near + 0.2]];
// 正面那兩層銅線不能進來的範圍 [半寬, 到多深]：螺帽座，銅線太粗的時候還有焊杯出來的那一段
const linkRoom = (L, d) => [[L.hw + 0.3, L.near + 0.2], ...(L.zc - L.pin - 0.4 < THICK + 2 * d + 0.1 ? [[L.pin + 1.2, L.deep]] : [])];
// 銅線、焊點、二極體取樣成一串圓點 [x, y, 半徑]
const wireDots = (m, X) => { const o = [], line = (p, r) => p.forEach((b, i) => { if (!i) return; const a = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8)); for (let k = 0; k <= n; k++) o.push([X({ x: a[0] + (b[0] - a[0]) * k / n }), a[1] + (b[1] - a[1]) * k / n, r]); }); m.nets.forEach(n => line(n.pts, m.d / 2)); m.diodes.forEach(q => line(q.pts, 1)); m.joints.forEach(j => { if (!j.mcu) o.push([X({ x: j.x }), j.y, 1.05]); }); return o; };
// 航插焊杯出來以後，銅線下降到第三層的位置。這裡要空著才放得下接口
const linkRise = (L, zc, d) => L.cup + 1 + Math.max(6, zc - zLink(d));
const linkStart = (K, L, zc, d) => [-1, 0, 1].map(k => wallAt(K).loc(k * (d + 0.5), linkRise(L, zc, d)));
// 二元堆積，陣列重複使用
let SEEK = null;
function seekHeap(n) {
  if (!SEEK || SEEK.G.length < n) { const hf = new Float32Array(n * 4), hs = new Int32Array(n * 4); let len = 0, tag = 0; SEEK = { G: new Float32Array(n), from: new Int32Array(n), seen: new Int32Array(n), tag: () => ++tag, clear: () => { len = 0; }, size: () => len, key: () => hf[0],
    push: (f, s) => { let i = len++; while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hs[i] = hs[p]; i = p; } hf[i] = f; hs[i] = s; },
    pop: () => { const out = hs[0], f = hf[--len], s = hs[len]; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= len) break; if (k + 1 < len && hf[k + 1] < hf[k]) k++; if (hf[k] >= f) break; hf[i] = hf[k]; hs[i] = hs[k]; i = k; } hf[i] = f; hs[i] = s; return out; } }; }
  return SEEK;
}
// 兩個轉角靠太近，圓角就只能縮小。把旁邊那一段平移開，讓每個轉角都有完整的半徑。ways：三條線的轉角點；span：兩個轉角至少隔多遠
function loosen(ways, span, blocked, gap, zones) {
  const L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), far = (a, b, c, d) => segHit(a, b, c, d) ? 0 : Math.min(ptSeg(a, c, d), ptSeg(b, c, d), ptSeg(c, a, b), ptSeg(d, a, b));
  const fits = (w, k, n, from, to) => { for (let i = Math.max(0, from); i < Math.min(n.length - 1, to); i++) { const a = n[i], b = n[i + 1]; if (i < n.length - 2 && i > 0 && blocked(a, b)) return false; if (i > 0 && zones.some(z => inRing(a, z) || inRing(b, z) || z.some((p, j) => segHit(a, b, p, z[(j + 1) % z.length])))) return false; if (ways.some((o, j) => j !== k && o.some((p, q) => q && far(a, b, o[q - 1], p) < gap - 0.03))) return false; for (let j = 0; j < n.length - 1; j++) if (Math.abs(j - i) > 1 && far(a, b, n[j], n[j + 1]) < gap - 0.03) return false; } return true; };
  for (let turnN = 0; turnN < 3; turnN++) ways.forEach((w, k) => { for (let i = 1; i < w.length - 2; i++) { const l = L(w[i], w[i + 1]); if (l > span - 0.05) continue; const u = [(w[i + 1][0] - w[i][0]) / l, (w[i + 1][1] - w[i][1]) / l]; let done = false;
    for (const s of [span, span * 0.8, span * 0.65]) { if (done || s < l + 0.3) break; const e = s - l; for (const fwd of [1, 0]) { const a = fwd ? i + 1 : i - 1, b = a + 1; if (a < 1 || b > w.length - 2) continue; const g = fwd ? e : -e, n = w.map((p, j) => j === a || j === b ? [p[0] + u[0] * g, p[1] + u[1] * g] : p), c = fwd ? [b, b + 1] : [a - 1, a], was = L(w[c[0]], w[c[1]]), now = L(n[c[0]], n[c[1]]), same = (w[c[1]][0] - w[c[0]][0]) * (n[c[1]][0] - n[c[0]][0]) + (w[c[1]][1] - w[c[0]][1]) * (n[c[1]][1] - n[c[0]][1]) > 0;
        if (!same || now < Math.min(was, span) - 0.01 || !fits(w, k, n, a - 1, b + 1)) continue; w.splice(0, w.length, ...n); done = true; break; } } } });
}
function linkWires(m, c, M) {
  const K0 = c.link, L = LINKS[c.kind], fl = c.flip, K = fl ? { x: m.W - K0.x, y: K0.y, u: [-K0.u[0], K0.u[1]], n: [-K0.n[0], K0.n[1]] } : K0, { loc } = wallAt(K), d = m.d, dl = Math.min(d, LINKD), P = d + 0.5, u = m.mcu, z3 = zLink(d), n1 = linkRise(L, c.zc, d), pad = n => u.pads.find(p => p.pin === n), pd = n => { const p = pad(n); return [p.x, p.y]; }, add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k];
  if (!pad(6) || !pad(39)) return null; const nD = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), { cir, rec, cost, inn, hits: hits0, e } = M;
  // 側壁內側鎖腳座的厚塊，銅線不能穿過去
  const lumps = c.ears.flatMap(q => q.bolts.map(b => turn(wallAt(b).box(-b.c[0] - e, b.c[1] + e, -1, LUG.boss + e).map(p => fl ? [m.W - p[0], p[1]] : p)))), hits = (x, y) => hits0(x, y) || lumps.some(r => inRing([x, y], r));
  const walk = (a, b, f) => { const n = Math.max(1, Math.ceil(nD(a, b) / 0.6)); for (let i = 0; i <= n; i++) if (f(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return true; return false; };
  const start = linkStart(K, L, c.zc, d), sdir = [-K.n[0], -K.n[1]], ax = Math.abs(sdir[0]) > Math.abs(sdir[1]) ? [Math.sign(sdir[0]), 0] : [0, Math.sign(sdir[1])]; if (start.some(p => hits(...p))) return null;
  // 主控的兩排針腳。近的那排從外側直接接進去。遠的那排從電路板背面橫跨過去：38 和 6 直直跨到針的內側，39 旁邊有螺帽，要繞到外側再接。out：從主控側面離開的方向
  const mid = (a, b) => [(pd(a)[0] + pd(b)[0]) / 2, (pd(a)[1] + pd(b)[1]) / 2], port = side => {
    const o = (side ? pad(39) : pad(6)).in.map(v => -v), q = 1.61 + 0.3 + e + 0.15, W = 17.78, dn = [(pd(38)[0] - pd(39)[0]) / 2.54, (pd(38)[1] - pd(39)[1]) / 2.54], over = n => [pd(n), add(pd(n), o, W + q)];
    // 39 的外側被螺絲柱擋住的時候，從斜 45 度接（s = 1）
    const go = (f, s) => side ? [{ i: 0, p: s ? [pd(39), add(add(pd(39), o, 1.6), dn, 1.6), add(add(pd(39), o, q), dn, 1.6)] : [pd(39), add(pd(39), o, q)] }, { i: 1, p: s ? [pd(38), add(add(pd(38), o, 1.6), dn, 1.6), add(add(pd(38), o, q), dn, 1.6)] : [pd(38), add(pd(38), o, q)] }, { i: 2, p: over(6) }]
      : [{ i: 2, p: [pd(6), add(pd(6), o, q)] }, { i: 1, p: over(38) }, { i: 0, p: [pd(39), s ? add(add(pd(39), o, -f), dn, f) : add(pd(39), o, -f), add(mid(36, 37), o, -f), add(mid(4, 5), o, q)] }];
    for (const s of [0, 1]) for (const f of side ? [0] : [3, 3.4, 2.6, 3.8, 2.3, 4.4, 5]) { const w = go(f, s); if (!w.some(z => z.p.length > 2 && walk(z.p[1], z.p[2], hits)) && !w.some(z => hits(...z.p[z.p.length - 1]))) return w.map(z => ({ ...z, o })); } return null; };
  const near = nD(add(mid(39, 38), pad(39).in, -4), start[1]) < nD(add(mid(39, 38), pad(39).in, 21.8), start[1]) ? [1, 0] : [0, 1]; let best = null;
  for (const sd of near) {
    const w = port(sd); if (!w) continue; const ends = w.map(q => q.p[q.p.length - 1]); if (best && ends.reduce((s, p) => s + Math.min(...start.map(q => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]))), 0) + 22 > best.sum) continue;
    // 格線：間距是並排間距的一半，再加上起點、終點自己的座標
    const xs = [], ys = [], all = [...start, ...ends], B = 28, x0 = Math.max(2, Math.min(...all.map(p => p[0])) - B), x1 = Math.min(m.W - 2, Math.max(...all.map(p => p[0])) + B), y0 = Math.max(2, Math.min(...all.map(p => p[1])) - B), y1 = Math.min(m.H - 2, Math.max(...all.map(p => p[1])) + B);
    const lines = (a, b, own) => { const v = [...new Set(own.map(t => +t.toFixed(3)))]; for (const t of own) for (const k of [-2, -1, 1, 2]) v.push(+(t + k * P).toFixed(3)); for (let t = a; t <= b; t += P / 2) if (!v.some(q => Math.abs(q - t) < 0.2)) v.push(+t.toFixed(3)); return v.filter(t => t >= a && t <= b).sort((p, q) => p - q).filter((t, i, l) => !i || t - l[i - 1] > 0.004); }; xs.push(...lines(x0, x1, all.map(p => p[0]))); ys.push(...lines(y0, y1, all.map(p => p[1])));
    const nx = xs.length, ny = ys.length; M.work = (M.work || 0) + nx * ny; const base = new Uint8Array(nx * ny), pen = [new Float32Array(nx * ny), new Float32Array(nx * ny)], lo = (v, t) => { let a = 0, b = v.length; while (a < b) { const c = (a + b) >> 1; if (v[c] < t) a = c + 1; else b = c; } return a; }, paint = (r, f) => { for (let j = lo(ys, r[1]); j < ny && ys[j] < r[3]; j++) for (let i = lo(xs, r[0]); i < nx && xs[i] < r[2]; i++) f(j * nx + i, xs[i], ys[j]); };
    base.fill(1);
    for (let j = 0; j < ny; j++) { const y = ys[j], row = j * nx; for (const r of inn) { const X = []; for (let p = 0, q = r.length - 1; p < r.length; q = p++) if ((r[p][1] > y) !== (r[q][1] > y)) X.push(r[p][0] + (y - r[p][1]) * (r[q][0] - r[p][0]) / (r[q][1] - r[p][1])); X.sort((a, b) => a - b); for (let t = 0; t + 1 < X.length; t += 2) for (let i = lo(xs, X[t]); i < nx && xs[i] < X[t + 1]; i++) base[row + i] = 0; } }
    for (const [x, y, r] of cir) paint([x - r, y - r, x + r, y + r], (k, a, b) => { if ((a - x) ** 2 + (b - y) ** 2 < r * r) base[k] = 1; }); for (const r of rec) paint(r, k => { base[k] = 1; }); for (const r of cost) paint(r, k => { pen[0][k] += r[4]; pen[1][k] += r[4]; });
    for (const [h, a, b] of [...tabZone(L), [2 * P, L.cup - 2, n1 - 0.4]]) { const q = [loc(-h, a), loc(h, a), loc(h, b), loc(-h, b)], v = i => q.map(p => p[i]); paint([Math.min(...v(0)), Math.min(...v(1)), Math.max(...v(0)), Math.max(...v(1))], (k, a, b) => { if (inRing([a, b], turn([...q]))) base[k] = 1; }); } for (const r of lumps) { const v = i => r.map(p => p[i]); paint([Math.min(...v(0)), Math.min(...v(1)), Math.max(...v(0)), Math.max(...v(1))], (k, a, b) => { if (inRing([a, b], r)) base[k] = 1; }); }
    for (const n of m.nets) for (let i = 1; i < n.pts.length; i++) { const [a, b] = [n.pts[i - 1], n.pts[i]], v = Math.abs(a[0] - b[0]) < 0.01, h = Math.abs(a[1] - b[1]) < 0.01; if (v === h) continue; const r = v ? [a[0] - d * 0.9, Math.min(a[1], b[1]), a[0] + d * 0.9, Math.max(a[1], b[1])] : [Math.min(a[0], b[0]), a[1] - d * 0.9, Math.max(a[0], b[0]), a[1] + d * 0.9]; paint(r, k => { pen[v ? 1 : 0][k] += 0.6; }); } // 疊在另一條線正上方會看不清楚，盡量錯開
    // 狀態是「格點 + 走橫的或直的」，轉一次彎多算 8 mm。先從每個焊盤倒著走一次，得到每一格離它還有多遠，之後正著找路就很快
    const at = p => lo(ys, p[1] - 0.003) * nx + lo(xs, p[0] - 0.003), axis = v => Math.abs(v[0]) > Math.abs(v[1]) ? 0 : 1, TURN = 8, pen0 = pen[0], pen1 = pen[1];
    const heap = seekHeap(nx * ny * 2), field = (busy, b, db, to) => {
      const D = new Float32Array(nx * ny * 2).fill(1e9); heap.clear(); D[b * 2 + db] = 0; heap.push(0, b * 2 + db); let left = to.length, f = 0; const want = new Set(to);
      const relax = (t, q, step, pk) => { if (base[t] || busy[t]) return; const v = f + step * (1 + pk), s1 = t * 2 + q, s2 = s1 ^ 1; if (v < D[s1] - 1e-3) { D[s1] = v; heap.push(v, s1); } if (v + TURN < D[s2] - 1e-3) { D[s2] = v + TURN; heap.push(v + TURN, s2); } };
      while (heap.size() && left) {
        f = heap.key(); const s = heap.pop(); if (f > D[s] + 1e-3) continue; if (want.delete(s)) left--;
        const k = s >> 1, q = s & 1;
        if (q === 0) { const kx = k % nx, pk = pen0[k]; if (kx > 0) relax(k - 1, 0, xs[kx] - xs[kx - 1], pk); if (kx + 1 < nx) relax(k + 1, 0, xs[kx + 1] - xs[kx], pk); }
        else { const ky = (k / nx) | 0, pk = pen1[k]; if (ky > 0) relax(k - nx, 1, ys[ky] - ys[ky - 1], pk); if (ky + 1 < ny) relax(k + nx, 1, ys[ky + 1] - ys[ky], pk); }
      }
      if (!left) for (let i = 0; i < D.length; i++) if (D[i] > f) D[i] = f; return { D, ok: !left };
    };
    const seek = (busy, a, b, da, db, F, ref) => {
      const { G, from, seen } = heap, tag = heap.tag(), rx = xs[(ref ? a : b) % nx], ry = ys[((ref ? a : b) / nx) | 0], D = F.D, s0 = a * 2 + da; heap.clear(); G[s0] = 0; seen[s0] = tag; from[s0] = -1; heap.push(D[s0], s0);
      while (heap.size()) {
        const f = heap.key(), s = heap.pop(), k = s >> 1, dr = s & 1, g = G[s]; if (f > g + D[s] + 0.01) continue;
        if (k === b && dr === db) { const o = []; for (let t = s; t >= 0; t = from[t]) o.push([xs[(t >> 1) % nx], ys[((t >> 1) / nx) | 0]]); return { g, p: o.reverse() }; }
        const kx = k % nx, ky = (k / nx) | 0;
        const off0 = db === 0 ? 0 : Math.abs(ys[ky] - ry) * 0.002, tr0 = dr === 0 ? 0 : TURN;
        if (kx + 1 < nx) { const t = k + 1; if (!base[t] && !busy[t]) { const n = t * 2, d = D[n]; if (d < 1e8) { const v = g + (xs[kx + 1] - xs[kx]) * (1 + pen0[t] + off0) + tr0; if (seen[n] !== tag || v < G[n] - 1e-3) { G[n] = v; seen[n] = tag; from[n] = s; heap.push(v + d, n); } } } }
        if (kx > 0) { const t = k - 1; if (!base[t] && !busy[t]) { const n = t * 2, d = D[n]; if (d < 1e8) { const v = g + (xs[kx] - xs[kx - 1]) * (1 + pen0[t] + off0) + tr0; if (seen[n] !== tag || v < G[n] - 1e-3) { G[n] = v; seen[n] = tag; from[n] = s; heap.push(v + d, n); } } } }
        const off1 = db === 1 ? 0 : Math.abs(xs[kx] - rx) * 0.002, tr1 = dr === 1 ? 0 : TURN;
        if (ky + 1 < ny) { const t = k + nx; if (!base[t] && !busy[t]) { const n = t * 2 + 1, d = D[n]; if (d < 1e8) { const v = g + (ys[ky + 1] - ys[ky]) * (1 + pen1[t] + off1) + tr1; if (seen[n] !== tag || v < G[n] - 1e-3) { G[n] = v; seen[n] = tag; from[n] = s; heap.push(v + d, n); } } } }
        if (ky > 0) { const t = k - nx; if (!base[t] && !busy[t]) { const n = t * 2 + 1, d = D[n]; if (d < 1e8) { const v = g + (ys[ky] - ys[ky - 1]) * (1 + pen1[t] + off1) + tr1; if (seen[n] !== tag || v < G[n] - 1e-3) { G[n] = v; seen[n] = tag; from[n] = s; heap.push(v + d, n); } } } }
      }
      return null;
    };
    const din = w.map(q => axis(q.o)), da = axis(ax), block = (busy, pts) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], g = P - 0.02; paint([Math.min(a[0], b[0]) - g, Math.min(a[1], b[1]) - g, Math.max(a[0], b[0]) + g, Math.max(a[1], b[1]) + g], (k, x, y) => { if (ptSeg([x, y], a, b) < g) busy[k] = 1; }); } };
    // 自己那一段固定的路也不能走回頭。得到每種接法最短要多長，再從最短的接法開始排，三條都不相碰才算數。左中右的順序不交錯的優先，看起來才像一束
    const st = start.map(at), en = ends.map(at), own = w.map(q => { const p = [...q.p], n = p.length, l = nD(p[n - 1], p[n - 2]); p[n - 1] = add(p[n - 1], q.o, -Math.min(l, P + 0.1)); return p; }), fixed = w.map((q, k) => { const busy = new Uint8Array(nx * ny); block(busy, own[k]); w.forEach((z, j) => { if (j !== k) block(busy, z.p); }); return busy; });
    const far = w.map((q, k) => field(fixed[k], en[k], din[k], st.map(s => s * 2 + da))), lone = far.map((F, k) => st.map(s => fixed[k][s] || base[s] || base[en[k]] || fixed[k][en[k]] ? 1e9 : F.D[s * 2 + da])), perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(p => [p.reduce((s, t, k) => s + lone[k][t], 0) + (p[1] === 1 ? 0 : 8), p]).sort((a, b) => a[0] - b[0]);
    for (const [low, perm] of perms) { if (low >= 1e9 || (best && low >= best.sum - 4)) break;
      for (const [ref, ...ord] of [[1, 0, 1, 2], [0, 2, 1, 0], [0, 0, 1, 2], [1, 2, 1, 0], [0, 1, 0, 2]]) { const got = []; let sum = low;
        for (const k of ord) { const busy = fixed[k].slice(); w.forEach((q, j) => { if (j !== k) got[j] ? block(busy, got[j].p) : block(busy, [start[perm[j]], add(start[perm[j]], ax, 2)]); }); const r = busy[st[perm[k]]] || busy[en[k]] ? null : seek(busy, st[perm[k]], en[k], da, din[k], far[k], ref); if (!r) { sum = 1e9;
 break; } got[k] = r; sum += r.g - lone[k][perm[k]]; if (best && sum >= best.sum) { sum = 1e9; break; } }
        if (sum < 1e9 && (!best || sum < best.sum)) best = { sum, low, got: got.map((q, k) => ({ q, w: w[k], t: perm[k] - 1 })) }; if (best && best.sum < low + 4) break; } }
  }
  if (!best) return null; const hs = ['1', '3', '4'], o0 = loc(0, 0), ix = loc(0, 1), lx = loc(1, 0), see = Math.sign((lx[0] - o0[0]) * (ix[1] - o0[1]) - (lx[1] - o0[1]) * (ix[0] - o0[0])), lane = i => best.got.find(q => q.w.i === i).t * see, rot = lane(2) ? 2 + lane(2) : lane(0) < 0 ? 0 : 2;
  const all = best.sum, bare = l => { const o = l.map(p => [p[0], p[1]]); for (let i = 1; i < o.length - 1; i++) for (const v of [0, 1]) if (Math.abs(o[i][v] - o[i - 1][v]) < 0.1) o[i][v] = o[i - 1][v]; const e = o.length - 1; for (const v of [0, 1]) for (let i = e - 1; i > 0 && Math.abs(o[i][v] - o[e][v]) < 0.1; i--) o[i][v] = o[e][v];
    for (let g = 1; g;) { g = 0; for (let i = 1; i < o.length - 1; i++) { const [a, p, b] = o.slice(i - 1, i + 2); if (Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) <= 0.03 * nD(a, b)) { o.splice(i, 1); g = 1; break; } } } return o; };
  const way = best.got.map(({ q, w, t }) => bare([loc(t * P, L.cup + 1), ...q.p, ...[...w.p].reverse().slice(1)])); loosen(way, 2 * m.round, (a, b) => walk(a, b, hits), P, tabZone(L).map(([h, a, b]) => turn([loc(-h, a), loc(h, a), loc(h, b), loc(-h, b)])).concat([turn([loc(-2 * P, L.cup - 2), loc(2 * P, L.cup - 2), loc(2 * P, n1 - 0.4), loc(-2 * P, n1 - 0.4)])]));
  return best.got.map(({ q, w, t }, wi) => { // 從接口往主控：焊杯、下降、走線、焊盤
    const pin3 = m8Pin(hs[w.i], rot), tc = pin3[0] * see, zc = c.zc - pin3[1], cup = [loc(tc, L.tail - 2), loc(tc, L.cup + 1)], [name, pin] = LPIN[w.i], ns = way[wi].slice(1), end = ns[ns.length - 1];
    const p3 = [[...cup[0], zc]], rise = Math.max(6, zc - z3), side0 = tc - t * P, flat = round(way[wi], m.round), ease = v => v >= 1 ? 1 : v * v * (3 - 2 * v); let go = 0; // 出焊杯以後一邊下降一邊靠攏。和後面的走線一起倒圓角，才不會有折角
    flat.forEach((b, i) => { const a = i ? flat[i - 1] : b, l = nD(a, b), k = go < rise + 1 || nD(b, end) < 6 || nD(a, end) < 6 ? Math.max(1, Math.ceil(l / 0.4)) : 1; for (let j = i ? 1 : k; j <= k; j++) { const q = [a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k], s = go + l * j / k, w = side0 * (1 - ease(s / 4)), g = loc(w, 0), g0 = loc(0, 0); p3.push([q[0] + g[0] - g0[0], q[1] + g[1] - g0[1], zc + (z3 - zc) * ease(s / rise)]); } go += l; });
    p3.splice(0, p3.length, ...upright(p3, dl).pts);
    return { kind: 'link', d: dl, keys: [], id: name, pin, rot, cost: all, slot: hs[w.i], pts: [cup[0], cup[1], ...flat.slice(1)], ns: [cup[1], ...ns], p3, len: p3.reduce((s, p, i) => i ? s + Math.hypot(p[0] - p3[i - 1][0], p[1] - p3[i - 1][1], p[2] - p3[i - 1][2]) : 0, 0) };
  }).sort((a, b) => b.pin - a.pin);
}

// 一疊水平切片。每片 { z0, z1, add, cut }，同一高度先聯集再挖。skin：只留看得到的面，給 3D 預覽用（層和層之間的面會透出條紋）
function stack(items, skin) {
  const zs = [...new Set(items.flatMap(q => [q.z0, q.z1]).map(z => +z.toFixed(4)))].sort((a, b) => a - b), tri = [], lay = []; let vol = 0;
  for (let k = 1; k < zs.length; k++) { const a = zs[k - 1], b = zs[k], on = items.filter(q => q.z0 < b - 1e-6 && q.z1 > a + 1e-6), addOn = on.filter(q => q.add && q.add.length), A = addOn.flatMap(q => q.raw ? q.add : q.add.map(r => turn(r))), X = on.flatMap(q => q.cut || []).map(r => turn(r)); if (!A.length) continue; let P = addOn.length === 1 && addOn[0].raw ? A : clip('or', A); if (X.length) P = clip('not', P, X); vol += areaOf(P) * (b - a); if (skin) lay.push({ P, a, b }); else slab(P, a, b, tri); }
  lay.forEach(({ P, a, b }, i) => { const lo = lay[i - 1], hi = lay[i + 1], cap = q => q ? clip('not', P, offset(q.P, 0.01)) : P; slab(P, a, b, tri, 0); slab(cap(lo && lo.b === a ? lo : null), a, b, tri, 1); slab(cap(hi && hi.a === b ? hi : null), a, b, tri, 2); });
  return { tri, vol: vol / 1000 };
}
// 去掉離直線不到 e 的點（Douglas–Peucker），檔案才不會太大
function thin(r, e) {
  const n = r.length; if (n < 9) return r; let far = 0, d0 = 0; r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > d0) { d0 = d; far = i; } }); const keep = new Uint8Array(n); keep[0] = keep[far] = 1;
  const go = [[0, far], [far, n]]; while (go.length) { const [a, b] = go.pop(); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = ptSeg(r[i], r[a], r[b % n]); if (d > m) { m = d; k = i; } } if (m > e) { keep[k] = 1; go.push([a, k], [k, b]); } } const o = r.filter((p, i) => keep[i]); return o.length > 2 ? o : r;
}
function slab(P, a, b, tri, only) {
  const R = P.map(r => thin(tidy(r), 0.02)).filter(r => r.length > 2 && Math.abs(area2(r)) > 0.04), out = R.filter(r => area2(r) > 0), hol = R.filter(r => area2(r) < 0), own = new Map(out.map(r => [r, []]));
  for (const h of hol) { const o = out.filter(r => inRing(h[0], r)).sort((x, y) => area2(x) - area2(y))[0]; if (o) own.get(o).push(h); }
  for (const [o, hs] of own) { if (only == null || only === 1) fillRing(o, hs, a, false, tri); if (only == null || only === 2) fillRing(o, hs, b, true, tri); if (only) continue; wallRing(o, false, a, b, tri); for (const h of hs) wallRing(h, true, a, b, tri); }
}
// 螺絲孔順著螺絲的方向直直穿過牆。牆在轉彎的地方，內外兩面的圈不一樣，各自算
function boreAt(q, s, O, I, T, z, r0 = LUG.ins) {
  const n = O.length, face = k => { const a = []; for (let t = -9; t <= 9; t += 0.05) { const w = s + t; let i = 0; while (i < n - 1 && T.S[i + 1] <= w) i++; const j = (i + 1) % n, f = (w - T.S[i]) / (T.S[i + 1] - T.S[i] || 1), R = k ? I : O; a.push([w, (R[i][0] + (R[j][0] - R[i][0]) * f - q.x) * q.u[0] + (R[i][1] + (R[j][1] - R[i][1]) * f - q.y) * q.u[1]]); } return v => { for (let i = 1; i < a.length; i++) { const [p, b] = [a[i - 1], a[i]]; if ((p[1] - v) * (b[1] - v) <= 0 && Math.abs(b[1] - p[1]) > 1e-9) return p[0] + (b[0] - p[0]) * (v - p[1]) / (b[1] - p[1]); } return s + v; }; };
  const [r, inn] = [0, 1].map(k => { const at = face(k); return circRing(0, z, r0, 40).map(p => [at(p[0]), p[1]]); }); return { r, in: inn };
}
// 側壁：把牆攤平成長條，在 (s, z) 平面上挖洞，再捲回外框。holes 是 (s, z) 的圈，bev 是外側洞緣斜進去的量，in 是孔斜著穿過牆時內側那一圈。外框第一點是接縫，不能有洞跨過。gap：最後一點到第一點之間是開口，不做牆
function wallShell(O, I, z0, z1, holes, bev, tri, gap) {
  const T = track(O), n = O.length, end = gap ? T.S[n - 1] : T.L, snap = new Map(), q3 = v => Math.round(v * 200) / 200; T.S.forEach(s => { for (const d of [-1, 0, 1]) snap.set(Math.round(s * 200) + d, s); }); const sn = v => snap.get(Math.round(v * 200)) ?? q3(v), fix = r => r.map((p, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], ds = b[0] - a[0], dz = b[1] - a[1], g = Math.round(p[0]); return Math.abs(ds) > 0.9 * Math.abs(dz) && Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(b[0] - p[0], b[1] - p[1])) > 0.95 ? [sn(g), p[1] + (sn(g) - p[0]) * dz / ds] : [sn(p[0]), p[1]]; }); // 點沿著洞緣滑到每 1 mm 的格線上，三角面才不會太多
  const hs = holes.map(h => { const r = turn(h.r), e = h.bev === false ? 0 : bev; if (h.top) { const q = r.map(p => [sn(p[0]), p[1]]); return [q, q]; } return [fix(e ? grown(r, e) : r), fix(h.in ? turn(h.in) : r)]; }), G = [0, 1].map(k => hs.map(h => h[k])), S = [...new Set([...T.S.filter(s => s <= end), ...hs.flat().flatMap(r => r.map(p => p[0]))])].sort((a, b) => a - b), at = new Map(S.map((s, i) => [s, i]));
  const seg = []; { let i = 0; S.forEach((s, k) => { while (i < n - 1 && T.S[i + 1] <= s + 1e-9 && k < S.length - 1) i++; seg.push(i); }); }
  const P = (s, z, t) => { const k = at.get(s), last = k === S.length - 1, i = last ? (gap ? n - 2 : 0) : seg[k], f = last ? (gap ? 1 : 0) : (s - T.S[i]) / (T.S[i + 1] - T.S[i]), j = (i + 1) % n, a = O[i], b = O[j], c = I[i], d = I[j], w = t / CS.wall, x0 = a[0] + (b[0] - a[0]) * f, y0 = a[1] + (b[1] - a[1]) * f, x1 = c[0] + (d[0] - c[0]) * f, y1 = c[1] + (d[1] - c[1]) * f; return [x0 + (x1 - x0) * w, y0 + (y1 - y0) * w, z]; };
  // 每條洞緣在所有直線 S 上切開
  const cutUp = (a, b) => { const i = at.get(a[0]), j = at.get(b[0]), o = [a]; if (i < j) for (let k = i + 1; k < j; k++) o.push([S[k], a[1] + (b[1] - a[1]) * (S[k] - a[0]) / (b[0] - a[0])]); else for (let k = i - 1; k > j; k--) o.push([S[k], a[1] + (b[1] - a[1]) * (S[k] - a[0]) / (b[0] - a[0])]); o.push(b); return o; };
  const depth = [0, bev ? Math.min(0.8, bev * 1.3) : 0], edges = G.map(R => R.map(r => r.map((p, i) => cutUp(p, r[(i + 1) % r.length]))));
  for (const [k, t] of [[0, 0], [1, CS.wall]]) {
    const E = Array.from({ length: S.length }, () => []), pts = Array.from({ length: S.length }, () => []); for (const r of edges[k]) for (const e of r) for (let i = 1; i < e.length; i++) { const [a, b] = [e[i - 1], e[i]], ia = at.get(a[0]), ib = at.get(b[0]); pts[ia].push(a[1]); if (ia === ib) continue; E[Math.min(ia, ib)].push(ia < ib ? [a[1], b[1]] : [b[1], a[1]]); }
    for (let i = 0; i < S.length - 1; i++) { const e = E[i].sort((a, b) => a[0] + a[1] - b[0] - b[1]), lim = [[z0, z0], ...e, [z1, z1]];
      for (let j = 0; j < lim.length; j += 2) { const lo = lim[j], hi = lim[j + 1], ch = (c, u, v) => [u, ...[...new Set(pts[c])].filter(z => z > u + 1e-9 && z < v - 1e-9).sort((a, b) => a - b), ...(v > u + 1e-9 ? [v] : [])], A = ch(i, lo[0], hi[0]), B = ch(i + 1, lo[1], hi[1]); let a = 0, b = 0;
        while (a < A.length - 1 || b < B.length - 1) { const adv = b >= B.length - 1 || (a < A.length - 1 && A[a + 1] < B[b + 1]), pa = P(S[i], A[a], t), pb = P(S[i + 1], B[b], t), pc = adv ? P(S[i], A[++a], t) : P(S[i + 1], B[++b], t); tri.push(k ? [pb, pa, pc] : [pa, pb, pc]); } } }
  }
  const open = hs.filter((h, i) => holes[i].top).map(h => h[0].map(p => p[0])).map(x => [Math.min(...x), Math.max(...x)]); // 上緣打開的缺口（USB），頂面不封
  for (let i = 0; i < S.length - 1; i++) { const a = [0, CS.wall].map(t => P(S[i], z0, t)), b = [0, CS.wall].map(t => P(S[i + 1], z0, t)), c = [0, CS.wall].map(t => P(S[i], z1, t)), d = [0, CS.wall].map(t => P(S[i + 1], z1, t)); if (!open.some(o => S[i] > o[0] - 1e-6 && S[i + 1] < o[1] + 1e-6)) tri.push([a[0], b[1], b[0]], [a[0], a[1], b[1]]); tri.push([c[0], d[0], d[1]], [c[0], d[1], c[1]]); }
  if (gap) for (const [i, r] of [[0, 0], [S.length - 1, 1]]) { const [a, b, c, d] = [[z0, 0], [z1, 0], [z1, CS.wall], [z0, CS.wall]].map(([z, t]) => P(S[i], z, t)); tri.push(...(r ? [[a, c, b], [a, d, c]] : [[a, b, c], [a, c, d]])); } // 開口兩端的斷面
  // 洞的內壁：外側的圈（外斜）接到 depth，再直直通到內側
  const band = (A, ta, B, tb) => { let i = 0, j = 0; const la = A.length - 1, lb = B.length - 1; while (i < la || j < lb) { const adv = j >= lb || (i < la && (i + 1) / la <= (j + 1) / lb), p = P(A[i][0], A[i][1], ta), q = P(B[j][0], B[j][1], tb), r = adv ? P(A[++i][0], A[i][1], ta) : P(B[++j][0], B[j][1], tb); tri.push([q, p, r]); } };
  edges[0].forEach((r, h) => r.forEach((e, i) => { const f = edges[1][h][i]; if (holes[h].top && e.every(p => Math.abs(p[1] - z0) < 1e-6)) return; const lv = hs[h][0] !== hs[h][1] && bev && holes[h].bev !== false; if (lv) { band(e, 0, f, depth[1]); band(f, depth[1], f, CS.wall); } else band(e, 0, f, CS.wall); }));
}
// 牆頂一圈：外緣照 prof 的輪廓收邊。cuts：USB 缺口 [從, 到]，這幾段不做
function rimShell(O, I, prof, z1, tri, gap, cuts = []) {
  const lv = [...prof.filter(p => p[0] < z1), [z1, 0]].map(([z, e]) => [z, grown(O, -e)]), Q = (a, b, c, d) => tri.push([a, b, c], [a, c, d]);
  const ring = (I, lv, shut) => { const n = I.length; if (!shut) for (const [i, r] of [[0, 0], [n - 1, 1]]) { const p = [[...I[i], lv[0][0]], ...lv.map(([z, A]) => [...A[i], z]), [...I[i], z1]]; for (let k = 2; k < p.length; k++) tri.push(r ? [p[0], p[k], p[k - 1]] : [p[0], p[k - 1], p[k]]); }
    for (let i = 0; i < n - (shut ? 0 : 1); i++) { const j = (i + 1) % n; for (let k = 1; k < lv.length; k++) { const [za, A] = lv[k - 1], [zb, B] = lv[k]; Q([...A[i], za], [...A[j], za], [...B[j], zb], [...B[i], zb]); } const [z0, A] = lv[0], B = lv[lv.length - 1][1]; Q([...I[i], z0], [...I[j], z0], [...A[j], z0], [...A[i], z0]); Q([...B[i], z1], [...B[j], z1], [...I[j], z1], [...I[i], z1]); Q([...I[j], z0], [...I[i], z0], [...I[i], z1], [...I[j], z1]); } };
  if (!cuts.length) return ring(I, lv, !gap); const T = track(O), n = O.length, end = gap ? T.S[n - 1] : T.L, keep = []; let e = 0; for (const [a, b] of [...cuts].sort((p, q) => p[0] - q[0])) { if (a > e) keep.push([e, a]); e = Math.max(e, b); } if (end > e) keep.push([e, end]);
  for (const [a, b] of keep) { const S = [a, ...T.S.slice(0, n).filter(s => s > a + 0.02 && s < b - 0.02), b], at = (R, s) => { let i = 0; while (i < n - 1 && T.S[i + 1] <= s + 1e-9 && (i + 1 < n - 1 || !gap)) i++; const f = (s - T.S[i]) / (T.S[i + 1] - T.S[i] || 1), p = R[i], q = R[(i + 1) % n]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; }; ring(S.map(s => at(I, s)), lv.map(([z, A]) => [z, S.map(s => at(A, s))]), false); }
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
  const c = m.cas, { W, H, F: Fz, D, O, link: K } = c, fl = c.flip, bio = !!(m.look && m.look.bio), X = P => fl ? flipX(P, W) : P.map(r => turn(r)), R1 = r => fl ? { ...r, x: W - r.x - (r.w || 0) } : r, items = [], cut = [], bosses = [];
  const LK = LINKS[c.kind], ws = K ? K.w + 0.3 : 0;
  // 底座：對準定位板每一根支撐柱
  const foot = p.posts.map(q => { if (q.r) return null; const r = q.ring ? turn(q.ring) : rr(q); return X([r])[0]; }).filter(Boolean).flatMap(r => offset([r], 0.4)), scr = p.posts.filter(q => q.r).map(q => R1({ x: q.x, y: q.y }));
  if (foot.length) items.push({ z0: TALL, z1: Fz, add: foot }); 
  for (const s of scr) { items.push({ z0: TALL, z1: Fz, add: [circRing(s.x, s.y, 4)] }, { z0: TALL, z1: c.zn - 0.4, cut: [circRing(s.x, s.y, 1.2, 24)] }, ...nutTrap(s.x, s.y, 1.2, 4.3, c.zn, D)); }
  const pads = [...c.pads, ...c.flat]; for (const [x, y] of pads) { cut.push({ z0: D - CS.padD, z1: D, cut: [circRing(x, y, CS.padR)] }); }
  // 接口：側壁開一個缺口讓三條銅線出去，定位板的凸片從上面蓋住它，外面由法蘭蓋住
  const T0 = track(O), zone = c.usb.map(q => [q.s, q.w + 3.2]), nuts = K ? [-1, 1].map(k => { const p = T0.pt(K.s + k * LK.bolt); return { s: K.s + k * LK.bolt, x: p.x, y: p.y, u: K.u, n: K.n }; }) : [];
  if (K) {
    const g = (LK.hw + 2.6 - ws) / 2; for (const k of [-1, 1]) zone.push([K.s + k * (ws + g), g]); // 區塊貼著的牆面不開孔
    // 兩塊 M2 螺帽座：螺帽從上面滑進槽裡，裝上定位板就掉不出來
    for (const k of [-1, 1]) { const t = k * LK.bolt; bosses.push(wallStack(K, [{ z0: -0.8, z1: LK.near, add: [rectRing(t - 3.5, CS.top, 7, Fz - CS.top)] }, { z0: 0.4, z1: 2.3, cut: [rectRing(t - 2.15, CS.top - 1, 4.3, c.zc + 2.4 - CS.top + 1)] }, { z0: -0.8, z1: LK.near, cut: [circRing(t, c.zc, 1.2, 24)] }])); }
  }
  // 腳座的兩顆 M3：側壁內側加厚，從外面壓進熱熔銅螺母
  for (const e of c.ears) { zone.push([e.s, e.b + 5.6]); for (const q of e.bolts) bosses.push(wallStack(q, [{ z0: -0.8, z1: LUG.boss, add: [rectRing(-q.c[0], c.zs - LUG.bw, q.c[0] + q.c[1], Fz - c.zs + LUG.bw)] }, { z0: -0.8, z1: LUG.hole, cut: [circRing(0, c.zs, LUG.ins, 40)] }])); }
  c.screws = scr;
  const holes = c.floor.holes;
  c.holesOut = holes; c.open = areaOf(holes) / (area2(O) / 2); const plate = [turn(O)], ch = bio ? [[0.6, 0.12], [0.4, 0.3], [0.2, 0.55]] : [[0.2, 0.25]], body = clip('not', plate, holes); // 殼底朝下的邊緣磨圓，最底一層退縮
  items.push({ z0: Fz, z1: D - ch[0][0], add: body, raw: 1 }); ch.forEach(([h, e], i) => items.push({ z0: D - h, z1: D - (ch[i + 1] ? ch[i + 1][0] : 0), add: offset(body, -e), raw: 1 }));
  const st = stack([...items, ...cut]), tri = st.tri;
  // 側壁：有接口時從缺口的一邊走到另一邊，沒有接口時接縫放在第一個實心區
  const s0 = K ? K.s + ws : zone[0][0] - zone[0][1] + 0.3, stop = K ? T0.L - 2 * ws : T0.L, pos = s => (((s - s0) % T0.L) + T0.L) % T0.L, bolts = [...c.ears.flatMap(e => e.bolts), ...nuts].map(q => pos(q.s));
  // 開口兩邊的直邊上多放一點，內外兩面的孔才會正對
  const own = T0.S.slice(0, -1).map(pos).filter(s => s > 0.05 && s < stop - 0.05), more = [...c.usb.flatMap(q => [pos(q.s) - q.w - 0.6, pos(q.s) + q.w + 0.6]), ...bolts.flatMap(s => [s - 2.6, s + 2.6])].filter(s => s > 0.3 && s < stop - 0.3 && own.every(v => Math.abs(v - s) > 0.3)), O2 = [0, ...[...own, ...more].sort((a, b) => a - b), ...(K ? [stop] : [])].map(s => { const p = T0.pt(s0 + s); return [p.x, p.y]; }), I2 = grown(O2, -CS.wall), T = track(O2), Lw = K ? T.S[O2.length - 1] : T.L;
  const z = zone.map(([s, w]) => [pos(s) - w, pos(s) + w]).sort((a, b) => a[0] - b[0]), segs = []; let e = 0; for (const [a, b] of z) { if (a - e > 0) segs.push([e, a]); e = Math.max(e, b); } if (Lw - e > 0) segs.push([e, Lw]);
  const zb = Fz - 0.8, sh = sideHoles(segs, CS.top, zb, bio).flatMap(r => { const x = r.map(p => p[0]), a = Math.min(...x), b = Math.max(...x), f = bio ? 12 : 13; return arch(r, T.flat((a + b) / 2, f / 2).e > 0.6 ? 5 : f, bio); }), near = v => T.S.reduce((a, s) => Math.abs(s - v) < Math.abs(a - v) ? s : a, 1e9), hold = v => Math.abs(near(v) - v) < 0.25 ? near(v) : v, usbR = c.usb.map(q => [hold(Math.floor(pos(q.s) - q.w)), hold(Math.ceil(pos(q.s) + q.w))]), usbH = usbR.map(([a, b]) => ({ r: [[a, 1], [b, 1], ...[0, 1, 2, 3, 4].map(i => [b - 1.2 + 1.2 * Math.cos(i * Math.PI / 8), 5 + 1.2 * Math.sin(i * Math.PI / 8)]), ...[4, 3, 2, 1, 0].map(i => [a + 1.2 - 1.2 * Math.cos(i * Math.PI / 8), 5 + 1.2 * Math.sin(i * Math.PI / 8)])], bev: false, top: 1 })), wall = [...sh.map(r => ({ r })), ...usbH, ...c.ears.flatMap(e => e.bolts).map(q => ({ ...boreAt(q, pos(q.s), O2, I2, T, c.zs), bev: false })), ...nuts.map(q => ({ ...boreAt(q, pos(q.s), O2, I2, T, c.zc, 1.2), bev: false }))];
  const tw = [], tr = []; wallShell(O2, I2, 1, Fz, wall, bio ? 0.5 : 0, tw, !!K); rimShell(O2, I2, bio ? PROF.soft : [[0, 0]], 1, tr, !!K, usbR);
  const tb = bosses.flatMap(b => b.tri), Aw = Lw * Fz, Ah = wall.reduce((s, h) => s + Math.abs(area2(h.r)) / 2, 0); c.sideOpen = sh.reduce((s, r) => s + Math.abs(area2(r)) / 2, 0) / (T.L * D);
  return { tri: [...tri, ...tw, ...tr, ...tb], parts: [{ n: 'floor', tri }, { n: 'wall', tri: tw }, { n: 'rim', tri: tr }, ...bosses.map(b => ({ n: 'boss', tri: b.tri }))], lugs: c.ears.map((e, i) => ({ ...lugSolid(e, c, i), e })), vol: bosses.reduce((s, b) => s + b.vol * 0.85, 0) + st.vol + (Aw - Ah) * CS.wall * 0.985 / 1000, holes, sideN: sh.length, side: sh };
}
// 規則風格：實心大塊用 19.05 的格子切開，肋條寬 RIB
function gridCells(P) { const xs = P.flat().map(p => p[0]), ys = P.flat().map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, nx = Math.max(1, Math.round(w / U)), ny = Math.max(1, Math.round(h / U)), a = w / nx, b = h / ny, out = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push(rectRing(x0 + i * a + (i ? RIB / 2 : 0), y0 + j * b + (j ? RIB / 2 : 0), a - (i ? RIB / 2 : 0) - (i < nx - 1 ? RIB / 2 : 0), b - (j ? RIB / 2 : 0) - (j < ny - 1 ? RIB / 2 : 0))); return out; }
// 列印方向：殼底貼平台，不用翻面
function casePrint(m, s) { const c = m.cas, f = c.flip, t = s.tri.map(q => q.map(([x, y, z]) => [f ? c.W - x : x, c.H - y, c.D - z])); if (f) t.forEach(q => q.reverse()); let a = 1e9, b = 1e9; for (const q of t) for (const p of q) { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; } for (const q of t) for (const p of q) { p[0] -= a; p[1] -= b; } return t; }
const span = P => { const x = P.map(p => p[0]), y = P.map(p => p[1]); return [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)]; }, caseBox = c => span(c.O);
// 腳座印的時候底面朝下，兩支並排
function lugPrint(m, s) { const c = m.cas, f = c.flip, out = []; let x0 = 0; for (const { tri } of s.lugs) { const t = tri.map(q => q.map(([x, y, z]) => [f ? x : -x, y, c.D - z])); if (f) t.forEach(q => q.reverse()); const P = t.flat(), a = Math.min(...P.map(p => p[0])), b = Math.min(...P.map(p => p[1])), w = Math.max(...P.map(p => p[0])) - a; for (const q of t) out.push(q.map(p => [p[0] - a + x0, p[1] - b, p[2]])); x0 += w + 6; } return out; }
// 接口和腳座的螺絲在定位板底下佔的範圍（這塊板自己的方向），支撐柱要讓開
function caseBoxes(c) { const K = c.link, own = P => { const x = P.map(p => c.flip ? c.W - p[0] : p[0]), y = P.map(p => p[1]), x0 = Math.min(...x), y0 = Math.min(...y); return { x: x0, y: y0, w: Math.max(...x) - x0, h: Math.max(...y) - y0 }; }; return [...(K ? [own(wallAt(K).box(-K.hw, K.hw, 0, K.near)), own(wallAt(K).box(-K.mid, K.mid, 0, K.deep))] : []), ...c.ears.flatMap(e => e.bolts.map(q => own(wallAt(q).box(-q.c[0], q.c[1], 0, LUG.boss))))]; }
// 定位板往外凸的一片：插進側壁的缺口，從上面蓋住三條銅線。solder：焊點上方，這一塊定位板不鏤空，從正面看不到焊點
function tabOf(c) {
  const K = c.link, L = LINKS[c.kind], q = c.flip ? P => P.map(p => [c.W - p[0], ...p.slice(1)]).reverse() : P => P, { box } = wallAt(K);
  return { solder: turn(q(box(-L.pin - 2.4, L.pin + 2.4, 0, L.cup + 2))), ring: turn(q(box(-L.w, L.w, 0.15 - CS.wall, 1.8))) };
}
// 接口區塊：另外印的零件，左右兩半相同。座標是 (沿著牆, 高度, 離外側面多遠)。背面中間一條上下貫通的槽，法蘭放在裡面，鎖螺帽的時候扳手從上下夾得到法蘭的平邊
function blockItems(c, bio) {
  const L = LINKS[c.kind], all = L.face + L.leg, R = openP([rectRing(-L.bw, 0, 2 * L.bw, c.D)], 3.5), ch = bio ? [[0.2, 0.55], [0.4, 0.3], [0.6, 0.12]] : [[0.2, 0.25]], top = ch[ch.length - 1][0];
  return [...ch.map(([h, e], i) => ({ z0: i ? ch[i - 1][0] : 0, z1: h, add: offset(R, -e), raw: 1 })), { z0: top, z1: all, add: R, raw: 1 }, { z0: 0, z1: all, cut: [-L.bolt, L.bolt].map(t => circRing(t, c.zc, 1.2, 24)) }, { z0: 0, z1: L.face, cut: [circRing(0, c.zc, L.hole, 72)] }, { z0: L.face, z1: all, cut: [rectRing(-L.fl - 0.5, -1, 2 * L.fl + 1, c.D + 2)] }];
}
// 裝在側壁上的樣子（左半的方向），給 3D 預覽和測試用
function blockAt(m, skin) { const c = m.cas, L = LINKS[c.kind], { loc } = wallAt(c.link), st = stack(blockItems(c, !!(m.look && m.look.bio)), skin), n0 = -CS.wall - 0.05 - L.face - L.leg; return { ...st, tri: st.tri.map(q => q.map(([t, z, n]) => [...loc(t, n0 + n), z]).reverse()) }; }
// 列印：外側面貼平台，兩個並排，不用支撐
function blockPrint(ms) { const L = LINKS[ms[0].cas.kind]; return ms.flatMap((m, i) => stack(blockItems(m.cas, !!(m.look && m.look.bio))).tri.map(q => q.map(([t, z, n]) => [t + L.bw + i * (2 * L.bw + 6), z, n]))); }
const KASE = new WeakMap(), kaseOf = (m, p) => {
  if (KASE.has(m.cas)) return KASE.get(m.cas);
  const o = m.mate && m.mate.cas && m.mate.cas.O === m.cas.O && m.mate.cas.floor && m.cas.floor && Math.abs(m.mate.cas.floor.open - m.cas.floor.open) < 1e-6 && KASE.get(m.mate.cas);
  if (o) { const s = m.mate.cas; m.cas.screws = s.screws; m.cas.holesOut = s.holesOut; m.cas.open = s.open; m.cas.sideOpen = s.sideOpen; KASE.set(m.cas, o); return o; }
  const r = caseShape(m, p || plateShape(m, 14)); KASE.set(m.cas, r); return r;
};
// 接線對照：Pico 腳號、訊號、接口的腳
const LINKW = { m8: [['39', 'VSYS（供電）', '1 號腳'], ['38', 'GND', '3 號腳'], ['6', 'GP4（傳資料）', '4 號腳']] };
const linkText = c => !c || !c.link ? '' : '兩邊的插座都這樣接，腳號以插座上印的為準。連接線兩頭同號相接。';
const linkFace = ms => { const w = (m, i) => `${ms.length > 1 ? ['左半', '右半'][i] : ''}的 4 號腳${['朝上（靠定位板）', '朝左', '朝下（靠底面）', '朝右'][m.lw[0].rot]}`; return !ms.every(m => m.cas?.link && m.lw && m.lw.length) ? '' : '從鍵盤裡面看焊腳、定位板在上面的時候，' + ms.map(w).join('，') + '。'; };
// 底殼說明檔的內容：零件表與組裝順序
function caseNotes(ms, deg) {
  const cs = ms.map(m => m.cas), c = cs[0], k = c.ears.length, on = k && deg >= Math.max(...cs.map(minTilt)), leg = on ? cs.flatMap(q => legsOf(q, deg)) : [], L = Math.max(0, ...leg.map(q => q.bolt)), n = cs.reduce((s, q) => s + q.screws.length, 0), two = ms.length > 1, li = [], np = cs.reduce((s, q) => s + q.pads.length + q.flat.length, 0), L8 = LINKS[c.kind], wired = c.link && ms.every(m => m.lw && m.lw.length);
  li.push(`鎖底殼：M2 螺絲（圓頭或杯頭）長 ${c.bolt} mm ${n} 顆、M2 六角螺帽 ${n} 顆。`, `鎖 Pico：M2 圓頭螺絲長 6 mm ${4 * ms.length} 顆、M2 六角螺帽 ${4 * ms.length} 顆。2.54 mm 單排排針 ${ms.reduce((s, m) => s + new Set(m.joints.filter(j => j.mcu).map(j => Math.round(j.x * 10) + '_' + Math.round(j.y * 10))).size + (c.link ? LPIN.length : 0), 0)} 支。`);
  if (c.link) li.push(`M8 三孔母座（A 編碼、焊線式、板前鎖：螺帽在外面，法蘭 ${2 * L8.fl} mm、前端 ${2 * L8.shell} mm、總長 ${L8.long} mm）2 個。買到後先用卡尺量三個地方：螺紋外徑 10 mm 以內、法蘭加橡膠圈的厚度 3.5 到 4.5 mm、法蘭直徑 ${2 * L8.fl + 0.5} mm 以內。不符合就先不要印接口區塊。`, '連接線兩頭都要是 M8 三針公頭：買 2 個可以自己接線的公頭，配一條三芯線。市售的 M8 線多半一頭公一頭母，不能用。', `接口的三條線用 ${LINKD} mm 漆包線，焊杯最多只放得下 0.25 mm²（直徑 0.56 mm）。${wired ? `兩半合計約 ${Math.ceil(ms.flatMap(m => m.lw).reduce((s, w) => s + w.len + 20, 0) / 100) / 10} m。` : ''}`, `鎖接口區塊：M2 螺絲長 ${c.bolt} mm 4 顆、M2 六角螺帽 4 顆，和鎖底殼的同一種。`);
  if (k) li.push(`腳座：M3 熱熔銅螺母（外徑 4.2 到 4.6 mm、長 5 mm）${4 * ms.length} 顆、M3 杯頭螺絲長 10 mm ${4 * ms.length} 顆。`);
  if (on) li.push(`M6 調整腳（螺桿長 ${L} mm，底座能擺動的最好）：4 支。M6 六角螺帽：8 顆。`); li.push(`半球形橡膠墊（直徑 10 mm、高 3 到 4 mm）：${np} 顆。`);
  const st = ['主控先焊好排針，再用四顆 M2 × 6 mm 螺絲鎖在定位板背面，有零件的那一面朝前。做法在「3 走線與焊接」的焊接順序。']; if (c.link) st.push(`接口三條線最後焊。先把插座轉到正確的方向：${linkFace(ms) || '這個排列哪個方向都可以，三條線好接就好。'}${wired ? '走法照走線圖，長度照線表。' : '這個排列沒有畫出這三條線的走法，請自己拉，不要壓到焊點。'}` + LINKW[c.kind].map(([p, s, q]) => `Pico 第 ${p} 腳 ${s}${/\w$/.test(s) ? ' ' : ''}接 ${q}`).join('；') + '。' + linkText(c), '三條線焊好、用電表量過，才裝接口區塊：區塊從插座前面套上去，法蘭留在背面的槽裡，M10 螺帽從前面鎖。鎖的時候用扳手從槽的上下夾住法蘭的平邊，不要讓插座跟著轉，不然銅線會扭斷。');
  if (k) st.push('側壁外面有四個（兩半合計八個）大圓孔，用烙鐵頭把 M3 熱熔銅螺母慢慢壓進去，和牆面齊平。'); if (c.link) st.push('側壁內側、接口缺口的兩邊各有一個開口朝上的槽，各放進一顆 M2 螺帽。要先放，定位板裝上去以後就放不進去。');
  st.push('先把韌體燒好、線都量過，再裝定位板。定位板放進底殼，正面和底殼上緣齊平。' + (c.link ? '接口的三條銅線從側壁的缺口放下去，區塊留在外面。' : '')); if (c.link) st.push(`接口區塊貼住側壁，兩顆 M2 × ${c.bolt} mm 螺絲從外面鎖進剛才放的螺帽。`); st.push(`M2 螺絲從正面鎖下去，螺帽從底下放進六角槽，槽邊點一滴膠，螺帽就不會掉。全部先鎖一半，再輪流鎖緊。之後要拆，從正面轉開這 ${cs[0].screws.length} 顆螺絲${c.link ? '和接口區塊的 2 顆螺絲' : ''}，定位板連插座一起拿起來。`); st.push(`底下 ${cs[0].pads.length + cs[0].flat.length} 個圓形淺槽全部貼橡膠墊。不裝腳座時，鍵盤靠這些墊子平放。`);
  if (k) st.push(`要墊高才裝腳座：腳座底下一個圓點的裝後面，兩個圓點的裝前面。每個用兩顆 M3 螺絲從外面鎖在側壁上。`); if (on) st.push('M6 螺帽壓進腳座底下的六角槽。調整腳從下面鎖進去，上面再套一顆螺帽。調到想要的高度後，把上面那顆鎖緊。');
  const h = on ? cs.map((q, i) => `${two ? ['左半', '右半'][i] : ''}後腳 ${legsOf(q, deg)[0].p.toFixed(0)} mm、前腳 ${legsOf(q, deg)[1].p.toFixed(0)} mm`) : [];
  return `4. 底殼
   檔案：${two ? '底殼-左半.stl、底殼-右半.stl' : '底殼.stl'}${k ? '、腳座-左半.stl、腳座-右半.stl（每個檔案裡有兩個腳座）' : ''}${c.link ? '、接口區塊.stl（兩個，左右相同）' : ''}。已經擺好，平的那一面貼平台，不用支撐，列印設定和定位板相同。
   側壁孔頂的上緣是懸空搭橋，多在 13 mm 以內。切片軟體如果提示懸空，不要加支撐，橋接風扇開到最大。
   高 ${c.D.toFixed(1)} mm（不含腳），所有外殼都不超過 ${CS.high} mm。${c.link ? `接口區塊和外殼一樣高，底殼只包住銅線，插座露在外面，凸出約 ${Math.round(L8.long)} mm。` : ''}定位板四周留 ${CS.gap} mm 的縫。
   底面厚 ${c.th} mm，鏤空 ${Math.round(cs.reduce((s, q) => s + q.floor.open, 0) / cs.length * 100)}%。

   零件：
${li.map(t => '     ' + t).join('\n')}

   組裝順序：
${st.map((t, i) => `     ${i + 1}. ${t}`).join('\n')}
${on ? `
   墊高 ${deg}°：從殼底量到桌面，${[...new Set(h.map(t => t.replace(/^[左右]半/, '')))].length === 1 ? '兩半都是' + h[0].replace(/^[左右]半/, '') : h.join('；')}。調整腳的底座以 ${CS.foot} mm 高計算，高度可以無段微調。
   第一次用先從小角度開始，手腕覺得不舒服就調低。
` : ''}${two ? `   三條線插拔之前，先拔掉電腦的 USB。同時只插一邊的 USB。
` : ''}`;
}

// 底面。每種風格都固定鏤空 48%：先排大洞，支撐柱挑落在骨架上的位置，最後把所有的洞一起縮到剛好 48%
const FLOOR = { open: 0.48, rib: 4.5, rim: 3.5, min: 120, reach: 27 };
const HOLES = new Map();
function floorOf(m, all) {
  const c = m.cas, { W, H, O, link: K } = c, fl = c.flip, bio = !!(m.look && m.look.bio), X = P => fl ? flipX(P, W) : P.map(r => turn(r)), A = area2(turn(O)) / 2;
  const scr = all.filter(q => q.r).map(q => ({ q, x: fl ? W - q.x : q.x, y: q.y })), hard = [...scr.map(q => circRing(q.x, q.y, 5)), ...[...c.pads, ...c.flat].map(([x, y]) => circRing(x, y, CS.padR + 2.5)), ...c.ears.map(e => wallAt({ ...e.p, u: e.u, n: e.n }).box(-e.b - 6, e.b + 6, -1, 6)), ...(K ? [wallAt(K).box(-K.hw - 1, K.hw + 1, -1, K.near + 1), wallAt(K).box(-K.mid - 1, K.mid + 1, -1, K.deep)] : []), ...[-12.4, 5.5].map(x => X([picoBox(m, x, -26, x + 6.9, 26)])[0])]; // 最後兩塊是針腳的正下方：不開孔，手指才碰不到
  const open = P => areaOf(P) / A, clean = P => P.filter(r => area2(r) > 2 * FLOOR.min).map(r => tidy(r));
  // 支撐柱：離現有支點最遠的先補，優先挑整根都在骨架上的。幾乎整根懸在洞上的不用，印出來會站不住
  const C0 = all.filter(q => !q.r).map(q => { const r = X([q.ring ? turn(q.ring) : rr(q)])[0]; return { q, r, x: mean(r.map(p => p[0])), y: mean(r.map(p => p[1])), big: offset([turn(r)], 0.8) }; }), ks = [...m.keys, ...m.encs].map(k => [fl ? W - k.X : k.X, k.Y]), R = c.reach;
  const box = r => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < r.length; i++) { const x = r[i][0], y = r[i][1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; }, near = (a, L) => L.filter(([b]) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]).map(q => q[1]); for (const q of C0) { q.box = box(q.big[0]); q.a = areaOf(q.big); }
  const pick = holes => {
    const L = holes.map(r => [box(r), r]), every = C0.map(q => { const H = near(q.box, L); const bite = H.length ? areaOf(clip('and', q.big, H)) / q.a : 0; return { ...q, bite, span: bite >= 0.8 }; }), cand = every.filter(q => !q.span), keep = [...scr], got = [], dist = (x, y) => Math.min(...keep.map(k => Math.hypot(k.x - x, k.y - y)));
    for (const [x, y] of c.aid) { let b = null; for (const q of every) { if (got.includes(q)) continue; const d = Math.hypot(q.x - x, q.y - y), v = d + 10 * q.bite; if (d < 26 && dist(q.x, q.y) > 8 && (!b || v < b.v)) b = { v, q }; } if (b) { got.push(b.q); keep.push(b.q); } }
    for (const q of cand) q.d = dist(q.x, q.y); for (;;) { let best = null; const lone = ks.map(k => [k, dist(...k)]).filter(k => k[1] > R - 4); for (const q of cand) { if (got.includes(q)) continue; const d = q.d; if (d < 12) continue; const far = lone.reduce((m, [k, a]) => Math.max(m, a - Math.hypot(k[0] - q.x, k[1] - q.y)), 0), s = d * (1 - 0.45 * q.bite) + 2 * far * (1 - 0.3 * q.bite); if ((d >= R || far > 2) && (!best || s > best.s + 1e-6)) best = { s, q }; } if (!best) break; got.push(best.q); keep.push(best.q); for (const q of cand) q.d = Math.min(q.d, Math.hypot(q.x - best.q.x, q.y - best.q.y)); }
    const key = Math.max(...ks.map(k => dist(...k))); return { got, key, cost: got.reduce((p, q) => p + q.bite * 60, 0) + got.length * 12 + Math.max(0, key - R) * 12 };
  };
  // 洞避開支撐柱，缺口揉順
  const strap = (q, h) => { // 支撐柱的中心落在洞裡時，補一條橋接到最近的骨架。整根懸空的（span）讓橋橫跨整個洞，規則風格的橋只走直的或橫的
    const ray = u => { let far = 1e9; h.forEach((p, i) => { const e = h[(i + 1) % h.length], ex = e[0] - p[0], ey = e[1] - p[1], k = u[0] * ey - u[1] * ex; if (Math.abs(k) < 1e-9) return; const t = ((p[0] - q.x) * ey - (p[1] - q.y) * ex) / k, v = ((p[0] - q.x) * u[1] - (p[1] - q.y) * u[0]) / k; if (t > 0 && v >= 0 && v <= 1) far = Math.min(far, t); }); return far > 1e8 ? 0 : far; };
    let b = null; h.forEach((p, i) => { const e = h[(i + 1) % h.length], l = (e[0] - p[0]) ** 2 + (e[1] - p[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((q.x - p[0]) * (e[0] - p[0]) + (q.y - p[1]) * (e[1] - p[1])) / l)), x = p[0] + (e[0] - p[0]) * t, y = p[1] + (e[1] - p[1]) * t, d = Math.hypot(x - q.x, y - q.y); if (!b || d < b.d) b = { d, x, y }; });
    if (b.d < 2.5) return []; let u = [(b.x - q.x) / b.d, (b.y - q.y) / b.d], f = b.d, g = 0; if (q.span) { if (bio) g = ray([-u[0], -u[1]]); else { const [p, r] = [[1, 0], [0, 1]].map(v => ({ v, f: ray(v), g: ray([-v[0], -v[1]]) })), t = p.f + p.g < r.f + r.g + 0.1 ? p : r; u = t.v; f = t.f; g = t.g; } }
    const w = q.span ? 2.6 : 3.2, A = [q.x + u[0] * (f + 2), q.y + u[1] * (f + 2)], B = g ? [q.x - u[0] * (g + 2), q.y - u[1] * (g + 2)] : [q.x, q.y]; return [turn([[A[0] - u[1] * w, A[1] + u[0] * w], [B[0] - u[1] * w, B[1] + u[0] * w], [B[0] + u[1] * w, B[1] - u[0] * w], [A[0] + u[1] * w, A[1] - u[0] * w]])]; };
  const cutBy = b => {
    const bites = b.got.flatMap(q => [...offset([turn(q.r)], 1.8), ...b.holes.filter(h => inRing([q.x, q.y], h)).flatMap(h => strap(q, h))]), bBoxes = bites.map(r => [box(r), r]);
    return clean(b.holes.flatMap(r => { if (area2(r) <= 0) return [r]; const hit = near(box(r), bBoxes); if (!hit.length) return [r]; const tr = turn(r); if (!clip('and', [tr], hit).length) return [r]; const v = clip('not', [tr], hit); return bio ? v.filter(q => area2(q) > 100).flatMap(q => pebble(q)) : openP(v, 4, 0.03); }));
  };
  // 規則風格：直的骨架對齊按鍵的行縫，支撐柱就會剛好站在骨架上
  const lineX = []; for (const q of C0.filter(q => q.box[3] - q.box[1] > q.box[2] - q.box[0]).sort((a, b) => a.x - b.x)) { const l = lineX[lineX.length - 1]; if (l && q.x - l.x < 5) { l.x = (l.x * l.n + q.x) / (l.n + 1); l.n++; } else lineX.push({ x: q.x, n: 1 }); } const COL = lineX.length > 1 ? [0, 1].flatMap(p => [0, 1, -1].map(y => [p, y, 'c'])) : [];
  // 排洞的方式試幾種，挑支撐柱最少切到洞、又做得到 48% 的。以幾何特徵當快取鍵，左右兩半及多級補強可共用
  let best = null; const sig = [O.length, Math.round(A * 10), ...O.filter((_, i) => i % Math.max(1, (O.length / 8) | 0) === 0).map(p => Math.round(p[0] * 10) + '_' + Math.round(p[1] * 10)), hard.length, ...hard.map(r => box(r).map(v => Math.round(v * 10)).join('_')).sort()].join(',');
  let memo = HOLES.get(sig); if (!memo) { if (HOLES.size > 32) HOLES.delete(HOLES.keys().next().value); HOLES.set(sig, memo = new Map()); }
  const lxSig = bio ? '' : '|' + lineX.map(l => Math.round(l.x * 10)).join(',');
  const once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  for (const [rib, rim] of [[4.5, 3.5], [4.5, 2.5], [4.2, 2], [4, 1.5], [3.6, 1.5], [3.2, 1.5]]) {
    const all0 = [], rest = once('r' + rim, () => openP(clip('not', offset([turn(O)], -(CS.wall + rim)), hard.map(r => turn(r))), 3, 0.05).filter(r => Math.abs(area2(r)) > 80).map(r => thin(r, 0.03)));
    if (open(rest) < FLOOR.open) continue;
    for (const v of bio ? [...(rim < 3 ? [1700, 1600, 1500, 1400, 1300, 1200] : []), 1100, 950, 820, 720, 630] : [...COL, [0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const holes = once([bio ? 1 : 0, rib, rim, v, !bio && v.length > 2 ? lxSig : ''].join(), () => clean(bio ? cellsOf(rest, rib, v, true) : openP(clip('and', v.length > 2 ? colGrid(rest, rib, 33, lineX, v) : bigGrid(rest, rib, 33, v), rest), 4.5, 0.03))), raw = open(holes); if (raw < FLOOR.open + (bio ? -0.01 : 0.02)) continue;
      all0.push({ ...pick(holes), holes, raw, how: { rib, rim, v } });
    }
    for (const p of all0.sort((a, b) => a.cost - b.cost)) { if (bio) { p.holes = once(['fine', rib, rim, p.how.v].join(), () => clean(cellsOf(rest, rib, p.how.v))); p.raw = open(p.holes); if (p.raw < FLOOR.open + 0.01) continue; } p.done = cutBy(p); if (open(p.done) >= FLOOR.open) { best = p; break; } }
    if (best) break;
  }
  if (!best) { const holes = []; best = { ...pick(holes), holes, raw: 0, how: null }; }
  // 所有的洞一起往內縮，縮到剛好 48%。面積對縮的量幾乎是一條直線，用割線法幾次就到
  const at = d => clean(d > 0 ? offset(best.done || [], -d) : best.done || []), len = P => P.reduce((s, r) => s + r.reduce((q, p, i) => q + Math.hypot(p[0] - r[(i + 1) % r.length][0], p[1] - r[(i + 1) % r.length][1]), 0), 0); let hi = 0, holes = at(0); for (let i = 0; i < 6; i++) { const over = (open(holes) - FLOOR.open) * A; if (Math.abs(over) < 0.0002 * A || (over < 0 && !hi)) break; hi = Math.max(0, hi + over / len(holes)); holes = at(hi); } c.floor = { holes, how: { ...best.how, raw: best.raw }, shrink: hi, open: open(holes), key: best.key };
  return { posts: [...scr.map(q => q.q), ...best.got.map(q => q.q)] };
}
function colGrid(P, t, pitch, L, [ph, ay]) { const xs = P.flat().map(p => p[0]), ys = P.flat().map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), h = Math.max(...ys) - y0, ny = Math.max(1, Math.round((h + t) / pitch) + ay), b = (h + t) / ny, X = [x0 - t / 2], out = []; let last = -1e9; L.forEach((l, i) => { if (l.x - X[X.length - 1] < 14 || (i + ph) % 2 && l.x - last < 30 && i < L.length - 1) return; if (l.x < x1 - 12) { X.push(l.x); last = l.x; } }); X.push(x1 + t / 2);
  for (let i = X.length - 1; i > 0; i--) { const w = X[i] - X[i - 1], n = Math.round(w / 44); for (let k = 1; k < n; k++) X.splice(i, 0, X[i] - w / n * 1); } X.sort((a, b) => a - b); for (let i = 1; i < X.length; i++) if (X[i] - X[i - 1] > t + 4) for (let j = 0; j < ny; j++) out.push(turn(rectRing(X[i - 1] + t / 2, y0 + j * b, X[i] - X[i - 1] - t, b - t))); return out; }
// 規則風格的大方格：對齊外框，骨架直的橫的都通
function bigGrid(P, t, pitch, [ax, ay] = [0, 0]) { const xs = P.flat().map(p => p[0]), ys = P.flat().map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, nx = Math.max(1, Math.round((w + t) / pitch) + ax), ny = Math.max(1, Math.round((h + t) / pitch) + ay), a = (w + t) / nx, b = (h + t) / ny, out = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push(turn(rectRing(x0 + i * a, y0 + j * b, a - t, b - t))); return out; }
