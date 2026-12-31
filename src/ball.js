// ---- 軌跡球模塊 ----
// 和腳座一樣是另外印的零件，鎖在側壁的兩顆 M3 熱熔銅螺母上。分離式直接取代一個腳座，螺絲孔、M6 調整腳的位置都不變；一體式沒有腳座，另外找一段直的側壁。
// 感測器：PMW3360 模塊板 28 × 21 mm，兩個固定孔相距 24 mm，含鏡頭厚 9.25 mm，平放在球的正下方，板子的長邊和牆垂直。
// 尺寸出自 PMW3360 資料表：鏡頭凸緣離球 2.4 mm，板子朝球的那一面離球 5.8 mm。
// 球靠三顆 3 mm 陶瓷珠撐住，接觸點離正下方 60°。gap：球和杯子的間隙，deep：板子朝球那一面以下要留的深度，up：再往上縮多少才不會碰到桌面，eye：鏡頭看球的開口半徑
const TB = { gap: 0.6, pcb: [28.6, 21.6], hole: 12, face: 5.8, deep: 5.85, up: 0.8, lens: [21.8, 19.5], flange: 3.5, eye: 9, bead: 1.5, tilt: 60, shell: 4.4, base: 22.4, pad: 16.4, out: [33, 23.6], dip: 9 }, BALLS = [34, 25];
// 所有鎖在側壁上的東西：腳座，加上一體式的軌跡球模塊
const mounts = c => c.tb && c.tb.i < 0 ? [...c.ears, c.tb.e] : c.ears;
const ballZ = (c, R) => c.D - TB.up - TB.deep - TB.face - R;
// 模塊的外形：腳座的曲線加上球杯的圓底座，接縫磨順
function podOf(q, O, T, i) {
  const far = TB.out[i < 0 ? 1 : 0], cx = q.p.x + q.n[0] * far, cy = q.p.y + q.n[1] * far, e = lugOf(q, O, T, [circRing(cx, cy, TB.base, 96), wallAt({ ...q.p, u: q.u, n: q.n }).box(-13, 13, -CS.wall - far, -CS.wall)]); return { ...e, cx, cy, far };
}
// 放不放得下：不能碰到自己的外殼、USB 插頭、左右互連的插頭、另一個腳座
function podFits(c, e, others) {
  const disc = r => [turn(circRing(e.cx, e.cy, r, 48))], hit = (r, P) => areaOf(clip('and', disc(r), P.map(p => turn(p)))) > 1, K = c.link;
  return e.bolts.length === 2 && !hit(TB.base + 0.6, [c.O]) && !hit(TB.base + 1, [c.way]) && !(K && hit(TB.base + 1, [wallAt(K).box(-9, 9, -CS.wall - 45, -CS.wall)])) && !others.some(o => hit(TB.base + 1, [o.ring]));
}
// 可以裝的位置。分離式是目前的兩個腳座；沒有腳座時，在右側、前側、左側各找一段直的側壁
function podSpots(c, T, two, keep, offUsb) {
  if (c.ears.length) return [1, 0].map(i => ({ i, e: podOf(c.ears[i], c.O, T, i) })).filter(q => podFits(c, q.e, c.ears.filter((_, k) => k !== q.i))).map(q => ({ ...q, t: q.i ? '前面那個腳座' : '後面那個腳座' }));
  const y = c.O.map(p => p[1]), x = c.O.map(p => p[0]), y0 = Math.min(...y), y1 = Math.max(...y), mid = (Math.min(...x) + Math.max(...x)) / 2, out = [];
  for (const [t, dir, want] of [['右側', [1, 0], p => Math.abs(p.y - y0 - (y1 - y0) * 0.6)], ['前側', [0, 1], p => Math.abs(p.x - mid)], ...(two ? [] : [['左側', [-1, 0], p => Math.abs(p.y - y0 - (y1 - y0) * 0.6)]])]) {
    let best = null; for (let s = 0; s < T.L; s += 2) { const p = T.pt(s); for (const b of LUG.bolt) { const f = T.flat(s, b + 2); if (f.n[0] * dir[0] + f.n[1] * dir[1] < 0.94 || f.e > 1.5 || !offUsb(s, LUG.span[2] + 1) || (c.link && wrap(s - c.link.s, T.L) < c.link.w + LUG.span[2] + 2)) continue;
      if ([-b, b].some(k => { const n = T.flat(s + k, 2.6).n; return n[0] * f.n[0] + n[1] * f.n[1] < 0.93 || T.flat(s + k, 5).e > 1.2; }) || keep.some(k => { const [a, n] = atL({ ...p, u: f.u, n: f.n }, ...k); return n < LUG.boss + 2.9 && Math.abs(Math.abs(a) - b) < 6.1; })) continue;
      const v = want(p) + f.e * 5; if (!best || v < best.v) best = { v, q: { s, B: LUG.span[2], b, p, u: f.u, n: f.n, x: p.x + f.n[0] * CS.earO, y: p.y + f.n[1] * CS.earO } }; break; } }
    if (best) { const e = podOf(best.q, c.O, T, -1); if (podFits(c, e, [])) out.push({ i: -1, e, t }); }
  } return out;
}
// 模塊自己的座標：t 沿著牆，n 從牆的外側面往外，換成板子的座標
const podAt = e => { const G = (t, n) => [e.p.x + e.u[0] * t + e.n[0] * n, e.p.y + e.u[1] * t + e.n[1] * n]; return { G, box: (a, b, n0, n1) => turn([G(a, n0), G(b, n0), G(b, n1), G(a, n1)]) }; };
// 杯緣的高度：三顆珠子的地方最高，中間往下凹，看得到球。a 是從球心看出去的方向，朝牆是 0，那裡是凹的，M6 螺桿從旁邊往上穿過
const cupTop = (zc, a) => zc + 1 + TB.dip * (1 + Math.cos(3 * a)) / 2;
// 杯子的外側和內側半徑。外側是球面，太斜的地方改成 45°，不用支撐也印得起來
const cupOut = (R, h) => { const r = R + TB.shell; return h < r * Math.SQRT1_2 ? Math.sqrt(r * r - Math.max(0, h) ** 2) : r * Math.SQRT2 - h; }, cupIn = (R, h) => { const r = R + TB.gap; return Math.max(TB.eye, Math.sqrt(Math.max(0, r * r - h * h))); };
// 杯子外側讓開 M6 的螺帽和螺桿
const cupKeep = (c, r, z, a) => { if (c.tb.i < 0) return r; const d = c.tb.e.far - CS.earO, w = z > c.D - CS.ear - 5.8 ? 6.4 : 3.6, y = Math.abs(d * Math.sin(a)); return Math.cos(a) > 0 && y < w ? Math.min(r, d * Math.cos(a) - Math.sqrt(w * w - y * y)) : r; };
const cupEdge = h => h >= 1.4 ? 0 : 1.4 - Math.sqrt(Math.max(0, 1.4 ** 2 - (1.4 - h) ** 2)); // 杯緣外側磨圓
const beadsOf = tb => { const { e, R, zc } = tb, a = TB.tilt * Math.PI / 180, r = R + TB.bead; return [0, 1, 2].map(k => { const w = (k * 2 + 1) * Math.PI / 3, t = Math.sin(w), n = -Math.cos(w), d = [e.u[0] * t + e.n[0] * n, e.u[1] * t + e.n[1] * n]; return { d: [d[0] * Math.sin(a), d[1] * Math.sin(a), Math.cos(a)], p: [e.cx + d[0] * r * Math.sin(a), e.cy + d[1] * r * Math.sin(a), zc + r * Math.cos(a)] }; }); };
// 實體。skin：只留看得到的面，杯子改用平滑的曲面，給 3D 預覽用
function podSolid(c, skin) {
  const { e, R, zc, i } = c.tb, D = c.D, a = D - CS.ear, { box } = podAt(e), n0 = e.far, items = [], face = D - TB.up - TB.deep, [L, W] = TB.pcb, lens = face - TB.flange, round = (w, h, r) => { const o = openP([box(-w / 2, w / 2, n0 - h / 2, n0 + h / 2)], r, 0.02); return o; };
  // 底座：和腳座同高，上下緣磨圓
  const base = [turn(e.ring)], ch = [[0.6, 0.12], [0.4, 0.3], [0.2, 0.55]]; items.push({ z0: a + 0.6, z1: D - 0.6, add: base, raw: 1 }); ch.forEach(([h, d], k) => { const h1 = ch[k + 1] ? ch[k + 1][0] : 0, P = offset(base, -d); items.push({ z0: D - h, z1: D - h1, add: P, raw: 1 }, { z0: a + h1, z1: a + h, add: P, raw: 1 }); });
  // 兩顆 M3：螺絲頭從外面穿過底座鎖進側壁
  for (const b of e.bolts) { const q = wallAt(b), w = CS.wall; for (let k = -16; k < 16; k++) { const y = (k + 0.5) * 0.2, f = r => Math.sqrt(Math.max(0, r * r - y * y)), s = f(LUG.head), t = f(1.7), Z = { z0: c.zs + k * 0.2, z1: c.zs + (k + 1) * 0.2 }; items.push({ ...Z, cut: [q.box(-s, s, -w - 70, -w - LUG.gap - LUG.grip), ...(t ? [q.box(-t, t, -w - 70, 0)] : [])] }); } }
  // 感測器板從底下放進去，兩顆 M2 自攻鎖住；鏡頭的凹槽、鏡頭看球的開口
  items.push({ z0: face, z1: D, cut: [box(-W / 2, W / 2, n0 - L / 2, n0 + L / 2)] }, { z0: lens, z1: face, cut: round(TB.lens[1], TB.lens[0], 6) }, { z0: a - 9, z1: lens, cut: [circRing(e.cx, e.cy, TB.eye, 72)] }, { z0: face - 4.8, z1: face, cut: [-1, 1].map(k => circRing(e.cx + e.n[0] * TB.hole * k, e.cy + e.n[1] * TB.hole * k, 0.85, 20)) });
  // 橡膠墊的淺槽
  items.push({ z0: D - CS.padD, z1: D, cut: podPads(c.tb).map(([x, y]) => circRing(x, y, CS.padR)) });
  // 六條線的溝：從板子旁邊繞過 M6，到側壁正中間的穿線孔
  const zw = wireZ(c); items.push({ z0: D - 5.4, z1: D, cut: [i < 0 ? box(-1.8, 1.8, 0, n0 - L / 2 + 1) : box(5.95, 8.3, 0.6, n0 - L / 2 + 1), box(-2.2, i < 0 ? 2.2 : 8.3, 0, 4)] }, { z0: zw - 2.2, z1: D - 5.4, cut: [box(-2.2, 2.2, 0, 4)] });
  if (i >= 0) { const s = Math.atan2(e.u[1], e.u[0]), C = Math.cos(s), S = Math.sin(s), spin = r => r.map(([x, y]) => [e.x + (x - e.x) * C - (y - e.y) * S, e.y + (x - e.x) * S + (y - e.y) * C]); items.push({ z0: a, z1: D - CS.nut - 0.4, cut: [circRing(e.x, e.y, 3.25)] }, ...nutTrap(e.x, e.y, 3.25, 10.3, D - CS.nut, D).map(q => ({ ...q, cut: q.cut.map(spin) }))); }
  if (skin) { const st = stack(items, skin); return { tri: [...st.tri, ...cupSkin(c, a)], vol: st.vol }; }
  // 杯子：每層 0.2 mm
  const N = 120, w0 = Math.atan2(-e.n[1], -e.n[0]), beads = beadsOf(c.tb), top = zc + 1, n = Math.ceil((a + 0.8 - top) / 0.2), at = (r, k) => { const t = w0 + 2 * Math.PI * k / N; return [e.cx + r * Math.cos(t), e.cy + r * Math.sin(t)]; };
  for (let k = 0; k < n; k++) {
    const z0 = a + 0.8 - (k + 1) * 0.2, z1 = z0 + 0.2, z = z0 + 0.1, h = z - zc, ri = cupIn(R, h), ro = cupOut(R, h), out = (v, j) => cupKeep(c, ro - cupEdge(v), z, 2 * Math.PI * j / N), on = [], cut = [circRing(e.cx, e.cy, ri, N, w0)]; for (let j = 0; j < N; j++) on.push(z - cupTop(zc, 2 * Math.PI * j / N));
    for (const b of beads) for (let q = 0; q < 6; q++) { const m = 1.55, x = b.p[0] - b.d[0] * q * 0.4, y = b.p[1] - b.d[1] * q * 0.4, dz = z - (b.p[2] - b.d[2] * q * 0.4), r = m * m - dz * dz; if (r > 0.02) cut.push(circRing(x, y, Math.sqrt(r), 20)); }
    const add = []; if (on.every(v => v > 0)) add.push(on.map((v, j) => at(out(v, j), j))); else for (let j = 0; j < N; j++) if (on[j] > 0 && !(on[(j + N - 1) % N] > 0)) { const o = [], p = []; let m = j; for (; on[m % N] > 0; m++) { o.push(at(out(on[m % N], m), m)); p.push(at(ri - 0.6, m)); } if (o.length > 2) add.push([...o, ...p.reverse()]); }
    if (add.length) items.push({ z0, z1, add }, { z0, z1, cut });
  }
  return stack(items);
}
// 杯子的平滑曲面：外側、杯緣、內側
function cupSkin(c, a) {
  const { e, R, zc } = c.tb, N = 96, w0 = Math.atan2(-e.n[1], -e.n[0]), end = Math.sqrt((R + TB.gap) ** 2 - TB.eye ** 2), rows = [], col = k => { const t = 2 * Math.PI * k / N, top = cupTop(zc, t), h0 = top - zc, C = Math.cos(w0 + t), S = Math.sin(w0 + t), P = (r, z) => [e.cx + r * C, e.cy + r * S, z], p = []; for (let i = 0; i <= 24; i++) { const z = a + 0.5 + (top + 1.4 - a - 0.5) * i / 24; p.push(P(cupKeep(c, cupOut(R, z - zc), z, t), z)); } for (const h of [1, 0.6, 0.3, 0.1, 0]) p.push(P(cupKeep(c, cupOut(R, h0 + h) - cupEdge(h), top + h, t), top + h)); for (let i = 0; i <= 16; i++) { const h = h0 + (end - h0) * i / 16; p.push(P(cupIn(R, h), zc + h)); } p.push(P(TB.eye, a + 3)); return p; }, G = Array.from({ length: N }, (_, k) => col(k)), tri = [];
  for (let k = 0; k < N; k++) { const A = G[k], B = G[(k + 1) % N]; for (let i = 1; i < A.length; i++) tri.push([A[i - 1], B[i - 1], B[i]], [A[i - 1], B[i], A[i]]); } return tri;
}
const podPads = ({ e }) => [-1, 1].map(k => podAt(e).G(k * TB.pad, e.far)), wireZ = c => c.F - 2.4;
// 突出多少：離外殼的側壁，和高過鍵帽多少（鍵帽頂面在定位板上方 8.6 mm）
const podSize = c => ({ out: c.tb.e.far + TB.base, top: c.tb.R - c.tb.zc, over: c.tb.R - c.tb.zc - 8.6 });
// 感測器板的六條線：[板上印的字, 訊號, Pico 腳號]。GND 選離 SPI 那幾支最近的
const ballWires = m => { const B = BOARDS.pico, q = m.ball, at = g => B.left.includes(g) ? B.left.indexOf(g) + 1 : 40 - B.right.indexOf(g), c = at(q.CS); return [['VI', '3V3（供電）', 36], ['GD', 'GND', B.gnd.reduce((a, b) => Math.abs(b - c) < Math.abs(a - c) ? b : a)], ['SC', 'SCK', at(q.SCK)], ['MO', 'MOSI', at(q.MOSI)], ['MI', 'MISO', at(q.MISO)], ['SS', 'CS', at(q.CS)]]; };
const ballWireText = m => ballWires(m).map(([a, b, p]) => `${a} 接第 ${p} 腳 ${b}`).join('、') + '。MT 和 RS 不接。';
// 線要多長：從感測器板到主控，加 5 cm 餘裕，定位板才拿得起來
const ballWireLen = m => { const c = m.cas, x = c.flip ? c.W - c.tb.e.cx : c.tb.e.cx, u = m.mcu; return Math.ceil((Math.hypot(u.x + u.w / 2 - x, u.y + u.h / 2 - c.tb.e.cy) + 75) / 10); };
// 零件和組裝順序，寫進列印說明
function podNotes(ms) {
  const i = ms.findIndex(m => m.cas && m.cas.tb); if (i < 0) return null; const m = ms[i], c = m.cas, t = c.tb, half = ms.length > 1 ? ['左半', '右半'][i] : '', z = podSize(c), d = t.R * 2;
  return { half, i, part: [`軌跡球模塊：直徑 ${d} mm 的軌跡球 1 顆、直徑 3 mm 的氧化鋯陶瓷珠 3 顆、PMW3360 感測器板 1 片（28 × 21 mm、兩孔相距 24 mm、附鏡頭）、M2 × 6 mm 自攻螺絲 2 顆、30 AWG 矽膠軟線 6 條各 ${ballWireLen(m)} cm。${t.i < 0 ? 'M3 熱熔銅螺母（外徑 4.2 到 4.6 mm、長 5 mm）2 顆、M3 杯頭螺絲長 10 mm 2 顆。' : 'M3 螺絲和銅螺母已算在腳座裡。'}`],
    step: [`軌跡球模塊：三顆陶瓷珠壓進杯子內側的三個小孔，外面露出約 0.6 mm，孔裡先點一滴膠。`, `模塊先用兩顆 M3 螺絲鎖在${half}側壁上，再裝感測器板。順序不能反，板子裝上去就擋住螺絲了。`, `六條軟線焊在感測器板沒有鏡頭的那一面，板子從模塊底下放進去，鏡頭朝球，兩顆 M2 自攻螺絲鎖住。線順著底下的溝，穿過側壁的圓孔進到殼裡。`, `軟線直接焊在 Pico 背面的焊盤上，這六支腳不用排針。${ballWireText(m)}`, `把球放上去。游標方向不對時，改韌體 config.h 裡「軌跡球方向」那幾行，再編譯一次。球沒有卡住，鍵盤翻過來會掉。`],
    size: `軌跡球模塊往外凸出 ${z.out.toFixed(0)} mm，球頂比鍵帽高 ${z.over.toFixed(0)} mm。` };
}
// 印的時候底面朝下
function podPrint(m) { const c = m.cas, f = c.flip, t = podSolid(c).tri.map(q => q.map(([x, y, z]) => [f ? x : -x, y, c.D - z])); if (f) t.forEach(q => q.reverse()); let a = 1e9, b = 1e9; for (const q of t) for (const p of q) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); } return t.map(q => q.map(p => [p[0] - a, p[1] - b, p[2]])); }
