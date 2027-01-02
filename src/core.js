// 純計算：排列 -> 矩陣 -> 定位板 -> 走線。座標一律為「正面俯視」，單位 mm，y 向下。
const U = 19.05;
// 凱華 Choc V2（原廠圖 CPG135301D02）。本體嵌進板面下 2.2 mm，軸腳到板面下 5.2 mm，中央柱直徑 4.8
// 兩支銅腳在同一個角落：左半（和一體式）朝左上角裝，右半朝右上角裝，也就是轉 90°，兩半的走線才會左右對稱。以下都是左上角的座標
const SW = { hole: 14, post: 2.4, depth: 2.2, tip: 5.2, A: [-5.9, 0], B: [-3.8, -5], A2: [-5, -3.8], B2: [0, -5.9], leg: [5.15, 5], leg2: [5, 5.15] }; // A2、B2、leg2：右半翻面後的位置。leg 是第三支腳，沒有接點
const LINE = -5.45, ROW = -5.6;   // 直線貼著 A 腳走；橫線貼著 B 腳走。兩半都離各自的腳 0.6 mm 以內
const SPAN = 10;                   // 集中排列的二極體，兩個焊點的距離。本體兩側各留 1.3 mm 給夾座的梳齒
const DX = -3.6, DK = -3.3;       // 單鍵線往下走的 x；每鍵旁二極體的 x
const TOP = -7.3;               // 欄線在鍵上方的轉折點
const INSET = 7;                // 板邊保留帶
// 下緣：最下面那顆鍵帽到外殼最外側固定 EDGE mm。CAPH：鍵帽寬的一半；SHELL：外殼比定位板大出來的寬度；LOWW：銅線中心離定位板下緣至少多遠
const EDGE = 10, CAPH = 9.02, SHELL = 3.3, LOWW = 5.5;
// 從鍵的中心到定位板下緣的距離。轉過的鍵用轉過以後最低的角
const lowOf = k => { const t = (k.a || 0) * Math.PI / 180, h = ((k.w0 || k.w) - 1) * U / 2 + CAPH; return Math.abs(Math.sin(t)) * h + Math.abs(Math.cos(t)) * CAPH + EDGE - SHELL; };
// 二極體和主控都不能放在按鍵下方，舊檔裡放在下方的一律改到上方
const lifted = o => o.side === 'bottom' || o.bs === 'bottom' ? { ...o, side: o.side === 'bottom' ? 'top' : o.side, ...(o.bs === 'bottom' ? { bs: 'top' } : {}) } : o;
// 兩種 RP2040 板。left / right 是元件面朝自己、USB 朝上時，由上到下的 GPIO；null 是電源、接地等
const BOARDS = {
  promicro: { name: 'RP2040 Pro Micro 尺寸', w: 17.78, h: 33.02, span: 15.24, pad0: 3.81, holes: [],
    left: [0, 1, null, null, 2, 3, 4, 5, 6, 7, 8, 9], right: [null, null, null, null, 29, 28, 27, 26, 22, 20, 23, 21],
    serial: 0, gnd: [3, 4, 23], ball: { MISO: 20, CS: 21, SCK: 22, MOSI: 23 } },
  pico: { name: 'Raspberry Pi Pico', w: 21, h: 51, span: 17.78, pad0: 1.37, holes: [[4.8, 2], [16.2, 2], [4.8, 49], [16.2, 49]],
    left: [0, 1, null, 2, 3, 4, 5, null, 6, 7, 8, 9, null, 10, 11, 12, 13, null, 14, 15],
    right: [null, null, null, null, null, null, 28, null, 27, 26, null, 22, null, 21, 20, 19, 18, null, 17, 16],
    serial: 4, gnd: [3, 8, 13, 18, 23, 28, 38], link: { 38: 'GND', 39: 'VSYS' }, pass: [3, 4, 5], ball: { MISO: 16, CS: 17, SCK: 18, MOSI: 19 },
    ball2: { MISO: 0, CS: 1, SCK: 2, MOSI: 3 } } // pass：接口的銅線要從這幾支腳的上方跨過去，不接別的線。 左右對稱時改用這組（也是 SPI0）：讓出另一排，兩半的主控才能接在同一高度的焊盤
};

const stabOf = () => 0; // Choc V2 沒有適合手工定位板的衛星軸，寬鍵只用一顆軸
const r3 = v => Math.round(v * 1000) / 1000;

// EC11 旋鈕（帶按壓、M7 螺牙軸套），鎖在板上，接腳朝板子上緣。座標相對於旋鈕中心
const ENC = { SW: [-2.5, 7], B: [-2.5, -7.5], G: [0, -7.5], G2: [2.5, 7], A: [2.5, -7.5], swx: -7.2, hole: 3.6 };
const isEnc = k => k.t === 'enc', knobR = k => (k.dia || 15) / 2;
function knobHit(e, b) { // 旋鈕帽與鍵帽（1u 帽約 18.1 mm）或另一顆旋鈕是否相碰
  let ex = (e.x + 0.5) * U, ey = (e.y + 0.5) * U; const r = knobR(e);
  if (isEnc(b)) return Math.hypot(ex - (b.x + 0.5) * U, ey - (b.y + 0.5) * U) < r + knobR(b);
  if (b.a) { const x = (b.x + b.w / 2) * U, y = (b.y + 0.5) * U, q = turnV(ex - x, ey - y, -b.a); ex = x + q[0]; ey = y + q[1]; } // 換到鍵帽自己的方向來比
  const c = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), dx = ex - c(ex, b.x * U + 0.5, (b.x + b.w) * U - 0.5), dy = ey - c(ey, b.y * U + 0.5, (b.y + 1) * U - 0.5);
  return Math.hypot(dx, dy) < r;
}
function overlaps(keys) {
  const out = [];
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = keys[i], b = keys[j];
    if (a.a || b.a ? !isEnc(a) && !isEnc(b) && capHit(a, b) : a.x + a.w - b.x > 0.001 && b.x + b.w - a.x > 0.001 && Math.abs(a.y - b.y) < 0.999) out.push([a, b]);
    else if ((isEnc(a) && knobHit(a, b)) || (isEnc(b) && knobHit(b, a))) out.push([a, b]);
  }
  return out;
}
// 左右兩半各有自己的板子，存的 X 可以重疊。要把兩半畫在同一張圖上時（韌體的鍵位圖、切回一體式），右半要往右移多少：沒有碰到就不動
const apart = (L, R) => L.length && R.length && overlaps([...L, ...R]).length > overlaps(L).length + overlaps(R).length ? Math.max(...L.map(k => spanOf(k)[2])) + 1 - Math.min(...R.map(k => spanOf(k)[0])) : 0;

// 由左往右把鍵串成列；每列再用動態規劃對到欄，欄序保持單調，所以欄線彼此不交叉
function matrix(keys) {
  const ks = keys.map(k => ({ ...k, cx: k.x + k.w / 2 })).sort((a, b) => a.cx - b.cx || a.y - b.y);
  const rows = [];
  for (const k of ks) {
    let best = null, bd = 0.6;
    for (const r of rows) {
      const l = r[r.length - 1], d = Math.abs(l.y - k.y);
      if (d < bd && k.x >= l.x + l.w - 0.001) { bd = d; best = r; }
    }
    if (best) best.push(k); else rows.push([k]);
  }
  const avg = r => r.reduce((s, k) => s + k.y, 0) / r.length;
  rows.sort((a, b) => avg(a) - avg(b));
  const C = Math.max(0, ...rows.map(r => r.length));
  let X = (rows.find(r => r.length === C) || []).map(k => k.cx);
  for (let it = 0; it < 4; it++) {
    for (const r of rows) {
      const n = r.length, D = Array.from({ length: n + 1 }, () => Array(C + 1).fill(Infinity));
      D[0].fill(0);
      for (let i = 1; i <= n; i++) for (let c = i; c <= C; c++)
        D[i][c] = Math.min(D[i][c - 1], D[i - 1][c - 1] + Math.abs(r[i - 1].cx - X[c - 1]));
      for (let i = n, c = C; i > 0; c--) if (D[i][c] < D[i][c - 1]) { r[i - 1].col = c - 1; i--; }
    }
    X = X.map((_, c) => { const v = rows.flat().filter(k => k.col === c).map(k => k.cx); return v.reduce((a, b) => a + b, 0) / v.length; });
  }
  rows.forEach((r, i) => r.forEach(k => k.row = i));
  return { rows, C, R: rows.length };
}

function round(pts, r) {
  const p = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.01);
  if (!r) return p;
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const t = Math.min(b[2] ?? r, la / 2, lc / 2);
    const s = [b[0] + (a[0] - b[0]) * t / la, b[1] + (a[1] - b[1]) * t / la];
    const e = [b[0] + (c[0] - b[0]) * t / lc, b[1] + (c[1] - b[1]) * t / lc];
    const st = t > 4 ? 14 : 6; for (let k = 0; k <= st; k++) { const u = k / st, v = 1 - u; out.push([v * v * s[0] + 2 * u * v * b[0] + u * u * e[0], v * v * s[1] + 2 * u * v * b[1] + u * u * e[1]]); }
  }
  out.push(p[p.length - 1]);
  return out;
}
const len = p => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0);

// 一組平行線由 src 轉到 tgt（兩者都遞增）時，各線該在第幾層轉彎才不會互相交叉
function levels(src, tgt, P) {
  const n = src.length, lv = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) if (tgt[i] > src[i] + 0.01) { lv[i] = 1; for (let j = i + 1; j < n; j++) if (tgt[j] > src[j] + 0.01 && src[j] < tgt[i] + P) lv[i] = Math.max(lv[i], lv[j] + 1); }
  for (let i = 0; i < n; i++) if (tgt[i] < src[i] - 0.01) { lv[i] = 1; for (let j = 0; j < i; j++) if (tgt[j] < src[j] - 0.01 && src[j] > tgt[i] - P) lv[i] = Math.max(lv[i], lv[j] + 1); }
  return lv;
}

const UPRIGHT = 6, cutOf = n => Math.ceil((n.len + 20 + (n.pin && n.kind !== 'link' ? UPRIGHT : 0)) / 10) * 10; // 接主控的那一端往上折，貼著排針多用 6 mm
const total = m => m.nets.reduce((s, n) => s + n.len, 0), score = ms => ms.reduce((s, m) => s + total(m) + 200 * m.push + 300 * sagOf(m).length, 0); // push：放不下而被推離指定位置的距離（mm），先求停在指定位置，再求線短
// 哪些鍵的正下方因為有銅線經過，下緣會超過 EDGE。每顆鍵看三個位置，底下還有別的鍵，或夾在下面一列的兩顆鍵之間，就不算
function sagOf(m) {
  const ks = [...m.keys, ...m.encs].map(k => ({ k, y: k.Y + lowOf(k), h: (k.w - 1) * U / 2 + CAPH })), span = m.rows.filter(r => r.length > 1).map(r => ({ y: Math.min(...r.map(k => k.Y)), a: Math.min(...r.map(k => k.X)), b: Math.max(...r.map(k => k.X)) })), out = [];
  for (const q of ks) for (const dx of [-6, 0, 6]) { const x = q.k.X + dx; if (ks.some(t => t !== q && t.k.Y > q.k.Y + 5 && Math.abs(t.k.X - x) < t.h + 1) || span.some(t => t.y > q.k.Y + 5 && x > t.a && x < t.b)) continue; let e = 0; for (const n of m.nets) for (let i = 1; i < n.pts.length; i++) { const [a, b] = [n.pts[i - 1], n.pts[i]]; if (Math.min(a[0], b[0]) > x || Math.max(a[0], b[0]) < x) continue; const t = Math.abs(b[0] - a[0]) < 1e-9 ? 1 : (x - a[0]) / (b[0] - a[0]), y = Math.abs(b[0] - a[0]) < 1e-9 ? Math.max(a[1], b[1]) : a[1] + (b[1] - a[1]) * t; e = Math.max(e, y + LOWW - q.y); } if (e > 0.3) out.push([q.k, e]); }
  return out;
}
// 同一種擺法的不同走線方式：列線往哪一側出去（re）、單鍵線走在鍵的左邊或右邊（ln）
function plans(keys, o) {
  const lr = o.side === 'left' || o.side === 'right', bank = o.dio === 'bank', bs = bank && ['left', 'right', 'top', 'bottom'].includes(o.bs) ? o.bs : '', vert = bs === 'top' || bs === 'bottom', out = [];
  const re = lr ? ['near'] : bs && !vert ? ['near'] : ['lo', 'hi']; // 欄線一律從上緣出去，要繞過按鍵也走上面，下緣不走線
  for (const ln of vert ? ['l', 'r'] : ['l']) for (const r of re) out.push({ ex: 't', re: r, via: 'lo', ln });
  return out;
}
// 每種走法都算，由短到長檢查，第一個合格的就用
function shortest(list, run, fine) {
  const c = list.map(v => run(v)), good = c.filter(ms => ms.every(m => !m.errors.length)).map(ms => [score(ms), ms]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
  const pick = good.find(fine) || null; if (!pick && !list[0].flat && c.some(ms => ms.some(m => m.rose))) { const q = shortest(list.map(v => ({ ...v, flat: 1 })), run, fine); if (q.pick) return q; } // 抬高列線以後不合格，就改回直直走
  return { pick, good, any: good[0] || c[0] };
}
function tune(keys, opt) { // 有旋鈕時，預設走法不合格就換幾種穿線位置與斜走方式再試
  const first = route(keys, opt); if (!keys.some(isEnc) || !first.nets || first.vert || check(toPins(first)).ok) return first;
  for (const jog of [0, 1, 2, 3]) for (const shift of [0, 1, -1]) for (const sp of [0, 0.4]) if (jog || shift || sp) { const m = route(keys, { ...opt, jog, shift, sp }); if (m.nets && check(toPins(m)).ok) return m; }
  return first;
}
function build(keys, opt = {}, quick) {
  opt = lifted(opt);
  const ps = plans(keys, opt), r = shortest(quick === 1 ? ps.slice(0, 1) : ps, v => [route(keys, { ...opt, v })], ms => quick || check(toPins(ms[0])).ok);
  if (r.pick) return r.pick[0];
  if (keys.some(isEnc)) for (const [m] of r.good) { const t = tune(keys, { ...opt, v: m.v }); if (t.nets && check(t).ok) return t; }
  return quick ? r.any[0] : toPins(r.any[0]);
}
// 把一排依序排列的線放到最接近想要的位置：順序不變、間隔至少 gap、避開 block。fix 的不能動。放不下回傳 null
function spread(it, gap, block) {
  const E = 1e-6, next = x => { for (let g = 1; g;) { g = 0; for (const [a, b] of block) if (x > a + E && x < b - E) { x = b; g = 1; } } return x; }, prev = x => { for (let g = 1; g;) { g = 0; for (const [a, b] of block) if (x > a + E && x < b - E) { x = a; g = 1; } } return x; };
  const n = it.length, lo = Array(n), hi = Array(n), out = [];
  for (let i = 0; i < n; i++) { const m = i ? lo[i - 1] + gap : -1e6; if (it[i].fix) { if (it[i].want < m - E) return null; lo[i] = it[i].want; } else lo[i] = next(m); }
  for (let i = n - 1; i >= 0; i--) { const m = i < n - 1 ? hi[i + 1] - gap : 1e6; if (it[i].fix) { if (it[i].want > m + E) return null; hi[i] = it[i].want; } else hi[i] = prev(m); if (hi[i] < lo[i] - E) return null; }
  for (let i = 0; i < n; i++) {
    if (it[i].fix) { out.push(it[i].want); continue; }
    const L = Math.max(lo[i], next(i ? out[i - 1] + gap : -1e6)), v = Math.max(L, Math.min(hi[i], it[i].want)), a = Math.max(L, prev(v)), b = Math.min(hi[i], next(v)); out.push(Math.abs(a - it[i].want) <= Math.abs(b - it[i].want) ? a : b);
  }
  return out;
}
const LANES = new Map(); // 二極體放上下方時，單鍵線的通道位置只和按鍵有關，算過就記住
function route(keys, opt = {}) {
  const o0 = { kerf: 0, round: 2, board: 'pico', side: 'top', pos: 0.5, usb: 'up', d: 1, serial: false, ball: true, dio: 'bank', ...lifted(opt) }, errors = [];
  if (!o0.v) o0.v = plans(keys, o0)[0];
  // o.mir：整塊板在鏡射座標裡計算，最後再翻回來。開關翻面後兩支接腳對調：直的線改接右邊那支，才會和左半的走線對稱
  const mir = !!o0.mir, sw = { left: 'right', right: 'left' }, fl = s => sw[s] || s, lie = o0.side === 'top' || o0.side === 'bottom', vert = o0.dio === 'bank' && (o0.bs === 'top' || o0.bs === 'bottom');
  const o = mir ? { ...o0, side: fl(o0.side), bs: fl(o0.bs), usb: fl(o0.usb), pos: lie ? 1 - o0.pos : o0.pos, gx: lie && o0.gx != null ? -o0.gx : o0.gx, by: vert && o0.by ? -o0.by : o0.by, box: o0.box && { ...o0.box, x: -o0.box.x - o0.box.w } } : o0;
  const src0 = keys; if (mir) keys = keys.map(k => ({ ...k, x: -k.x - k.w, ...(k.a ? { a: -k.a } : {}) }));
  const a0 = mir ? SW.A2 : SW.A, b0_ = mir ? SW.B2 : SW.B, pA = vert ? a0 : [LINE, a0[1]], pB = vert ? [b0_[0], ROW] : b0_, need0 = o0.d / 2 + 0.7, EN = mir ? { ...ENC, A: ENC.B, B: ENC.A } : ENC;
  if (!keys.length) return { errors: ['這一半沒有按鍵。'] };
  const ov = overlaps(keys), B = BOARDS[o.board], P = o.d + 0.5, ball = o.twin && B.ball2 || B.ball;
  if (ov.length) errors.push('按鍵重疊：' + ov.slice(0, 4).map(p => p.map(k => k.l || '無標籤').join(' 與 ')).join('、') + (ov.length > 4 ? ' 等 ' + ov.length + ' 處' : '') + '。先移開再生成。');
  const encs = keys.filter(isEnc).map((k, i) => ({ ...k, n: i + 1, cx: k.x + 0.5 }));
  if (encs.length === keys.length) return { errors: ['這一半只有旋鈕，至少要有一顆按鍵。'] };
  const area = keys.map(spanOf); keys = keys.map(straight);
  const { rows, C, R } = matrix(keys.filter(k => !isEnc(k))), need = C + R + 3 * encs.length;
  const reserved = new Map();
  if (o.serial) reserved.set(B.serial, '連線');
  if (o.ball) for (const [k, g] of Object.entries(ball)) reserved.set(g, k);
  const nPin = [...B.left, ...B.right].filter(g => g !== null).length, lost = o.serial && B.pass ? B.pass.filter(p => B.left[p - 1] != null && !reserved.has(B.left[p - 1])).length : 0, avail = nPin - reserved.size - lost;
  if (need > avail) errors.push(`需要 ${need} 支腳（${R} 列 + ${C} 欄${encs.length ? ` + 旋鈕 ${3 * encs.length}` : ''}），${B.name}扣掉預留後只剩 ${avail} 支。` + (o.ball && need <= nPin - (o.serial ? 3 : 0) ? '關掉軌跡球預留，或' : '') + '減少按鍵欄數。');
  if (errors.length) return { errors, R, C };

  // o.box：左右對稱時兩半共用的按鍵區外框（u）。kt、kb：不含旋鈕的按鍵上緣與下緣
  const minX = o.box ? o.box.x : Math.min(...area.map(q => q[0])), minY = o.box ? o.box.y : Math.min(...area.map(q => q[1]));
  const kw = o.box ? o.box.w * U : (Math.max(...area.map(q => q[2])) - minX) * U, kh = o.box ? o.box.h * U : (Math.max(...area.map(q => q[3])) - minY) * U;
  const caps = area.filter((_, i) => !isEnc(keys[i])), kt = (Math.min(...caps.map(q => q[1])) - minY) * U, kb = (Math.max(...caps.map(q => q[3])) - minY) * U;
  const all = [...rows.flat(), ...encs];
  // 先用按鍵區左上角為原點
  for (const k of all) { k.X = (k.cx - minX) * U; k.Y = (k.y - minY + 0.5) * U; k.s = isEnc(k) ? 0 : stabOf(k.w); k.flat = isEnc(k) ? 9.4 : k.s ? 9 : 6.5; k.hw = k.s ? k.s + 4.4 : 5.5; }
  const low = Math.max(...all.map(k => k.Y + lowOf(k))), floor = Math.min(low, o.floor ?? 1e9); // low：定位板下緣。floor：兩半共用，取比較高的那一邊，主控和二極體排才會對稱
  if (vert && encs.length && Math.max(...encs.map(e => e.Y)) > kt - 7) return { errors: ['二極體放在按鍵上方時，旋鈕也要在最上排按鍵的上方。把旋鈕往上移，或把二極體改放內側、外側。'], R, C };

  // 主控那一側當作「前方」：u 往主控的方向，v 沿著按鍵區的邊。四個方向都換成這組座標來算，hand：右半要和左半左右相反
  const sd = o.side, hand = !mir && !!o.hand && lie, hs1 = hand ? -1 : 1;
  const fw = { right: (x, y) => [x, y], left: (x, y) => [-x, y], top: (x, y) => [-y, hs1 * x], bottom: (x, y) => [y, hs1 * x] }[sd], bk = { right: (u, v) => [u, v], left: (u, v) => [-u, v], top: (u, v) => [hs1 * v, -u], bottom: (u, v) => [hs1 * v, u] }[sd];
  const face = { right: { r: 'near', l: 'far', t: 'lo', b: 'hi' }, left: { l: 'near', r: 'far', t: 'lo', b: 'hi' }, top: { t: 'near', b: 'far', l: hand ? 'hi' : 'lo', r: hand ? 'lo' : 'hi' }, bottom: { b: 'near', t: 'far', l: hand ? 'hi' : 'lo', r: hand ? 'lo' : 'hi' } }[sd];
  const back = Object.fromEntries(Object.entries(face).map(([a, b]) => [b, a])), rect = (x0, y0, x1, y1) => { const a = fw(x0, y0), b = fw(x1, y1); return { u0: Math.min(a[0], b[0]), u1: Math.max(a[0], b[0]), v0: Math.min(a[1], b[1]), v1: Math.max(a[1], b[1]) }; };

  // 橫帶：每列一條，旋鈕併入高度相近的列；沒有相近的列就自成一帶
  const mean = a => a.reduce((p, q) => p + q, 0) / a.length;
  const bands = rows.map((r, ri) => ({ ri, y: mean(r.map(k => k.y)), items: [...r] }));
  for (const e of encs) {
    let best = null, bd = 0.6;
    for (const b of bands) { const near = b.items.reduce((p, q) => Math.abs(q.cx - e.cx) < Math.abs(p.cx - e.cx) ? q : p), d = Math.abs(near.y - e.y); if (d < bd) { bd = d; best = b; } }
    if (best) best.items.push(e); else bands.push({ ri: -1, y: e.y, items: [e] });
  }
  bands.sort((a, b) => a.y - b.y); bands.forEach(b => b.items.sort((p, q) => p.cx - q.cx));
  const bandOf = rows.map((_, ri) => bands.findIndex(b => b.ri === ri));

  // 直的線：欄線，加上每顆旋鈕的 4 條（按壓、B、接地、A）。先決定左右順序，順序不變就不會交叉
  const lines = vert ? [] : Array.from({ length: C }, (_, c) => ({ id: 'C' + c, kind: 'col', c, cx: mean(rows.flat().filter(k => k.col === c).map(k => k.cx)) })), slots = [];
  for (const e of [...encs].sort((a, b) => a.cx - b.cx)) {
    const its = bands.find(b => b.items.includes(e)).items.filter(k => !isEnc(k));
    const lo = Math.max(-1, ...its.filter(k => k.cx < e.cx).map(k => k.col)) + 1, hi = Math.min(C, ...its.filter(k => k.cx > e.cx).map(k => k.col));
    slots.push({ e, g: vert ? 0 : Math.max(lo, Math.min(hi, lines.filter(l => l.cx < e.cx - 0.3).length + (o.shift || 0))) });
  }
  slots.sort((a, b) => a.g - b.g || a.e.cx - b.e.cx);
  for (const { e, g } of [...slots].reverse()) lines.splice(g, 0, ...['SW', 'B', 'G', 'A'].map(p => ({ id: `E${e.n}${p}`, kind: 'enc', e, p, dx: p === 'SW' ? EN.swx : EN[p][0] })));
  lines.forEach((l, i) => { const on = bands.map((b, bi) => b.items.some(k => l.e ? k === l.e : k.col === l.c && !isEnc(k)) ? bi : -1).filter(v => v >= 0); l.pts = []; l.first = 0; l.last = on[on.length - 1]; });
  const ordOf = k => isEnc(k) ? lines.findIndex(l => l.e === k) : lines.findIndex(l => l.kind === 'col' && l.c === k.col);
  const termX = (l, b) => { if (l.e) return b.items.includes(l.e) ? l.e.X + l.dx : null; const k = b.items.find(q => !isEnc(q) && q.col === l.c); return k ? k.X + pA[0] : null; };
  const RT = Math.max(SW.post + o.d / 2 + 0.3, 1.3 + need0 - 1.2), LEFT = k => isEnc(k) ? 7.2 + P : -LINE + need0 + 0.05, RIGHT = k => isEnc(k) ? Math.max(5.4, 3 + P) : RT; // 路過的線要離焊點和中央柱夠遠
  bands.forEach((band, bi) => {
    const r = band.items, blocked = [];
    for (const k of r) { k.ord = ordOf(k); blocked.push([k.X - LEFT(k), k.X + RIGHT(k)]); if (k.s) for (const q of [-1, 1]) blocked.push([k.X + q * k.s - 4.4, k.X + q * k.s + 4.4]); }
    let prev = -Infinity; const live = l => bi >= l.first && bi <= l.last;
    lines.forEach((l, c) => {
      if (!live(l)) return;
      if (l.e && r.includes(l.e)) { l.pts.push({ e: l.e, x: l.e.X + l.dx, y0: l.e.Y - 9.2 }); prev = l.e.X + RIGHT(l.e) - P; return; }
      const own = l.e ? null : r.find(k => !isEnc(k) && k.col === l.c);
      if (own) { l.pts.push({ k: own, x: own.X + pA[0], y0: own.Y + TOP, y1: own.Y + own.flat + 1.2 }); prev = own.X + RT - P; return; }
      const near = l.pts.length ? l.pts[l.pts.length - 1].x : null, below = bands.slice(bi + 1).map(b => termX(l, b)).find(v => v !== null);
      const want = near === null ? below : below == null ? near : (near + below) / 2;
      const nextKey = r.find(k => k.ord > c), hi = nextKey ? nextKey.X - LEFT(nextKey) : Infinity;
      const later = lines.filter((q, qi) => qi > c && live(q) && (!nextKey || qi < nextKey.ord)).length;
      const lo = prev + P + (l.e && lines[c - 1] && lines[c - 1].e === l.e ? o.sp || 0 : 0), cand = [want, lo, hi - later * P];
      for (const b of blocked) cand.push(b[0], b[1]);
      const ok = cand.filter(x => Number.isFinite(x) && x >= lo - 1e-6 && x <= hi - later * P + 1e-6 && !blocked.some(b => x > b[0] + 1e-6 && x < b[1] - 1e-6));
      const x = ok.length ? ok.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a) : want;
      const nk = r.reduce((a, b) => Math.abs(b.X - x) < Math.abs(a.X - x) ? b : a), beside = Math.abs(nk.X - x) < nk.hw + 4;
      l.pts.push({ x, y0: nk.Y + (isEnc(nk) && beside ? -9.2 : TOP), y1: nk.Y + (beside ? nk.flat : 6.5) + 1.2 });
      prev = x;
    });
  });

  // 旋鈕的平行線要換位時，從上一顆鍵的接腳下方就開始斜走，斜率夠緩才不會擠在一起
  bands.forEach((b, bi) => {
    const nx = bands[bi + 1]; if (!nx) return;
    const act = lines.filter(l => bi < l.last).map(l => ({ l, q: l.pts[bi], n: l.pts[bi + 1] })), near = act.filter(t => t.l.e && Math.abs(t.n.x - t.q.x) > 2);
    for (const { l, q, n } of act) {
      if (q.e || (o.jog === 1 && !l.e) || (!l.e && Math.abs(n.x - q.x) < 5.2) || !near.some(t => Math.abs(t.q.x - q.x) < 25)) continue;
      const k = b.items.reduce((p, t) => Math.abs(t.X - q.x) < Math.abs(p.X - q.x) ? t : p); if (isEnc(k) || k.s) continue;
      if (o.jog === 2) q.y1 = k.Y + k.flat - 3; else q.y1 = k.Y - 0.2;
      if (o.dio === 'key') for (const t of b.items) { const jx = t.X + DK; if (!isEnc(t) && q.x < jx && n.x > jx + (o.jog === 3 ? -4 : 1) && !n.k) n.y0 = Math.min(n.y0, t.Y + t.flat - 2); } // 先跨過二極體，再往下
    }
  });

  // 二極體集中：每顆鍵各拉一條線出去，二極體排成一排，色帶端再串起來
  // 放左右側（橫走）：一列一組，單鍵線走在兩列按鍵之間。放上下方（直走，vert）：一欄一組，單鍵線走在兩欄按鍵之間
  const auto = back[o.v.re], outLeft = !vert && (['left', 'right'].includes(o.bs) && o.dio === 'bank' ? o.bs === 'left' : lie ? auto === 'l' : sd === 'left'), e1 = outLeft ? -1 : 1;
  const bank = { exit: [], end: [], x: 0, keys: [], dist: 0 }, core = { x0: 0, y0: 0, x1: kw, y1: kh }, ports = []; // core：按鍵區加二極體排；ports：每條線離開 core 的位置
  // 列線離開最後一顆鍵以後，如果會從比較高的鍵下方經過，就先抬高到那些鍵的下緣範圍內（各列順序不變）
  let lastUp = -1e9, rose = false; const rise = (k, e, y) => { const t = all.filter(q => q.Y < k.Y - 5 && e * (q.X - k.X) + (q.w - k.w) * U / 2 > 4), v = Math.max(lastUp + P + 0.4, ...t.map(q => q.Y + lowOf(q) - LOWW)), u = o.v.flat || !t.length || v > y - 1.2 ? y : v; lastUp = Math.max(lastUp, u); if (u < y) rose = true; return u; };
  const slope = src => 1 / Math.tan(Math.min(Math.PI / 4, Math.acos(Math.min(0.999, (o.d + 0.25) / Math.min(9, ...src.slice(1).map((v, i) => v - src[i])))))); // 一束平行斜線的斜率依最窄的線距決定，線才不會擠在一起
  if (vert) {
    const top = o.bs === 'top', e2 = top ? -1 : 1, edge = top ? 0 : kh, bd = bands.map(b => ({ ri: b.ri, items: b.items.filter(k => !isEnc(k)) })).filter(b => b.items.length); if (!top) bd.reverse(); // bd[0] 最靠近二極體
    if (encs.length) bd.unshift({ ri: -1, items: encs, enc: true }); // 旋鈕在最上面自成一帶，單鍵線從旁邊繞過去
    const cols = Array.from({ length: C }, () => []); bd.forEach((b, r) => b.enc || b.items.forEach(k => { k.lane = cols[k.col].length;  cols[k.col].push({ k, r }); })); // lane 0 離二極體最近，直直走；越遠的越靠左
    // own：每條線離開軸腳後先靠到 LX，左右兩半鏡射後才會完全對稱。lane 在鍵的左邊（lf[c] = 1）或右邊（0），橫向錯位時每欄各挑合適的一邊
    const LX = SW.A[0], RX = RT, need = need0, hiY = ROW - need, loY = SW.post + 0.15 + o.d / 2;
    const refX = (c, r) => { const f = cols[c].find(q => q.r === r); if (f) return f.k.X; const a = cols[c].filter(q => q.r < r).pop(), b = cols[c].find(q => q.r > r); return a && b ? a.k.X + (b.k.X - a.k.X) * (r - a.r) / (b.r - a.r) : (a || b).k.X; };
    const HB = 7.2 + o.d / 2, HV = 9.3, clear = (r, x, k, up) => { const it = bd[r].items; if (bd[r].enc) return it.reduce((a, b) => Math.abs(b.X - x) < Math.abs(a.X - x) ? b : a).Y + (up ? -HV : HV); const q = it.includes(k) ? k : it.reduce((a, b) => Math.abs(b.X - x) - b.s < Math.abs(a.X - x) - a.s ? b : a), st = q.s && Math.abs(Math.abs(x - q.X) - q.s) < 12; return q.Y + (up ? (st ? Math.min(hiY, -6.9 - o.d / 2) : hiY) - (r === 1 && bd[0].enc ? 1 : 0) : st ? 8.4 + o.d / 2 : loY); };
    const span = (r, a, b, up) => { // 從 a 橫走到 b 時，要避開這一列的接腳與衛星軸，y 最多能到哪
      const x0 = Math.min(a, b) + 0.01, x1 = Math.max(a, b) - 0.01, hit = (x, w) => x + w > x0 && x - w < x1, v = [up ? 1e6 : -1e6];
      for (const q of bd[r].items) { if (bd[r].enc) { if (hit(q.X, HB)) v.push(q.Y + (up ? -HV : HV)); continue; } if (hit(q.X - 1.6, 4.8 + need - 1.2)) v.push(q.Y + (up ? hiY : loY)); if (q.s && [-1, 1].some(z => hit(q.X + z * q.s, 3.8 + o.d / 2))) v.push(q.Y + (up ? Math.min(hiY, -6.9 - o.d / 2) : 8.4 + o.d / 2)); }
      return up ? Math.min(...v) : Math.max(...v);
    };
    const want = o.d + (o.d > 1.1 ? 0.3 : 0.25), place = (p, g, lf, sq) => {
      const l = []; for (let r = bd.length - 1; r >= 0; r--) { const b = bd[r]; // 每一帶裡所有直的線，由左到右
        const it = b.enc ? l[r + 1] && l[r + 1].order.map(k => ({ k, want: l[r + 1].at.get(k) })) : cols.flatMap((c, ci) => { const w = c.filter(q => q.r >= r).map(q => q.r === r ? { k: q.k, fix: 1, want: q.k.X + LX } : { k: q.k, want: refX(ci, r) + (lf[ci] ? LX - p * q.k.lane : RX + 0.05 + p * (q.k.lane - (c.some(z => z.r <= r) ? 1 : 0))) }); return lf[ci] ? w.reverse() : w; });
        if (!it) return null; const block = b.enc ? b.items.map(e => [e.X - HB, e.X + HB]) : b.items.flatMap(k => [[k.X + LX - g, k.X + RX], ...(k.s ? [-1, 1].map(q => [k.X + q * k.s - 3.8 - o.d / 2, k.X + q * k.s + 3.8 + o.d / 2]) : [])]), x = spread(it, g, block);
        if (!x) return null; l[r] = { at: new Map(it.map((q, i) => [q.k, x[i]])), order: it.map(q => q.k) };
      }
      let gap = 9; const turn = []; // 兩列之間換位：先試斜走，太擠就改成直角轉彎、各線錯開高度（turn）
      for (let r = bd.length - 1; r > 0; r--) {
        turn[r] = new Map(); const seg = l[r].order.map(k => { const f = cols[k.col].find(q => q.r === r)?.k, n = cols[k.col].find(q => q.r === r - 1)?.k, a = l[r].at.get(k), b = l[r - 1].at.get(k); return [[a, clear(r, a, f, top)], [b, clear(r - 1, b, n, !top)]]; }), gp = i => { const [[a, b], [c, d]] = [seg[i - 1], seg[i]]; return Math.min(ptSeg(a, c, d), ptSeg(b, c, d), ptSeg(c, a, b), ptSeg(d, a, b)); };
        for (let i = 0, j; i < seg.length; i = j) { // 一組：左右範圍互相靠近的線
          let g1 = 9; for (j = i + 1; j < seg.length && Math.max(seg[j - 1][0][0], seg[j - 1][1][0]) + P > Math.min(seg[j][0][0], seg[j][1][0]) + 1e-6; j++) g1 = Math.min(g1, gp(j));
          if (g1 < want && sq) {
            const s = seg.slice(i, j), lv = levels(s.map(s => s[0][0]), s.map(s => s[1][0]), P), mv = s.map((s, i) => lv[i] && { n: lv[i] - 1, lo: e2 * span(r, s[0][0], s[1][0], top), hi: e2 * span(r - 1, s[0][0], s[1][0], !top) }).filter(Boolean);
            for (let st = 2; st > P - 0.01; st -= 0.1) { const y0 = Math.max(...mv.map(q => q.lo - q.n * st)), y1 = Math.min(...mv.map(q => q.hi - q.n * st)); if (y0 > y1) continue; const y = y0 < -1e5 || y1 > 1e5 ? 0 : (y0 + y1) / 2; if (!y) break; s.forEach((_, q) => turn[r].set(l[r].order[i + q], lv[q] ? e2 * (y + (lv[q] - 1) * st) : null)); g1 = Math.min(want, p, g); break; }
          }
          gap = Math.min(gap, g1);
        }
      }
      return { p, l, gap, turn };
    };
    const n = Math.max(...cols.map(c => c.length));
    const fit = (lf, sq) => { let b = null; for (let p = Math.max(P, Math.min(3, U / (n + 0.6))); p > P - 0.01; p -= 0.15) for (const g of [Math.min(p, 2.2), P]) { const q = place(p, g, lf, sq); if (q && (!b || q.gap > b.gap + 1e-6)) { b = q; if (q.gap >= want) return b; } } return b; };
    const flat = bd.flatMap(b => b.enc ? [] : b.items), at = new Map(flat.map((k, i) => [k, i])), sig = [o.bs, encs.map(e => r3(e.X) + ' ' + r3(e.Y)).join('/'), o.d, mir, o.box ? 1 : 0, o.v.ln, ...flat.map(k => [k.X, k.Y, k.w, k.col].map(r3).join(' '))].join(), hit = LANES.get(sig);
    let lf = Array(C).fill(o.v.ln !== 'r'), best = hit ? { ...hit, l: hit.l.map(q => ({ at: new Map(q.o.map((i, j) => [flat[i], q.x[j]])), order: q.o.map(i => flat[i]) })), turn: hit.turn.map(q => new Map(q.map(([i, y]) => [flat[i], y]))) } : fit(lf);
    if (!hit) for (const sq of [0, 1]) { // 先全用斜走，每欄各試左右；還是太擠才用直角轉彎
      if (sq && !(best && best.gap >= want)) { const q = fit(lf, 1); if (q && (!best || q.gap > best.gap + 1e-6)) best = q; }
      for (let i = 0; i < C && !(best && best.gap >= want); i++) { const f = lf.map((v, k) => k === i ? !v : v), q = fit(f, sq); if (q && (!best || q.gap > best.gap + 1e-6)) { best = q; lf = f; } }
    }
    if (best && !hit) { if (LANES.size > 60) LANES.clear(); LANES.set(sig, { p: best.p, gap: best.gap, l: best.l.map(q => ({ o: q.order.map(k => at.get(k)), x: q.order.map(k => q.at.get(k)) })), turn: Array.from(best.turn, q => q ? [...q].map(([k, y]) => [at.get(k), y]) : []) }); }
    if (!best) return { errors: ['二極體放按鍵上方時，單鍵線擠不進兩欄按鍵之間。換細一點的線，或把二極體改放內側、外側。'], R, C };
    const lv = best.l;
    const ord = lv[0].order, src = ord.map(k => lv[0].at.get(k)), pd = Math.max(2.3, best.p); let last = null;
    const tgt = spread(ord.map((k, i) => ({ want: src[i] })), 2.3, []).map((v, i) => { const same = i && ord[i].col === ord[i - 1].col, x = last === null ? v : Math.max(v, last + (same ? 2.3 : 2.9)); return last = x; });
    // by：二極體排中心離按鍵區中央多遠，沒指定就取單鍵線最直的位置
    const sh0 = mean(tgt.map((v, i) => v - src[i])), mid0 = (tgt[0] + tgt[tgt.length - 1] - kw) / 2, mv0 = o.by == null ? (sh0 > 0.05 ? -sh0 : 0) : Math.max(-150, Math.min(150, +o.by)) - mid0, by = mid0 + mv0; for (let i = 0; i < tgt.length; i++) tgt[i] += mv0;
    const off = Math.max(...tgt.map((v, i) => Math.abs(v - src[i]))), cot = slope(src), dist = Math.max(off < 0.01 ? 3.5 : 3.5 + cot * off, lines.length ? 3.8 + (lines.length - 1) * P : 0, o.bl || 0, o.bgx == null ? 0 : Math.min(200, o.bgx + 1)), ya = edge + e2 * dist, yc = ya + e2 * SPAN;
    Object.assign(bank, { dist, by, bx: 0 }); core[top ? 'y0' : 'y1'] = yc + e2; const lx = lv.flatMap(q => [...q.at.values()]); core.x0 = Math.min(0, tgt[0] - 1.5, Math.min(...lx) - P); core.x1 = Math.max(kw, tgt[tgt.length - 1] + 1.5, Math.max(...lx) + P); // 單鍵線可能比最外側的鍵帽還外面
    ord.forEach((k, i) => {
      const own = bd.findIndex(b => b.items.includes(k)), path = [[k.X + pA[0], k.Y + pA[1]]], x0 = k.X + LX; if (Math.abs(pA[0] - LX) > 0.01) path.push([x0, k.Y + pA[1] + e2 * Math.abs(pA[0] - LX)]); path.push([x0, clear(own, x0, k, top)]);
      for (let r = own - 1; r >= 0; r--) { const x = lv[r].at.get(k), nk = bd[r].items.find(q => q.col === k.col), ty = best.turn[r + 1].get(k); if (ty != null) { path.pop(); path.push([lv[r + 1].at.get(k), ty], [x, ty]); } else if (ty === undefined) path.push([x, clear(r, x, nk, !top)]); else path.pop(); path.push([x, clear(r, x, nk, top)]); }
      const s = src[i], t = tgt[i]; if (Math.abs(t - s) > 0.01) path.push([s, edge + e2 * 1], [t, edge + e2 * (1 + cot * Math.abs(t - s))]); path.push([t, ya]);
      bank.keys.push({ k, ri: k.col, j: k.lane, path, a: [t, ya], c: [t, yc] });
    });
    // 每欄的色帶端串起來，從靠近主控的那一端出去
    const mid = lie ? fw(kw / 2 + (o.gx || 0), 0)[1] : 0;
    for (let c = 0; c < C; c++) {
      const xs = bank.keys.filter(q => q.ri === c).map(q => q.c[0]), a = Math.min(...xs), b = Math.max(...xs), F1 = x => fw(x, yc), sF = face[top ? 't' : 'b'];
      const good = x => sF === 'near' ? -Math.abs(F1(x)[1] - mid) : sF === 'far' ? (o.v.via === 'lo' ? -1 : 1) * F1(x)[1] : F1(x)[0], x = good(a) >= good(b) ? a : b;
      bank.exit.push(x); bank.end.push(x === a ? b : a); ports.push({ id: 'C' + c, side: top ? 't' : 'b', x, y: yc });
    }
    // 列線：橫著穿過每顆鍵的另一支腳；遇到衛星軸就從上方繞過
    const outL = lie ? auto === 'l' : sd === 'left'; bank.rowSide = outL ? 'l' : 'r';
    rows.forEach((r, i) => {
      const w = []; for (const k of r) w.push([k.X - 7.8, k.Y + pB[1]], [k.X + 5.6, k.Y + pB[1]]); // 銅腳都在左側，轉彎留在離腳遠的地方
      const f = r[0], z = r[r.length - 1], one = k => [k.X + pB[0], k.Y + pB[1]], trim = (w, k, d) => { const e = one(k); let i = w.findIndex(q => d * (q[0] - e[0]) >= -1e-6); return [e, ...w.slice(i).filter(q => Math.hypot(q[0] - e[0], q[1] - e[1]) > 0.01)]; };
      const t = outL ? trim([...w].reverse(), z, -1) : trim(w, f, 1); t.reverse(); const e = outL ? -1 : 1, x = t[0][0] + e, u = rise(outL ? f : z, e, t[0][1]); if (u < t[0][1]) t.unshift([x, u], [x, t[0][1]]); bank.rows = bank.rows || []; bank.rows[i] = t; ports.push({ id: 'R' + i, side: outL ? 'l' : 'r', x: t[0][0], y: t[0][1] });
    });
    // 旋鈕的線：先往上，再從按鍵和二極體排之間橫著往外走，和列線同一側
    [...lines].sort((a, b) => (outL ? -1 : 1) * (b.pts[0].x - a.pts[0].x)).forEach((l, i) => { l.up = -1.5 - i * P; });
  } else if (o.dio === 'bank') {
    const src = [], tgt = [], big = Math.max(...rows.map(r => r.length)), pb = (U - 4.4) / Math.max(1, big - 1), pd = Math.min(3, U / (big + 0.6), pb >= 2.2 ? pb : 9), pg = pb >= 2.2 ? 4.4 : pd; let maxY = 0; // 列與列之間留較大的間隔
    if (pd < 2.2) return { errors: [`二極體放在按鍵左右側時，每列最多 8 鍵，目前有 ${big} 鍵。把二極體改放按鍵上方、改成分離式，或把「二極體」改為每鍵旁。`], R, C };
    let prev = -Infinity;
    for (let ri = 0; ri < R; ri++) {
      const bi = bandOf[ri], its = bands[bi].items, chain = outLeft ? [...its] : [...its].reverse();
      while (isEnc(chain[chain.length - 1])) chain.pop(); // 最外側的旋鈕沒有單鍵線經過
      const inner = chain.filter(k => !isEnc(k)), n = inner.length, yMax = Math.max(...chain.map(k => k.Y));
      let end = bi < bands.length - 1 ? U + (o.tight ? SW.B2[1] - 0.02 : pB[1] - 0.25) - Math.max(need0, o.d + 0.2) : 40; // 下一列的軸腳之前要收完；兩半用同一個界線才會對稱
      end = Math.min(end, low - LOWW - yMax); // 最下面一列的單鍵線也不能超出下緣
      for (const e of encs) if (e.Y > yMax + 9) end = Math.min(end, e.Y - 7.5 - 2.05 - yMax);
      const lanes = p => { // 逐條往下放，避開沿途的衛星軸與旋鈕接腳
        let last = SW.post + o.d / 2 + 0.3 - p; return inner.map(k => {
          const pass = chain.slice(0, chain.indexOf(k) + 1); let y = last + p;
          if (pass.some(isEnc) && y > 4.95 && y < 9.05) y = 9.05;
          if (pass.some(q => q.s)) y = Math.max(y, 8.4 + o.d / 2, pass.some(isEnc) ? 9.05 : 0);
          return last = y;
        });
      };
      const tilt = Math.max(0, ...chain.slice(1, -1).map((k, i) => Math.abs(k.Y - chain[i].Y))), pMin = Math.max(o.d + 0.3, (o.d + 0.21) * Math.hypot(1, tilt / 8.05));
      const open = chain.some(k => !all.some(q => q.Y > k.Y + 5 && Math.abs(q.X - k.X) < (q.w + k.w) * U / 2 - 3)); if (open && lanes(pMin)[n - 1] <= EDGE + CAPH - SHELL - LOWW) end = Math.min(end, EDGE + CAPH - SHELL - LOWW);
      let p = Math.max(1.9, pMin); while (p > pMin && lanes(p)[n - 1] > end) p = Math.max(p - 0.05, pMin);
      const y = lanes(p);
      if (y[n - 1] > end + 1e-6) return { errors: [`第 ${ri + 1} 列有 ${n} 條單鍵線，擠不進兩列按鍵之間。換細一點的線、把二極體改放按鍵上方、把旋鈕移到離二極體最遠的一側，或把「二極體」改為每鍵旁。`], R, C };
      const ys = y.map(v => chain[0].Y + v), mid = (ys[0] + ys[n - 1]) / 2;
      let t0 = Math.max(mid - (n - 1) * pd / 2, prev + pg); // 列與列之間留 4.4 mm，夾座的窗口才隔得開
      inner.forEach((k, j) => {
        const path = [[k.X + pB[0], k.Y + pB[1]], [k.X + DX, k.Y - 0.6], [k.X + DX, k.Y + y[j]]];
        for (let i = chain.indexOf(k); i > 0; i--) path.push([chain[i].X + e1 * 5.5, chain[i].Y + y[j]], [chain[i - 1].X - e1 * 5.5, chain[i - 1].Y + y[j]]);
        src.push(ys[j]); tgt.push(t0 + j * pd); bank.keys.push({ k, ri, j, path });
        maxY = Math.max(maxY, k.Y + y[j]);
      });
      bank.exit.push(t0); prev = t0 + (n - 1) * pd; bank.end.push(prev);
    }
    const n = tgt.length - 1, top0 = Math.min(0, 0.6 - tgt[0]), by = Math.min(floor - INSET - tgt[n], Math.max(top0 - 40, +o.by || 0)), bx = Math.max(0, Math.min(60, +o.bx || 0)); // 上下位移與離按鍵的額外距離
    for (const a of [tgt, bank.exit, bank.end]) a.forEach((v, i) => { a[i] = v + by; });
    // 指定的距離放不下直角走法時，單鍵線改成一束平行斜線
    const cot = slope(src), off = Math.max(...src.map((v, i) => Math.abs(tgt[i] - v))), dia = 3.5 + cot * off;
    const lv = levels(src, tgt, P), xe = outLeft ? 0 : kw, lan = 2 + Math.max(1, ...lv) * P + 1.5, dist = Math.max(o.bgx == null ? Math.min(lan, dia) : Math.min(lan, dia), o.bl || 0, o.bgx == null ? (bx ? lan + bx : 0) : Math.min(200, o.bgx + 1)), xa = xe + e1 * dist, slant = dist < lan - 1e-6 || (dia <= dist && off < 4.5); // 位移很小時也用斜線，避免一排細碎的折角
    Object.assign(bank, { dist, by, bx, x: xa + e1 * SPAN });
    bank.keys.forEach((q, i) => { const xf = xe + e1 * (2 + ((lv[i] || 1) - 0.5) * P); q.a = [xa, tgt[i]]; q.c = [bank.x, tgt[i]]; if (slant) q.path.push([xe + e1 * 2, src[i]], [xe + e1 * (2 + cot * Math.abs(tgt[i] - src[i])), tgt[i]], q.a); else q.path.push([xf, src[i]], [xf, tgt[i]], q.a); });
    core[outLeft ? 'x0' : 'x1'] = bank.x + e1; core.y0 = Math.min(0, tgt[0] - 0.6); core.y1 = Math.max(kh, Math.max(maxY, tgt[n]) + 1);
    // 列線從每組最靠近主控的那一端出去
    for (let i = 0; i < R; i++) { const a = bank.exit[i], b = bank.end[i], sF = face[outLeft ? 'l' : 'r'], f = v => fw(bank.x, v), flip = sF === 'far' ? o.v.via === 'hi' : sF !== 'near' && f(b)[0] > f(a)[0]; if (flip) { bank.exit[i] = b; bank.end[i] = a; } ports.push({ id: 'R' + i, side: outLeft ? 'l' : 'r', x: bank.x, y: bank.exit[i] }); }
  } else rows.forEach((r, i) => { const it = bands[bandOf[i]].items, k = outLeft ? it[0] : it[it.length - 1], e = outLeft ? -1 : 1, x = k.X + e * (k.hw + 1.5), y = k.Y + k.flat, u = rise(k, e, y); ports.push({ id: 'R' + i, side: outLeft ? 'l' : 'r', x: u < y ? x : k.X, y: u, up: u < y && [[x, u], [x, y]] }); });
  for (const l of lines) { const q = l.pts[0]; ports.push({ id: l.id, gnd: l.p === 'G', side: l.up == null ? 't' : bank.rowSide, x: q.x, y: l.up ?? q.y0 }); }

  // ---- core 以外的走線（u、v 座標）。所有線依繞行順序排好，順序不變就不會交叉 ----
  const c = rect(core.x0, core.y0, core.x1, core.y1), b0 = rect(0, 0, kw, kh), grp = { near: [], lo: [], hi: [], far: [] };
  for (const p of ports) { [p.u, p.v] = fw(p.x, p.y); grp[face[p.side]].push(p); }
  grp.near.sort((a, b) => a.v - b.v); grp.lo.sort((a, b) => a.u - b.u); grp.hi.sort((a, b) => b.u - a.u); grp.far.sort((a, b) => b.v - a.v);
  const loG = [...(o.v.via === 'lo' ? grp.far : []), ...grp.lo], hiG = [...grp.hi, ...(o.v.via === 'hi' ? grp.far : [])], seq = [...loG, ...grp.near, ...hiG], N = seq.length;
  loG.forEach((p, i) => { p.src = c.v0 - 1.5 - (loG.length - 1 - i) * P; }); grp.near.forEach(p => { p.src = p.v; }); hiG.forEach((p, i) => { p.src = c.v1 + 1.5 + i * P; });
  grp.far.forEach((p, i) => { p.fu = c.u0 - 1.5 - (o.v.via === 'lo' ? grp.far.length - 1 - i : i) * P; });
  const free = { lo: loG.length ? loG[0].src - INSET : Math.min(b0.v0 - INSET - 1, c.v0 - INSET), hi: hiG.length ? hiG[hiG.length - 1].src + INSET : Math.max(b0.v1 + INSET + 1, c.v1 + INSET) }; if (!lie) free.hi = Math.min(free.hi, floor); // 不算主控時，板子在 v 方向的範圍

  // 主控：轉四個方向都可以。先算每個焊盤在 u、v 座標裡的位置
  const side90 = o.usb === 'left' || o.usb === 'right', mw = side90 ? B.h : B.w, mh = side90 ? B.w : B.h, lay = lie !== side90, mu = lie ? mh : mw, mv = lie ? mw : mh; // lay：焊盤排和按鍵區的邊垂直
  const spin = (x, y) => ({ up: [x, y], right: [B.h - y, x], down: [B.w - x, B.h - y], left: [y, B.w - x] })[o.usb], uv = (x, y) => ({ right: [x, y], left: [mw - x, y], top: [mh - y, hand ? mw - x : x], bottom: [y, hand ? mw - x : x] })[sd];
  const xl = (B.w - B.span) / 2, xr = (B.w + B.span) / 2, pads = [B.left, B.right].flatMap((list, s) => list.map((g, i) => { // 正面看，元件面朝前，左右和 Pico 腳位圖相同
    const pin = s ? B.left.length * 2 - i : i + 1, at = spin(!s === !mir ? xl : xr, B.pad0 + i * 2.54), [pu, pv] = uv(...at); return { g, pin, L: !s, i, at, pu, pv, in: spin(!s === !mir ? xl + 1 : xr - 1, B.pad0 + i * 2.54).map((v, k) => v - at[k]), gnd: B.gnd.includes(pin) && !(o.serial && B.link && B.link[pin]) };
  }));
  const twin = p => !o.twin || (g => g != null && !reserved.has(g))((p.L ? B.right : B.left)[p.i]); // twin：只用左右兩排同一高度都能用的焊盤，兩半的主控接線才會一樣
  const usable = pads.filter(p => o.serial && B.pass && B.pass.includes(p.pin) ? false : p.gnd ? !o.twin || B.gnd.includes(41 - p.pin) && !(B.link && B.link[41 - p.pin]) : p.g !== null && !reserved.has(p.g) && twin(p));
  const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[o.usb], z0 = fw(0, 0), dF = fw(...dir).map((v, i) => v - z0[i]); // USB 在 u、v 座標裡朝哪
  let pos = o.pos ?? 0; if (hand) pos = 1 - pos; if (!lie && dF[1] > 0) pos = 1 - pos;
  const v0 = o.at ? b0.v0 + o.at.y : !lie && o.gy != null ? kt + o.gy : lie && o.gx != null ? hs1 * (kw / 2 + o.gx) - mv / 2 : dF[1] ? (free.lo + 1) + (free.hi - free.lo - 2 - mv) * pos : b0.v0 + (b0.v1 - b0.v0 - mv) * pos;
  const mvA = dF[1] && !o.at && (lie ? o.gx : o.gy) == null && free.hi - free.lo - 2 < mv ? (pos > 0.5 ? free.hi - 1 - mv : free.lo + 1) : v0, vTop = lie ? mvA : Math.min(mvA, floor - mv - (dF[1] ? 1 : INSET - 1)), mv0 = vTop - (o.lift || 0), mv1 = mv0 + mv; // 主控放側邊時也不能比下緣低。lift：繞過主控下方的線還要再往上讓多少
  // 依序把線配到焊盤：焊盤也照繞行順序排，切開的位置每種都試，總長最短的那種
  const by1 = k => (a, b) => a[k] - b[k], A = usable.filter(p => lay ? p.pv < mv / 2 : p.pu < mu / 2).sort(by1(lay ? 'pu' : 'pv')), Z = usable.filter(p => !A.includes(p)).sort(by1(lay ? 'pu' : 'pv'));
  const loop = lay ? [...[...A].reverse(), ...Z] : [...A, ...[...Z].reverse()], turnCost = 90; // 近的一排由上到下、遠的一排由下到上
  const cost = (q, p, w) => { // w：-1 從 v 小的那邊繞，1 從 v 大的那邊繞，0 直接到；long：繞過主控的尾端
    if (!lay) return p.pu < mu / 2 ? Math.abs(q.src - mv0 - p.pv) : Math.abs(q.src - (w < 0 ? mv0 - 2 : mv1 + 2)) + mu + 24 + (w < 0 ? p.pv : mv - p.pv) + (dF[1] === w ? turnCost : 0);
    const own = p.pv < mv / 2 ? -1 : 1, d = Math.abs(q.src - (w < 0 ? mv0 - 2 : mv1 + 2)); return own === w ? d + p.pu : d + 2 * mu - p.pu + mv + 8 + (dF[0] > 0 ? turnCost : 0);
  };
  const cuts = lay ? Array.from({ length: loop.length }, (_, i) => { const k = (i + 1) % loop.length; return [...loop.slice(k), ...loop.slice(0, k)].map((p, j, a) => p); }) : Array.from({ length: Z.length + 1 }, (_, k) => [...loop.slice(A.length + Z.length - k), ...loop.slice(0, A.length + Z.length - k)]);
  let got = null, bestC = Infinity;
  const tryCut = list => { // list：[焊盤, 繞法]
    const D = [Array(list.length + 1).fill(0)];
    for (let i = 0; i < N; i++) { const d = [Infinity], q = seq[i], pr = D[i]; for (let k = 0; k < list.length; k++) { const [p, w] = list[k]; d.push(Math.min(d[k], !!q.gnd === !!p.gnd && pr[k] < bestC ? pr[k] + cost(q, p, w) : Infinity)); } D.push(d); }
    if (!(D[N][list.length] < bestC - 1e-6)) return; bestC = D[N][list.length]; got = Array(N);
    for (let i = N, k = list.length; i > 0; k--) if (D[i][k] !== D[i][k - 1]) { got[i - 1] = list[k - 1]; i--; }
  };
  if (lay) { // 上排由遠到近，再下排由近到遠；從哪裡切開都可以
    const lo = [...A].reverse(), hi = Z; tryCut([...lo.map(p => [p, -1]), ...hi.map(p => [p, 1])]);
    for (let k = 1; k <= hi.length; k++) tryCut([...hi.slice(hi.length - k).map(p => [p, -1]), ...lo.map(p => [p, -1]), ...hi.slice(0, hi.length - k).map(p => [p, 1])]);
    for (let k = 1; k <= lo.length; k++) tryCut([...lo.slice(k).map(p => [p, -1]), ...hi.map(p => [p, 1]), ...lo.slice(0, k).map(p => [p, 1])]);
  } else for (let k = 0; k <= Z.length; k++) tryCut([...Z.slice(0, k).reverse().map(p => [p, -1]), ...A.map(p => [p, 0]), ...Z.slice(k).reverse().map(p => [p, 1])]);
  if (!got) return { errors: ['旋鈕太多，Pico 的接地腳位排不開。減少旋鈕，或換主控位置。'], R, C };
  // 每條線在主控外圍的軌道：最靠主控的是 0，往外遞增
  const loW = got.filter(q => q[1] < 0).length, hiW = got.filter(q => q[1] > 0).length;
  const plan = got.map(([p, w], i) => { const t = w < 0 ? loW - 1 - i : i - (N - hiW), wrap = w && (lay ? (p.pv < mv / 2 ? -1 : 1) !== w : 1), g = got.filter(q => q[1] === w && (lay ? (q[0].pv < mv / 2 ? -1 : 1) !== w : 1)).length, m = got.filter(q => q[1] === w).length; return { p, w, t, wrap, e: wrap ? t - (m - g) : 0, tgt: w < 0 ? mv0 - 2 - t * P : w > 0 ? mv1 + 2 + t * P : mv0 + p.pv }; });
  const lvl = levels(seq.map(q => q.src), plan.map(q => q.tgt), P), ch = c.u1 + 1, chan = Math.max(0, ...lvl) * P;
  const gap = o.at ? b0.u1 + o.at.x : lie ? (o.gy == null ? -1e9 : (sd === 'top' ? -kt : kb) + o.gy) : o.gx == null ? -1e9 : b0.u1 + o.gx, mu0 = Math.max(ch + chan + 1, gap), push = Math.max(0, mu0 - (lie ? (o.gy == null ? 1e9 : (sd === 'top' ? -kt : kb) + o.gy) : o.gx == null ? 1e9 : b0.u1 + o.gx)) + (o.dio === 'bank' && o.bgx != null ? Math.max(0, bank.dist - Math.min(200, o.bgx + 1)) : 0), mu1 = mu0 + mu, ext = {}, padOf = {};
  seq.forEach((q, i) => {
    const { p, w, wrap, e, t, tgt } = plan[i], j = ch + ((lvl[i] || 1) - 0.5) * P, pu = mu0 + p.pu, pv = mv0 + p.pv, a = [[pu, pv]];
    if (w && !lay) a.push([mu1 + 2 + t * P, pv], [mu1 + 2 + t * P, tgt]);
    else if (w && !wrap) a.push([pu, tgt]);
    else if (w) { const far = w < 0 ? mv1 + 2 + e * P : mv0 - 2 - e * P; a.push([pu, far], [mu1 + 2 + e * P, far], [mu1 + 2 + e * P, tgt]); }
    a.push([j, tgt], [j, q.src]); if (q.fu != null) a.push([q.fu, q.src], [q.fu, q.v]); else if (face[q.side] !== 'near') a.push([q.u, q.src]);
    ext[q.id] = a.map(z => bk(...z)); padOf[q.id] = p;
  });
  // 板框：線離板邊 INSET；主控的 USB 端和尾端可以貼到板邊 1 mm
  const mr = { u0: mu0 - (dF[0] ? 1 : INSET), u1: mu1 + (dF[0] ? 1 : INSET), v0: mv0 - (dF[1] ? 1 : INSET), v1: mv1 + (dF[1] ? 1 : INSET) }, ex = Object.values(ext).flat().map(q => fw(...q));
  const over = lie ? 0 : Math.max(-1e9, ...ex.filter(q => q[0] > mu0 - 0.01).map(q => q[1])) + LOWW - floor; if (over > 0.01 && (o.lift || 0) < 90) return route(src0, { ...o0, lift: (o.lift || 0) + over }); // 繞過主控的線會超出下緣，主控往上讓
  const own = { far: b0.u0 - Math.min(b0.u0 - INSET - 1, c.u0 - INSET, mr.u0, ...ex.map(q => q[0] - INSET)), near: Math.max(b0.u1 + INSET + 1, c.u1 + INSET, mr.u1, ...ex.map(q => q[0] + INSET)) - b0.u1, lo: b0.v0 - Math.min(free.lo, mr.v0, ...ex.map(q => q[1] - INSET)), hi: Math.max(free.hi, mr.v1, ...ex.map(q => q[1] + INSET)) - b0.v1 };
  if (lie) own.far = low - kh; else own.hi = low - kh; // 下緣固定
  const geo = { ...own, low, up: !!o.lift || mv0 < mvA, x: mu0 - b0.u1, y: mv0 - b0.v0, bl: bank.dist || 0, fl: o.at || (lie ? o.gx : o.gy) != null || !dF[1] ? 0 : pos < 0.5 ? -1 : 1 }, M4 = o.pad ? Object.fromEntries(Object.keys(own).map(k => [k, Math.max(own[k], o.pad[k])])) : own, even = !!o.even && lie && Math.abs((bk(mu0, mv0)[0] + bk(mu1, mv1)[0]) / 2 - kw / 2) < 0.06; // 左右對稱：較小的那一半在四周補到一樣大
  if (even) M4[face.l] = M4[face.r] = Math.max(M4[face.l], M4[face.r]); // 一體式、主控置中：左右留一樣寬
  const ox2 = M4[face.l], oy = M4[face.t], W = ox2 + kw + M4[face.r], H = oy + kh + M4[face.b], [cx0, cy0] = bk(mu0, mv0), [cx1, cy1] = bk(mu1, mv1), mx = Math.min(cx0, cx1) + ox2, my = Math.min(cy0, cy1) + oy;
  for (const k of all) { k.X += ox2; k.Y += oy; }
  for (const l of lines) for (const p of l.pts) { p.x += ox2; p.y0 += oy; if (p.y1) p.y1 += oy; }
  const mcu = { gx: lie ? mx + mw / 2 - ox2 - kw / 2 : sd === 'left' ? ox2 - mx - mw : mx - ox2 - kw, gy: sd === 'top' ? oy + kt - my - mh : sd === 'bottom' ? my - oy - kb : my - oy - kt, x: mx, y: my, w: mw, h: mh, usb: o0.usb, side: o0.side, name: B.name, pads: [] };
  for (const p of pads) mcu.pads.push({ g: p.g, pin: p.pin, x: mx + p.at[0], y: my + p.at[1], in: p.in, use: p.g !== null ? reserved.get(p.g) || null : (o.serial && B.link && B.link[p.pin]) || null });

  const nets = [], joints = [], diodes = [], sh = q => [q[0] + ox2, q[1] + oy, ...q.slice(2)];
  const add = (id, kind, ks, tail) => {
    const p = padOf[id], x = mx + p.at[0], y = my + p.at[1];
    joints.push({ net: id, x, y, mcu: 1 });
    const n = { id, kind, hi: vert ? kind !== 'col' : kind !== 'row', gp: p.g === null ? undefined : p.g, pin: p.pin, keys: ks, raw: [...ext[id].map(sh), ...tail] };
    n.pts = round(n.raw, o.round);
    n.len = len(n.pts); nets.push(n);
  };
  for (const l of lines) {
    const p = [], ks = [];
    if (l.up != null) p.push([l.pts[0].x, l.up + oy]);
    l.pts.forEach((q, i) => {
      p.push([q.x, q.y0]);
      if (q.e) {
        const at = v => [q.e.X + v[0], q.e.Y + v[1]], j = v => { const t = at(v); joints.push({ net: l.id, x: t[0], y: t[1], key: q.e, t: l.p }); };
        ks.push(q.e);
        if (l.p === 'SW') { p.push([q.x, q.e.Y + 4.5], [...at(EN.SW), 0]); j(EN.SW); }
        else if (l.p === 'G') { p.push(at(EN.G), at([0, 4.5]), at(EN.G2)); j(EN.G); j(EN.G2); } // 接地線沿本體底部接到按壓開關
        else { p.push(at(EN[l.p])); j(EN[l.p]); }
        return;
      }
      if (q.k) { ks.push(q.k); joints.push({ net: l.id, x: q.x, y: q.k.Y + pA[1], key: q.k, pin: 'A' }); }
      p.push([q.x, i === l.pts.length - 1 ? q.k.Y + pA[1] : q.y1]);
    });
    add(l.id, l.kind, ks, p); if (l.e) Object.assign(nets[nets.length - 1], { p: l.p, n: l.e.n });
  }
  const single = (q, cat, pin) => { // 單鍵線與它的二極體
    const id = `D${q.ri}-${q.j + 1}`, a = sh(q.a), c = sh(q.c), raw = q.path.map(sh), pts = round(raw, o.round);
    joints.push({ net: id, x: q.k.X + pin[0], y: q.k.Y + pin[1], key: q.k, pin: vert ? 'A' : 'B' }, { net: id, x: a[0], y: a[1], key: q.k }, { net: cat, x: c[0], y: c[1], key: q.k });
    diodes.push({ id, key: q.k, pts: [a, c] });
    nets.push({ id, kind: 'key', hi: false, keys: [q.k], raw, pts, len: len(pts) });
  };
  if (vert) {
    for (let c = 0; c < C; c++) { const y = bank.keys[0].c[1]; for (const q of bank.keys.filter(q => q.ri === c)) single(q, 'C' + c, pA); add('C' + c, 'col', rows.flat().filter(k => k.col === c).sort((a, b) => a.Y - b.Y), [sh([bank.exit[c], y, 0]), ...(Math.abs(bank.exit[c] - bank.end[c]) > 0.01 ? [sh([bank.end[c], y])] : [])]); }
    rows.forEach((r, i) => { for (const k of r) joints.push({ net: 'R' + i, x: k.X + pB[0], y: k.Y + pB[1], key: k, pin: 'B' }); add('R' + i, 'row', ports.find(p => p.id === 'R' + i).side === 'l' ? [...r] : [...r].reverse(), bank.rows[i].map(sh)); });
  } else rows.forEach((r, i) => {
    let b;
    if (o.dio === 'bank') { b = [sh([bank.x, bank.exit[i], 0]), sh([bank.x, bank.end[i]])]; for (const q of bank.keys.filter(q => q.ri === i)) single(q, 'R' + i, pB); }
    else {
      let it = [...bands[bandOf[i]].items]; if (outLeft) while (isEnc(it[it.length - 1])) it.pop(); else while (isEnc(it[0])) it.shift();
      const xOf = k => k.X + (isEnc(k) ? 0 : DK);
      b = [[xOf(it[0]), it[0].Y + it[0].flat]];
      it.forEach((k, j) => { const n = it[j + 1]; if (n) b.push([k.X + k.hw, k.Y + k.flat], [Math.max(n.X - n.hw, k.X + k.hw), n.Y + n.flat]); });
      const z = it[it.length - 1]; b.push([xOf(z), z.Y + z.flat]);
      if (!outLeft) b.reverse(); const up = ports.find(p => p.id === 'R' + i).up; if (up) b.unshift(...up);
      r.forEach(k => {
        joints.push({ net: 'R' + i, x: k.X + DK, y: k.Y + k.flat, key: k }, { net: 'D' + k.id, x: k.X + pB[0], y: k.Y + pB[1], key: k, pin: 'B' });
        diodes.push({ key: k, pts: [[k.X + pB[0], k.Y + pB[1]], [k.X + DK, k.Y - 0.2], [k.X + DK, k.Y + k.flat]] });
      });
    }
    add('R' + i, 'row', outLeft ? [...r] : [...r].reverse(), b);
  });

  // 定位板
  const cut = [{ t: 'rect', x: 0, y: 0, w: W, h: H, r: 3 }], g = SW.hole - 2 * o.kerf;
  for (const k of all) {
    if (isEnc(k)) { cut.push({ t: 'circle', x: k.X, y: k.Y, r: EN.hole - o.kerf }); continue; }
    if (k.a) { cut.push({ t: 'poly', hole: true, x: k.X, y: k.Y, a: k.a, ring: sqRing(k.X, k.Y, g, g, k.a) }); continue; }
    cut.push({ t: 'rect', x: k.X - g / 2, y: k.Y - g / 2, w: g, h: g, r: 0.3 });
    if (k.s) for (const q of [-1, 1]) { const a = 6.75 - 2 * o.kerf, b = 14 - 2 * o.kerf; cut.push({ t: 'rect', x: k.X + q * k.s - a / 2, y: k.Y - 6 + o.kerf, w: a, h: b, r: 0.5 }); }
  }
  const e = 3.5, hs = [[e, e], [W - e, e], [e, H - e], [W - e, H - e]], offM = (x, y) => Math.hypot(Math.max(mx - x, x - mx - mw, 0), Math.max(my - y, y - my - mh, 0));
  // 中間的螺絲孔對準最近的鍵間分界線，3D 列印的肋條才會直接接到螺絲孔。左右對稱時右半沿用左半的位置（o.mids，相對於按鍵區左緣）
  const mc = mx + mw / 2, midX = (r, c) => { const s = [...r].sort((a, b) => a.X - b.X), l = s.slice(1).map((k, i) => (s[i].X + s[i].w * U / 2 + k.X - k.w * U / 2) / 2).filter(x => Math.abs(x - c) < 11); return l.length ? l.reduce((a, b) => { const d = Math.abs(b - c) - Math.abs(a - c); return d < -0.01 || (d < 0.01 && Math.abs(b - mc) > Math.abs(a - mc)) ? b : a; }) : c; };
  const at = W > 280 ? [W / 3, W * 2 / 3] : W > 170 ? [W / 2] : [], mids = o.mids ? o.mids.map(([v, r]) => [ox2 + (mir ? kw - v : v), r]) : at.flatMap(c => [[midX(rows[R - 1], c), 1], [midX(rows[0], c), 0]]); // [x, 1 下緣 / 0 上緣]，寬過 280 mm 上下各兩個
  const tall = o.sides ?? (H > 135 ? 1 : 0); if (tall) hs.push([e, H / 2], [W - e, H / 2]); // 高過 135 mm，左右也各加一個
  for (const [x, r] of mids) if (offM(x, r ? H - e : e) > 4.9) hs.push([x, r ? H - e : e]);
  for (let i = hs.length - 1; i > 3; i--) if (offM(...hs[i]) < 4.9 || (!o.box && nets.some(n => n.pts.some((q, j) => j && ptSeg(hs[i], n.pts[j - 1], q) < 2.2 + o.d / 2)))) hs.splice(i, 1); // 有線靠近中間的螺絲孔就不開那個孔
  for (const h of hs) cut.push({ t: 'circle', x: h[0], y: h[1], r: 1.1 - o.kerf, screw: true });
  for (const [a, b] of B.holes) { const [x, y] = spin(a, b); cut.push({ t: 'circle', x: mx + x, y: my + y, r: 1.1 - o.kerf, pico: true }); }
  let box = null;
  if (o.dio === 'bank') { const q = diodes.flatMap(d => d.pts), xs = q.map(v => v[0]), ys = q.map(v => v[1]), px = vert ? 1.5 : 1, py = vert ? 1 : 1.5, x = Math.min(...xs) - px, y = Math.min(...ys) - py; box = { x, y, w: Math.max(...xs) + px - x, h: Math.max(...ys) + py - y, side: vert ? o.bs : outLeft ? 'left' : 'right', bx: bank.bx, by: bank.by, gx: bank.dist - 1 }; }
  const out = { errors, v: o.v, push, vert, mir, even, mids: mids.map(([x, r]) => [x - ox2, r]), ball, W, H, R, C, box, round: o.round, keys: rows.flat(), encs, need, rows, nets, joints, diodes, bank: o.dio === 'bank', cut, mcu, avail, d: o.d, P, rose, low: oy + low, block: { x: ox2, y: oy, w: kw, h: kh, top: oy + kt, bot: oy + kb }, geo };
  // 二極體放側邊時，單鍵線要橫著走到那一側。從比較高的鍵下方經過就會把下緣撐寬，這種擺法不給用
  if (o.dio === 'bank' && !vert) { const g = sagOf(out).reduce((a, b) => b[1] > a[1] ? b : a, [null, 0]); if (g[1] > 3) return { errors: [`二極體放在這一側，銅線會從「${g[0].l || '無標籤'}」的下方經過，下緣會變成 ${Math.round(EDGE + g[1])} mm。下緣固定 ${EDGE} mm，請把二極體改放按鍵上方或另一側。`], R, C }; }
  if (mir) { // 翻回實際座標
    const f = x => W - x, pt = q => { q[0] = f(q[0]); };
    for (const k of new Set([...out.keys, ...encs])) { k.X = f(k.X); k.x = -k.x - k.w; k.cx = k.x + k.w / 2; if (k.a) k.a = -k.a; }
    for (const n of nets) { n.raw = n.raw.map(q => [f(q[0]), ...q.slice(1)]); n.pts = n.pts.map(q => [f(q[0]), ...q.slice(1)]); }
    for (const j of joints) j.x = f(j.x);
    for (const d of diodes) d.pts = d.pts.map(q => [f(q[0]), q[1]]);
    for (const c of cut) { c.x = f(c.x) - (c.t === 'rect' ? c.w : 0); if (c.ring) { c.a = -c.a; c.ring = c.ring.map(p => [f(p[0]), p[1]]).reverse(); } }
    mcu.x = f(mcu.x) - mcu.w; for (const q of mcu.pads) { q.x = f(q.x); q.in = [-q.in[0], q.in[1]]; } if (lie) mcu.gx = -mcu.gx;
    if (box) { box.x = f(box.x) - box.w; box.side = fl(box.side); if (vert) box.by = -box.by; }
    out.block.x = f(out.block.x) - kw; out.mids = out.mids.map(([v, r]) => [kw - v, r]);
  }
  out.keys.forEach(unstraight); return out;
}

// ---- 左右對稱 ----
// 找出左半鏡射後和右半最吻合的軸：右半的鍵 x' = axis - (x + w)。hit 是吻合的鍵數，box 是兩半共用的外框
function mirrorFit(L, R) {
  if (!L.length || !R.length) return { axis: 0, hit: 0, same: false, box: [{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }] };
  const near = (a, b) => Math.abs(a - b) < 0.011, tally = c => L.filter(a => R.some(b => isEnc(a) === isEnc(b) && near(a.w, b.w) && near(a.y, b.y) && near(c - a.x - a.w, b.x) && (!a.a && !b.a || near(angOf((a.a || 0) + (b.a || 0)) % (a.w === 1 ? 90 : 180), 0)))).length;
  const span = (ks, f) => [Math.min(...ks.map(k => f(k)[0])), Math.max(...ks.map(k => f(k)[1]))], own = k => { const q = spanOf(k); return [q[0], q[2]]; }, l = span(L, own), r = span(R, own);
  let best = null;
  for (const c of new Set([l[1] + r[0], l[0] + r[1], ...L.flatMap(a => R.map(b => r3(a.x + a.w + b.x)))])) {
    const hit = tally(c), lo = Math.min(l[0], c - r[1]), hi = Math.max(l[1], c - r[0]); if (!best || hit > best.hit || (hit === best.hit && hi - lo < best.w - 1e-6)) best = { axis: c, hit, x: lo, w: hi - lo };
  }
  const y = Math.min(...[...L, ...R].map(k => spanOf(k)[1])), h = Math.max(...[...L, ...R].map(k => spanOf(k)[3])) - y;
  return { axis: best.axis, hit: best.hit, same: best.hit === L.length && best.hit === R.length, box: [{ x: best.x, y, w: best.w, h }, { x: best.axis - best.x - best.w, y, w: best.w, h }] };
}
// 右半的擺放設定是左半的鏡射
const mirrorPos = c => { const s = { left: 'right', right: 'left' }, f = v => s[v] || v, o = { ...c, side: f(c.side), usb: f(c.usb) }; if (c.bs) o.bs = f(c.bs); if (c.side === 'top' || c.side === 'bottom') { o.pos = 1 - (c.pos ?? 0.5); if (c.gx != null) o.gx = -c.gx; } if ((c.bs === 'top' || c.bs === 'bottom') && c.by) o.by = -c.by; return o; };
// 兩半一起算：主控、二極體排、板框取兩半都放得下的位置，直到左右一致
function buildPair(L, R, oL, oR, quick) {
  const p = pairAny(L, R, oL, oR, quick), [a, b] = p; if (!a.errors.length && !b.errors.length && mirrored(a, b)) { a.mate = b; b.mate = a; a.right = false; b.right = true; } return p; // mate：另一半，支撐柱要一起算才會對稱
}
function pairAny(L, R, oL, oR, quick) {
  oL = lifted(oL); oR = lifted(oR);
  const all = plans([...L, ...R], oL), ps = quick === 1 ? all.slice(0, 1) : all, en = [...L, ...R].some(isEnc);
  let first = null;
  for (const v of [{ mir: true, twin: true }, { twin: true }, { mir: true }, {}]) {
    const go = run => p => pairOnce(L, R, { ...oL, twin: v.twin, tight: v.mir, v: p }, { ...oR, ...v, hand: !v.mir, tight: v.mir, v: p }, run), r = shortest(ps, go(route), ms => quick || ms.every(m => check(toPins(m)).ok));
    if (r.pick) return r.pick; if (!first || first.some(m => m.errors.length)) first = r.any;
    if (en && !quick) for (const [a] of r.good) { const ms = go(tune)(a.v); if (ms.every(m => !m.errors.length && check(toPins(m)).ok)) return ms; }
  }
  if (!quick) first.forEach(toPins); return first;
}
function pairOnce(L, R, oL, oR, run) {
  const fit = mirrorFit(L, R), e = {}; let a, b;
  for (let it = 0; it < 8; it++) {
    a = run(L, { ...oL, ...e, box: fit.box[0] }); const flip = m => m.mids && m.mids.map(([v, r]) => [m.block.w - v, r]); b = run(R, { ...oR, ...e, box: fit.box[1], mids: flip(a) }); if (a.errors.length || b.errors.length) return [a, b];
    const p = a.geo, q = b.geo; if (e.floor == null && Math.abs(p.low - q.low) > 1e-6) { e.floor = Math.min(p.low, q.low); continue; } const K = ['far', 'near', 'lo', 'hi'], at = { x: Math.max(p.x, q.x), y: (p.fl > 0 && !p.up && !q.up ? Math.max : Math.min)(p.y, q.y) }, bl = Math.max(p.bl, q.bl), pad = Object.fromEntries(K.map(k => [k, Math.max(p[k], q[k])]));
    if ([...K, 'x', 'y', 'bl'].every(k => Math.abs(p[k] - q[k]) < 1e-6)) return [a, b];
    if (e.at && Math.abs(at.x - p.x) + Math.abs(at.x - q.x) + Math.abs(at.y - p.y) + Math.abs(at.y - q.y) + Math.abs(bl - p.bl) + Math.abs(bl - q.bl) < 1e-6) { // 位置已一致，只剩板框要補齊
      a = run(L, { ...oL, ...e, box: fit.box[0], pad: { ...pad } }); b = run(R, { ...oR, ...e, box: fit.box[1], pad: { ...pad }, mids: flip(a) }); return [a, b];
    }
    e.at = at; e.bl = bl;
  }
  return [a, b];
}
// 兩塊板是否真的左右對稱（外框、主控、二極體排、所有孔位）；keys 為 false 時不比較軸孔
function mirrored(a, b, keys = true) {
  const near = (p, q) => Math.abs(p - q) < 0.005; if (!near(a.W, b.W) || !near(a.H, b.H)) return false;
  const fl = r => a.W - r.x - (r.w || 0), box = (p, q) => (!p && !q) || (p && q && near(fl(p), q.x) && near(p.y, q.y) && near(p.w, q.w) && near(p.h, q.h));
  const pick = m => m.cut.filter(c => keys || (c.t === 'circle' && c.r < 2)), A = pick(a), B = pick(b);
  return box(a.mcu, b.mcu) && (!keys || box(a.box, b.box)) && A.length === B.length && A.every(p => B.some(q => q.t === p.t && near(fl(p), q.x) && near(p.y, q.y) && near(p.r || 0, q.r || 0) && near(p.w || 0, q.w || 0) && (p.t !== 'poly' || near(angOf(p.a + q.a) % 90, 0))));
}

function segHit(a, b, c, d) {
  const x = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  if (Math.abs(x) < 1e-9) return null;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / x, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / x;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] : null;
}
function ptSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
// ---- 手動走線 ----
// 一條線的節點：焊點固定（f），其餘是可以移動的轉折點
function nodes(m, n) {
  if (n.ns) return n.ns.map(q => ({ ...q }));
  let p = n.raw.map(q => ({ x: q[0], y: q[1], ...(q[2] === 0 ? { r: 0 } : {}) }));
  p = p.filter((q, i) => !i || Math.hypot(q.x - p[i - 1].x, q.y - p[i - 1].y) > 0.02);
  for (const j of m.joints) if (j.net === n.id) {
    const hit = p.find(q => Math.hypot(q.x - j.x, q.y - j.y) < 0.03); if (hit) { hit.f = 1; continue; }
    let bi = 1, bd = Infinity;
    for (let i = 1; i < p.length; i++) { const d = ptSeg([j.x, j.y], [p[i - 1].x, p[i - 1].y], [p[i].x, p[i].y]); if (d < bd - 1e-6) { bd = d; bi = i; } }
    p.splice(bi, 0, { x: j.x, y: j.y, f: 1 });
  }
  return p.filter((q, i) => q.f || !i || i === p.length - 1 || ptSeg([q.x, q.y], [p[i - 1].x, p[i - 1].y], [p[i + 1].x, p[i + 1].y]) > 0.02);
}
function setWire(m, n, ns, r) {
  if (!n.auto) n.auto = n.pts;
  n.ns = ns; n.r = r; n.pts = round(ns.map(q => [q.x, q.y, q.f ? 0 : r ?? q.r ?? m.round]), Math.max(0.01, r ?? m.round)); n.len = len(n.pts);
}
// 存檔格式：位置都相對於第一個焊點。焊點之間的相對位置變了，這筆手動走線就先停用，移回去會自動恢復
function packWire(ns, r) {
  const o = ns.find(q => q.f); return { r, p: ns.map(q => [r3(q.x - o.x), r3(q.y - o.y), q.f ? 1 : 0, ...(q.r === 0 ? [0] : [])]) };
}
function applyWires(m, wires, h) {
  m.paused = 0;
  for (const key in wires || {}) {
    if (!key.startsWith(h + '|')) continue;
    const n = m.nets.find(q => q.id === key.slice(2)), e = wires[key], fx = n && nodes(m, n).filter(q => q.f), ex = e.p.filter(q => q[2]);
    if (!n || fx.length !== ex.length || fx.some((q, i) => Math.hypot(q.x - fx[0].x - ex[i][0], q.y - fx[0].y - ex[i][1]) > 0.03)) { m.paused++; continue; }
    let i = 0; setWire(m, n, e.p.map(q => q[2] ? { ...fx[i++] } : { x: fx[0].x + q[0], y: fx[0].y + q[1], ...(q[3] === 0 ? { r: 0 } : {}) }), e.r ?? undefined);
  }
}
// 手動線的安全檢查：每個問題回傳位置與說明。自動走法本來就有的情況（例如線跨過旋鈕本體）不算
function faults(m, only) {
  const out = [], need = m.d / 2 + 0.7, gapNeed = m.d + 0.2, nameOf = id => { const n = m.nets.find(q => q.id === id); return n ? netName(n) : '鍵旁二極體'; };
  const near = (pts, x, y, lim = 5) => { let b = Infinity; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i]; if ((p[0] < q[0] ? p[0] : q[0]) - x > lim || x - (p[0] > q[0] ? p[0] : q[0]) > lim || (p[1] < q[1] ? p[1] : q[1]) - y > lim || y - (p[1] > q[1] ? p[1] : q[1]) > lim) continue; const d = ptSeg([x, y], p, q); if (d < b) b = d; } return b; }; // 只需要知道 lim 以內的距離
  const inBox = (pts, x0, y0, x1, y1) => { let hit = null; walk(pts, 0.5, (x, y) => { if (!hit && x > x0 && x < x1 && y > y0 && y < y1) hit = [x, y]; }); return hit; };
  const put = (n, x, y, t) => out.push({ net: n.id, x, y, t });
  for (const n of m.nets) {
    if (!n.auto || (only && n.id !== only)) continue;
    for (const o of m.nets) {
      if (o === n || (!only && o.auto && m.nets.indexOf(o) < m.nets.indexOf(n) && o.hi === n.hi)) continue;
      let worst = null, cross = null, bad = null;
      for (let i = 1; i < n.pts.length; i++) for (let j = 1; j < o.pts.length; j++) {
        const a = n.pts[i - 1], b = n.pts[i], c = o.pts[j - 1], d = o.pts[j], M = 1.8;
        if (Math.min(a[0], b[0]) - Math.max(c[0], d[0]) > M || Math.min(c[0], d[0]) - Math.max(a[0], b[0]) > M || Math.min(a[1], b[1]) - Math.max(c[1], d[1]) > M || Math.min(c[1], d[1]) - Math.max(a[1], b[1]) > M) continue;
        const h = segHit(a, b, c, d);
        if (n.hi === o.hi) {
          if (h) cross = cross || h;
          for (const [q, s, t] of [[a, c, d], [b, c, d], [c, a, b], [d, a, b]]) { const v = ptSeg(q, s, t); if (v < gapNeed - 1e-6 && (!worst || v < worst[0])) worst = [v, q[0], q[1]]; }
        } else if (h) for (const t of m.joints) { const v = Math.hypot(t.x - h[0], t.y - h[1]); if (v < 2 && (!bad || v < bad[0])) bad = [v, h[0], h[1]]; }
      }
      if (cross) put(n, cross[0], cross[1], `和 ${netName(o)} 在同一層交叉`);
      else if (worst) put(n, worst[1], worst[2], `和 ${netName(o)} 只隔 ${worst[0].toFixed(1)} mm（中心距要 ${gapNeed.toFixed(1)}）`);
      if (bad) put(n, bad[1], bad[2], `和 ${netName(o)} 的交叉點離焊點只有 ${bad[0].toFixed(1)} mm（要 2.0）`);
      if (n.hi !== o.hi) { // 上下層疊在一起平行走
        const stack = (pts, t = 0.7, c = 4) => { let run = 0, at = null; walk(pts, 1, (x, y) => { if (at) return; if (near(o.pts, x, y, m.d) < m.d * t) { if (++run > c) at = [x, y]; } else run = 0; }); return at; };
        const at = stack(n.pts); if (at && !stack(n.auto, 1, 2)) put(n, at[0], at[1], `和另一層的 ${netName(o)} 疊在一起平行走`);
      }
    }
    for (const t of m.joints) if (t.net !== n.id && near(n.pts, t.x, t.y) < need - 1e-6) put(n, t.x, t.y, `離 ${nameOf(t.net)} 的焊點太近`);
    const obs = (dist, x, y, t) => { if (near(n.pts, x, y) < dist && !(near(n.auto, x, y) < dist)) put(n, x, y, t); };
    for (const p of m.mcu.pads) if (!m.joints.some(t => Math.hypot(t.x - p.x, t.y - p.y) < 0.1)) obs(need, p.x, p.y, '壓到主控沒用到的焊盤');
    for (const k of m.keys) {
      obs(SW.post + m.d / 2, k.X, k.Y, `壓到「${k.l || '無標籤'}」軸體的中央柱`);
      if (k.s) for (const q of [-1, 1]) { const b = [k.X + q * k.s - 3.4 - m.d / 2, k.Y - 6 - m.d / 2, k.X + q * k.s + 3.4 + m.d / 2, k.Y + 8 + m.d / 2], h = inBox(n.pts, ...b); if (h && !inBox(n.auto, ...b)) put(n, h[0], h[1], `壓到「${k.l || '無標籤'}」的衛星軸`); }
    }
    for (const k of m.encs) { const b = [k.X - 6 - m.d / 2, k.Y - 6 - m.d / 2, k.X + 6 + m.d / 2, k.Y + 6 + m.d / 2], h = inBox(n.pts, ...b); if (h && !inBox(n.auto, ...b)) put(n, h[0], h[1], '壓到旋鈕本體'); }
    for (const c of m.cut) if (c.t === 'circle' && c.r < 2 && !(c.screw && m.form)) obs((c.screw ? 3.6 : 2.2) + m.d / 2, c.x, c.y, '離螺絲孔太近');
    for (const d of m.diodes) { if (d.id === n.id || (n.kind === (m.vert ? 'col' : 'row') && (m.vert ? d.key.col : d.key.row) === +n.id.slice(1))) continue; let h = null; for (let i = 1; i < n.pts.length && !h; i++) for (let j = 1; j < d.pts.length && !h; j++) h = segHit(n.pts[i - 1], n.pts[i], d.pts[j - 1], d.pts[j]); if (h && !n.auto.some((q, i) => i && d.pts.some((_, j) => j && segHit(n.auto[i - 1], q, d.pts[j - 1], d.pts[j])))) put(n, h[0], h[1], `跨過「${d.key.l || '無標籤'}」的二極體`); }
    const lim = m.d / 2 + 3.5, o = n.pts.find(q => q[0] < lim || q[1] < lim || q[0] > m.W - lim || q[1] > m.H - lim); if (o && !n.auto.some(q => q[0] < lim || q[1] < lim || q[0] > m.W - lim || q[1] > m.H - lim)) put(n, o[0], o[1], '太靠近板邊');
    const u = n.pts.find(q => q[1] > m.low - LOWW + 0.05); if (u) put(n, u[0], u[1], '超出下緣');
  }
  return out;
}
// 沿線每隔 st mm 取一點
function walk(pts, st, fn) { let left = 0; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = left; for (; t <= L; t += st) fn(a[0] + (b[0] - a[0]) * t / (L || 1), a[1] + (b[1] - a[1]) * t / (L || 1)); left = t - L; } }

function check(m) {
  // 所有線段放進 4 mm 的方格，只比對同一格或鄰格的線段
  const G = 4, segs = [], grid = new Map(), id = (x, y) => (x + 500) * 4096 + y + 500, needGap = m.d + 0.2; let same = 0, minJ = Infinity, minX = Infinity, gap = Infinity; const cross = [];
  m.nets.forEach((n, i) => { for (let p = 1; p < n.pts.length; p++) { const a = n.pts[p - 1], b = n.pts[p], s = { i, hi: n.hi, a, b, k: segs.length, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) }; segs.push(s); } });
  const cells = (s, e, fn) => { const x1 = Math.floor((s.x1 + e) / G), y1 = Math.floor((s.y1 + e) / G); for (let x = Math.floor((s.x0 - e) / G); x <= x1; x++) for (let y = Math.floor((s.y0 - e) / G); y <= y1; y++) fn(id(x, y)); };
  const seen = new Int32Array(segs.length).fill(-1), R = 2;
  for (const s of segs) {
    cells(s, R, c => { const l = grid.get(c); if (l) for (const t of l) {
      if (t.i === s.i || seen[t.k] === s.k) continue; seen[t.k] = s.k; const sm = t.hi === s.hi, lim = sm ? Math.min(gap, R) : 0.01;
      if (s.x0 - t.x1 > lim || t.x0 - s.x1 > lim || s.y0 - t.y1 > lim || t.y0 - s.y1 > lim) continue;
      const h = segHit(s.a, s.b, t.a, t.b);
      if (sm) { gap = Math.min(gap, ptSeg(s.b, t.a, t.b), ptSeg(s.a, t.a, t.b), ptSeg(t.b, s.a, s.b), ptSeg(t.a, s.a, s.b)); if (h) same++; }
      else if (h) { const i = Math.min(s.i, t.i), j = Math.max(s.i, t.i); if (!cross.some(c => c.i === i && c.j === j && Math.hypot(c.h[0] - h[0], c.h[1] - h[1]) < 0.01)) cross.push({ i, j, h }); }
    } });
    cells(s, 0, c => { const l = grid.get(c); if (l) l.push(s); else grid.set(c, [s]); });
  }
  const jid = new Map(m.nets.map((n, i) => [n.id, i]));
  for (const t of m.joints) { const ti = jid.has(t.net) ? jid.get(t.net) : -1, d = new Set(); cells({ x0: t.x, x1: t.x, y0: t.y, y1: t.y }, 3, c => { const l = grid.get(c); if (l) for (const s of l) if (s.i !== ti && !d.has(s)) { d.add(s); minJ = Math.min(minJ, ptSeg([t.x, t.y], s.a, s.b)); } }); }
  for (const c of cross) for (const t of m.joints) minX = Math.min(minX, Math.hypot(t.x - c.h[0], t.y - c.h[1]));
  const uniq = new Set(m.keys.map(k => k.row + ',' + k.col)).size === m.keys.length;
  const need = m.d / 2 + 0.7; // 線邊到他線焊點中心至少 0.7；同層線邊距至少 0.2
  const man = faults(m), dip = m.low == null ? 0 : Math.max(0, ...m.nets.map(n => Math.max(...n.pts.map(q => q[1])))) + LOWW - m.low; // dip：銅線超出下緣多少
  return { same, dip, cross: cross.length, minJ, minX, gap, uniq, need, needGap, man, ok: !man.length && !m.stuck && dip < 0.05 && !same && uniq && minJ >= need && minX >= 2 && gap >= needGap };
}

// ---- 匯出 ----
function dxf(shapes) {
  const L = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER'];
  const layers = [...new Set(shapes.map(s => s.layer))];
  L.push('70', layers.length);
  layers.forEach((n, i) => L.push('0', 'LAYER', '2', n, '70', 0, '62', [7, 1, 5, 3, 8][i % 5], '6', 'CONTINUOUS'));
  L.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const poly = (layer, v, closed) => {
    L.push('0', 'POLYLINE', '8', layer, '66', 1, '10', 0, '20', 0, '30', 0, '70', closed ? 1 : 0);
    for (const [x, y, b] of v) { L.push('0', 'VERTEX', '8', layer, '10', r3(x), '20', r3(-y), '30', 0); if (b) L.push('42', b); }
    L.push('0', 'SEQEND', '8', layer);
  };
  for (const s of shapes) {
    if (s.t === 'circle') L.push('0', 'CIRCLE', '8', s.layer, '10', r3(s.x), '20', r3(-s.y), '30', 0, '40', r3(s.r));
    else if (s.t === 'line') poly(s.layer, s.pts, false);
    else if (s.t === 'poly') poly(s.layer, s.ring, true);
    else {
      const { x, y, w, h, r } = s, b = -0.414214; // y 反轉後為順時針，90 度圓角
      poly(s.layer, [[x + r, y], [x + w - r, y, b], [x + w, y + r], [x + w, y + h - r, b], [x + w - r, y + h], [x + r, y + h, b], [x, y + h - r], [x, y + r, b]], true);
    }
  }
  L.push('0', 'ENDSEC', '0', 'EOF');
  return L.join('\r\n') + '\r\n';
}
const plateDxf = m => dxf(laserCut(m).map(c => ({ ...c, layer: 'CUT' })));
function wireDxf(m) { // 背面視角（鏡像），與焊接時看到的方向一致
  const f = x => m.W - x, s = [m.form ? { t: 'poly', ring: m.form.ring.map(p => [f(p[0]), p[1]]), layer: 'OUTLINE' } : { t: 'rect', x: 0, y: 0, w: m.W, h: m.H, r: 3, layer: 'OUTLINE' }];
  for (const n of m.nets) s.push({ t: 'line', layer: { row: 'ROW', col: 'COL', key: 'KEY', enc: 'ENCODER' }[n.kind], pts: n.pts.map(p => [f(p[0]), p[1]]) });
  for (const d of m.diodes) s.push({ t: 'line', layer: 'DIODE', pts: d.pts.map(p => [f(p[0]), p[1]]) });
  for (const j of m.joints) s.push({ t: 'circle', layer: 'JOINT', x: f(j.x), y: j.y, r: 0.6 });
  for (const n of m.lw || []) { const e = n.pts[n.pts.length - 1]; s.push({ t: 'line', layer: 'LINK', pts: n.pts.map(p => [f(p[0]), p[1]]) }, { t: 'circle', layer: 'JOINT', x: f(e[0]), y: e[1], r: 0.6 }); }
  return dxf(s);
}
const rank = (m, n) => (m.vert ? { key: 0, col: 1, row: 2, enc: 3 } : { key: 0, row: 1, col: 2, enc: 3 })[n.kind], KIND = { key: '單鍵線', row: '列線', col: '欄線', enc: '旋鈕線', link: '接口線' };
const EP = { SW: '按壓', A: 'A 相', B: 'B 相', G: '接地' }, netName = n => n.kind === 'enc' ? `旋鈕${n.n} ${EP[n.p]}` : n.kind === 'link' ? '接口 ' + n.id : n.id, netTo = n => n.kind === 'key' ? '二極體陽極' : n.p === 'G' ? 'GND' : 'GP' + n.gp;
const ordered = m => m.nets.map((n, i) => i).sort((a, b) => rank(m, m.nets[a]) - rank(m, m.nets[b]) || a - b);

const KC = { '`': 'GRV', '-': 'MINS', '=': 'EQL', '[': 'LBRC', ']': 'RBRC', '\\': 'BSLS', ';': 'SCLN', "'": 'QUOT', ',': 'COMM', '.': 'DOT', '/': 'SLSH', back: 'BSPC', enter: 'ENT', ent: 'ENT', space: 'SPC', sp: 'SPC', tab: 'TAB', caps: 'CAPS', esc: 'ESC', shift: 'LSFT', ctrl: 'LCTL', win: 'LGUI', alt: 'LALT', menu: 'APP', '': 'NO', left: 'LEFT', right: 'RGHT', up: 'UP', down: 'DOWN', del: 'DEL' };
const KCOK = /^[A-Z][A-Z0-9_]*(\([A-Z0-9_(), ]*\))?$/, encCode = v => KCOK.test(v || '') ? v : 'KC_NO';
// ---- 鍵位清單：只列這把鍵盤的韌體真的能用的（沒有燈、沒有喇叭，所以不放燈光、MIDI、巨集） ----
const LAYERS = 4, TR = 'KC_TRNS', NO = 'KC_NO';
const seq = (s, f) => s.split(' ').map(f), P2 = (s, pre = 'KC_') => s.split(' | ').map(t => { const [c, l, d] = t.split('~'); return [/[(_]/.test(c) ? c : pre + c, l, d || l]; });
const CATS = [
  ['abc', '字母與數字', [...seq('Q W E R T Y U I O P A S D F G H J K L Z X C V B N M', c => ['KC_' + c, c, c]), ...seq('1 2 3 4 5 6 7 8 9 0', c => ['KC_' + c, c, c])]],
  ['sym', '符號', [['KC_GRV', '`'], ['KC_MINS', '-'], ['KC_EQL', '='], ['KC_LBRC', '['], ['KC_RBRC', ']'], ['KC_BSLS', '\\'], ['KC_SCLN', ';'], ['KC_QUOT', "'"], ['KC_COMM', ','], ['KC_DOT', '.'], ['KC_SLSH', '/'],
    ['KC_TILD', '~'], ['KC_EXLM', '!'], ['KC_AT', '@'], ['KC_HASH', '#'], ['KC_DLR', '$'], ['KC_PERC', '%'], ['KC_CIRC', '^'], ['KC_AMPR', '&'], ['KC_ASTR', '*'], ['KC_LPRN', '('], ['KC_RPRN', ')'], ['KC_UNDS', '_'], ['KC_PLUS', '+'], ['KC_LCBR', '{'], ['KC_RCBR', '}'], ['KC_PIPE', '|'], ['KC_COLN', ':'], ['KC_DQUO', '"'], ['KC_LABK', '<'], ['KC_RABK', '>'], ['KC_QUES', '?']].map(q => [q[0], q[1], q[1]])],
  ['nav', '編輯與方向', P2('ESC~Esc | TAB~Tab | SPC~Space~空白鍵 | ENT~Enter | BSPC~Back~Backspace，刪前一個字 | DEL~Del~刪後一個字 | INS~Ins | HOME~Home | END~End | PGUP~PgUp | PGDN~PgDn | LEFT~←~方向鍵左 | DOWN~↓~方向鍵下 | UP~↑~方向鍵上 | RGHT~→~方向鍵右 | QK_GESC~Esc `~平常是 Esc，按住 Shift 或 Win 時是 `')],
  ['mod', '修飾鍵', P2('LSFT~Shift~左 Shift | LCTL~Ctrl~左 Ctrl | LALT~Alt~左 Alt | LGUI~Win~左 Win（Mac 是 Command） | RSFT~RShift~右 Shift | RCTL~RCtrl~右 Ctrl | RALT~RAlt~右 Alt | RGUI~RWin~右 Win | CAPS~Caps~大寫鎖定 | APP~Menu~右鍵選單')],
  ['fn', 'F 鍵', Array.from({ length: 24 }, (_, i) => ['KC_F' + (i + 1), 'F' + (i + 1), i < 12 ? 'F' + (i + 1) : 'F' + (i + 1) + '，適合給軟體自訂快捷鍵'])],
  ['num', '數字鍵盤', P2('NUM~Num~數字鎖定 | P7~數7 | P8~數8 | P9~數9 | P4~數4 | P5~數5 | P6~數6 | P1~數1 | P2~數2 | P3~數3 | P0~數0 | PDOT~數. | PPLS~數+ | PMNS~數- | PAST~數* | PSLS~數/ | PENT~數Ent~數字鍵盤 Enter')],
  ['lay', '圖層', [1, 2, 3].flatMap(n => [[`MO(${n})`, `層${n}`, `按住時切到第 ${n} 層，放開就回來`], [`TG(${n})`, `鎖層${n}`, `按一下切到第 ${n} 層，再按一下回來`], [`OSL(${n})`, `次層${n}`, `按一下，只有下一顆鍵用第 ${n} 層`]]).concat([1, 2, 3].flatMap(n => [[`LT(${n},KC_SPC)`, `空白/${n}`, `點一下是空白鍵，按住是第 ${n} 層`], [`LT(${n},KC_ENT)`, `Ent/${n}`, `點一下是 Enter，按住是第 ${n} 層`]]))],
  ['med', '媒體與系統', P2('MUTE~靜音 | VOLD~音量－ | VOLU~音量＋ | MPLY~播放~播放／暫停 | MPRV~上一首 | MNXT~下一首 | MSTP~停止 | BRID~亮度－~螢幕變暗 | BRIU~亮度＋~螢幕變亮 | PSCR~PrtSc~螢幕截圖 | SCRL~ScrLk | PAUS~Pause | CALC~計算機 | MYCM~電腦~我的電腦 | WHOM~首頁~瀏覽器首頁 | WBAK~上頁~瀏覽器上一頁 | WFWD~下頁~瀏覽器下一頁 | WREF~重整~瀏覽器重新整理 | SLEP~睡眠~電腦睡眠 | QK_BOOT~燒錄~讓主控進入燒錄模式，鍵盤會暫停工作')],
  ['mou', '滑鼠', P2('MS_BTN1~左鍵 | MS_BTN2~右鍵 | MS_BTN3~中鍵 | MS_BTN4~側鍵1 | MS_BTN5~側鍵2 | MS_WHLU~滾上~滾輪往上 | MS_WHLD~滾下~滾輪往下 | MS_WHLL~滾左~滾輪往左 | MS_WHLR~滾右~滾輪往右 | MS_UP~鼠↑~游標往上 | MS_DOWN~鼠↓~游標往下 | MS_LEFT~鼠←~游標往左 | MS_RGHT~鼠→~游標往右')],
  ['cut', '快捷鍵', P2('C(KC_C)~複製 | C(KC_X)~剪下 | C(KC_V)~貼上 | C(KC_Z)~復原 | C(KC_Y)~重做 | C(KC_A)~全選 | C(KC_S)~存檔 | C(KC_F)~尋找 | C(KC_MINS)~縮小~Ctrl 和減號 | C(KC_EQL)~放大~Ctrl 和加號 | C(KC_TAB)~下分頁~下一個分頁 | C(S(KC_TAB))~上分頁~上一個分頁 | A(KC_TAB)~換視窗~Alt+Tab | G(KC_L)~鎖定~鎖定 Windows | G(KC_D)~桌面~顯示桌面 | G(S(KC_S))~截圖~Windows 區域截圖')]
];
// 旋鈕成對功能：一次設定左轉和右轉
const PAIRS = [['音量', 'KC_VOLD', 'KC_VOLU'], ['上下捲動', 'MS_WHLU', 'MS_WHLD'], ['左右捲動', 'MS_WHLL', 'MS_WHLR'], ['切歌', 'KC_MPRV', 'KC_MNXT'], ['縮放', 'C(KC_MINS)', 'C(KC_EQL)'], ['螢幕亮度', 'KC_BRID', 'KC_BRIU'], ['復原／重做', 'C(KC_Z)', 'C(KC_Y)'], ['切換分頁', 'C(S(KC_TAB))', 'C(KC_TAB)'], ['左右方向', 'KC_LEFT', 'KC_RGHT'], ['上下方向', 'KC_UP', 'KC_DOWN'], ['上下翻頁', 'KC_PGUP', 'KC_PGDN']];
const CODE = Object.fromEntries(CATS.flatMap(c => c[2].map(k => [k[0], k])));
const lab = c => c === NO ? '' : c === TR ? '▽' : CODE[c] ? CODE[c][1] : c.replace(/^KC_/, '');
// 每顆鍵存 4 層：c 是按下，旋鈕另有 tl（左轉）、tr（右轉）。舊資料只有鍵名，由鍵名換算第 0 層
const codeOf = (k, L = 0, s = 'c') => (k[s] && k[s][L]) || (L ? TR : isEnc(k) ? encCode({ c: k.press, tl: k.ccw, tr: k.cw }[s]) : kc(k.l));
const kc = l => { const t = String(l || '').trim().toLowerCase(); const y = { lo: 'MO(1)', hi: 'MO(2)', fn: 'MO(3)' }[t]; return y ? y : /^[a-z0-9]$/.test(t) ? 'KC_' + t.toUpperCase() : KC[t] ? 'KC_' + KC[t] : 'KC_NO'; };
// ms：一體為 [m]，分離為 [左, 右]；右半的列號接在左半之後，兩半列數與欄數必須相同，不足的補 null
// 二極體放按鍵上下方時（m.vert），陰極串在欄線上，電流由列線流向欄線：韌體裡的列與欄對調，二極體方向一樣寫 COL2ROW，旋鈕按壓才讀得到
const mat = (m, k) => m.vert ? [k.col, k.row] : [k.row, k.col];
function firmware(ms, name, opt) {
  const R = Math.max(...ms.map(m => m.vert ? m.C : m.R)), C = Math.max(...ms.map(m => m.vert ? m.R : m.C)), split = ms.length > 1, B = BOARDS[opt.board];
  const pins = (m, kind, n) => Array.from({ length: n }, (_, i) => { const q = m.nets.find(t => t.id === ((kind === 'row') !== !!m.vert ? 'R' : 'C') + i); return q ? 'GP' + q.gp : null; });
  const ePin = (m, n, p) => { const q = m.nets.find(t => t.id === `E${n}${p}`); return q ? 'GP' + q.gp : null; };
  const colPins = m => [...pins(m, 'col', C), ...Array.from({ length: Math.max(...ms.map(t => t.encs.length)) }, (_, i) => ePin(m, i + 1, 'SW'))];
  const rotary = m => m.encs.map(e => ({ pin_a: ePin(m, e.n, 'A'), pin_b: ePin(m, e.n, 'B') }));
  const all = ms.flatMap((m, h) => m.keys.map(k => { const [r, c] = mat(m, k); return { k, r: r + h * R, c, o: [h, k.row, k.col] }; }));
    // 旋鈕按壓：一端接自己的 GPIO（當成多出來的一欄），另一端接地。按下時每一列都讀到，只有第一列的位置有對應功能
  const E = Math.max(...ms.map(m => m.encs.length)), encs = ms.flatMap((m, h) => m.encs.map(e => ({ e, h })));
  for (const { e, h } of encs) all.push({ k: e, r: h * R, c: C + e.n - 1, o: [h, 0, 1000 + e.n] });
  all.sort((a, b) => a.o[0] - b.o[0] || a.o[1] - b.o[1] || a.o[2] - b.o[2]);
  if (split) { const of = i => all.filter(a => a.o[0] === i).map(a => a.k), dx = apart(of(0), of(1)); if (dx) for (const a of all) if (a.o[0]) a.k = { ...a.k, x: a.k.x + dx }; }
  const sp = all.map(a => spanOf(a.k)), mx = Math.min(...sp.map(a => a[0]), ...all.map(a => a.k.x)), my = Math.min(...sp.map(a => a[1]), ...all.map(a => a.k.y));
  const layout = all.map(({ k, r, c }) => { const e = { label: /^[\x20-\x7e]*$/.test(k.l || '') ? k.l || '' : codeOf(k), matrix: [r, c], x: r3(k.x - mx), y: r3(k.y - my) }; if (k.w !== 1) e.w = k.w; if (angOf(k.a)) Object.assign(e, { r: angOf(k.a), rx: r3(k.x - mx + k.w / 2), ry: r3(k.y - my + 0.5) }); return e; });
  const j = { keyboard_name: name, manufacturer: 'handwired', maintainer: 'qmk', url: 'https://qmk.fm', processor: 'RP2040', bootloader: 'rp2040',
    usb: { vid: '0xFEED', pid: '0x0001', device_version: '1.0.0' }, features: { bootmagic: true, extrakey: true, nkro: true },
    diode_direction: 'COL2ROW', matrix_pins: { cols: colPins(ms[0]), rows: pins(ms[0], 'row', R) } };
  if (split) j.split = { enabled: true, serial: { driver: 'vendor', pin: 'GP' + B.serial }, matrix_pins: { right: { cols: colPins(ms[1]), rows: pins(ms[1], 'row', R) } } };
  if (E) { j.features.encoder = true; j.features.encoder_map = true; if (ms[0].encs.length) j.encoder = { rotary: rotary(ms[0]) }; if (split && ms[1].encs.length) j.split.encoder = { right: { rotary: rotary(ms[1]) } }; }
  // 只輸出用得到的圖層：有設定內容，或有鍵會切過去
  const every = [...all.map(a => a.k)].flatMap(k => Array.from({ length: LAYERS }, (_, L) => (isEnc(k) ? ['c', 'tl', 'tr'] : ['c']).map(s => [L, codeOf(k, L, s)])).flat());
  const nL = 1 + Math.max(0, ...every.filter(q => q[1] !== TR).map(q => q[0]), ...every.map(q => +(/^(?:MO|TG|OSL|LT)\((\d)/.exec(q[1]) || [0, 0])[1])), layers = Array.from({ length: nL }, (_, L) => L);
  if (every.some(q => q[1].includes('MS_'))) j.features.mousekey = true;
  j.layouts = { LAYOUT: { layout } };
  let h = '#pragma once\n';
  if (split) h += '\n// 左右由快閃記憶體記錄。首次燒錄：左半 qmk flash -bl uf2-split-left，右半 -bl uf2-split-right\n#define EE_HANDS\n';
  if (split && E && !ms[1].encs.length) h += '\n// 只有左半有旋鈕\n#define NUM_ENCODERS_RIGHT 0\n'; // 右半給空陣列時 QMK 會編譯失敗
  if (split && E && !ms[0].encs.length) h += '\n// 只有右半有旋鈕\n#define NUM_ENCODERS_LEFT 0\n'; // 左半給空陣列時 QMK 會編譯失敗
  const ball = ms[0].ball || B.ball;
  if (opt.ball) h += `\n// 軌跡球預留（SPI0）。裝上感測器並在 rules.mk 啟用驅動後才會用到\n#define SPI_DRIVER SPID0\n#define SPI_SCK_PIN GP${ball.SCK}\n#define SPI_MOSI_PIN GP${ball.MOSI}\n#define SPI_MISO_PIN GP${ball.MISO}\n#define POINTING_DEVICE_CS_PIN GP${ball.CS}\n`;
  const km = { version: 1, keyboard: 'handwired/' + name, keymap: 'default', layout: 'LAYOUT', layers: layers.map(L => all.map(a => codeOf(a.k, L))) };
  if (E) km.encoders = layers.map(L => encs.map(({ e }) => ({ ccw: codeOf(e, L, 'tl'), cw: codeOf(e, L, 'tr') })));
  return { 'keyboard.json': JSON.stringify(j, null, 2) + '\n', 'config.h': h, 'keymap.json': JSON.stringify(km, null, 2) + '\n' };
}
// ---- 韌體資料包：同一包可放進 qmk_firmware（:default）或 vial-qmk（:vial） ----
// Vial 解鎖用的兩顆鍵：左半（或整把）最前面和最後面的一顆
const combo = ms => { const o = [...ms[0].keys].sort((a, b) => a.row - b.row || a.col - b.col).map(k => ({ ...k, ...mat(ms[0], k) })); return o.length > 1 ? [o[0], o[o.length - 1]] : o; };
function vialJson(ms, j) {
  const E = Math.max(...ms.map(m => m.encs.length)), C = j.matrix_pins.cols.length - E, R = j.matrix_pins.rows.length, ks = [], kn = [];
  for (const e of j.layouts.LAYOUT.layout) { const [r, c] = e.matrix; if (c < C) ks.push({ x: e.x, y: e.y, w: e.w || 1, r: e.r, t: `${r},${c}` }); else kn.push({ x: e.x, r, c, i: (r >= R ? ms[0].encs.length : 0) + c - C }); }
  // 旋鈕在 Vial 裡佔三格（左轉、按下、右轉），排在鍵盤上方獨立一列，才不會和按鍵疊在一起
  const y = Math.min(...ks.map(k => k.y)) - 1.5; let end = -Infinity;
  for (const n of kn.sort((a, b) => a.x - b.x)) { const x = Math.max(end, n.x - 1), e = '\n'.repeat(9) + 'e'; end = x + 3.5; ks.push({ x, y, w: 1, t: `${n.i},0${e}` }, { x: x + 1, y, w: 1, t: `${n.r},${n.c}` }, { x: x + 2, y, w: 1, t: `${n.i},1${e}` }); }
  const mx = Math.min(...ks.map(k => k.x)), my = Math.min(...ks.map(k => k.y)), rows = []; let cy = 0;
  for (const Y of [...new Set(ks.filter(k => !k.r).map(k => k.y))].sort((a, b) => a - b)) {
    const row = []; let cx = 0;
    for (const k of ks.filter(q => q.y === Y && !q.r).sort((a, b) => a.x - b.x)) { const o = {}, dx = r3(k.x - mx - cx), dy = row.length ? 0 : r3(Y - my - cy); if (dx) o.x = dx; if (dy) o.y = dy; if (k.w !== 1) o.w = k.w; if (Object.keys(o).length) row.push(o); row.push(k.t); cx = k.x - mx + k.w; }
    rows.push(row); cy = Y - my + 1;
  }
  // 轉過的鍵：這個格式規定旋轉只能寫在一列的第一顆，所以每顆自成一列，排在最後
  for (const k of ks.filter(q => q.r).sort((a, b) => a.y - b.y || a.x - b.x)) { const o = { r: k.r, rx: r3(k.x - mx + k.w / 2), ry: r3(k.y - my + 0.5), x: -k.w / 2, y: -0.5 }; if (k.w !== 1) o.w = k.w; rows.push([o, k.t]); }
  return { name: j.keyboard_name, vendorId: j.usb.vid, productId: j.usb.pid, lighting: 'none', matrix: { rows: R * ms.length, cols: C + E }, layouts: { keymap: rows } };
}
function pack(ms, name, opt) {
  const fw = firmware(ms, name, opt), j = JSON.parse(fw['keyboard.json']), v = JSON.stringify(vialJson(ms, j), null, 1), km = JSON.parse(fw['keymap.json']), d = `keyboards/handwired/${name}/`, two = combo(ms);
  // 同一種配置每次匯出都得到同一個識別碼，不同配置不同
  let u = 0xcbf29ce484222325n; for (const b of new TextEncoder().encode(name + v + JSON.stringify(j.matrix_pins))) u = ((u ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  const id = u.toString(16).padStart(16, '0').match(/../g).map(h => '0x' + h.toUpperCase()).join(', ');
  km.keymap = 'vial'; while (km.layers.length < LAYERS) { km.layers.push(km.layers[0].map(() => TR)); if (km.encoders) km.encoders.push(km.encoders[0].map(() => ({ ccw: TR, cw: TR }))); }
  return { [d + 'keyboard.json']: fw['keyboard.json'], [d + 'config.h']: fw['config.h'], [d + 'keymaps/default/keymap.json']: fw['keymap.json'], [d + 'keymaps/vial/keymap.json']: JSON.stringify(km, null, 2) + '\n', [d + 'keymaps/vial/vial.json']: v + '\n', [d + 'keymaps/vial/rules.mk']: 'VIA_ENABLE = yes\nVIAL_ENABLE = yes\n',
    [d + 'keymaps/vial/config.h']: `#pragma once\n\n#define VIAL_KEYBOARD_UID { ${id} }\n#define VIAL_UNLOCK_COMBO_ROWS { ${two.map(k => k[0]).join(', ')} }\n#define VIAL_UNLOCK_COMBO_COLS { ${two.map(k => k[1]).join(', ')} }\n` };
}
// ZIP（檔名用 UTF-8）。small：先壓縮好的內容，沒有就原樣放進去
function zip(files, when = new Date(), small = {}) {
  const te = new TextEncoder(), out = [], cd = []; let off = 0;
  const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; }), crc = b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const rec = (n, f) => { const b = new Uint8Array(n), v = new DataView(b.buffer); f((o, x) => v.setUint16(o, x, true), (o, x) => v.setUint32(o, x, true)); return b; };
  const tm = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, dt = (when.getFullYear() - 1980) << 9 | (when.getMonth() + 1) << 5 | when.getDate();
  for (const [p, t] of Object.entries(files)) {
    const nm = te.encode(p), b = t instanceof Uint8Array ? t : te.encode(t), c = crc(b), z = small[p], d = z || b, m = z ? 8 : 0, at = off;
    const h = rec(30, (s, l) => { l(0, 0x04034b50); s(4, 20); s(6, 0x800); s(8, m); s(10, tm); s(12, dt); l(14, c); l(18, d.length); l(22, b.length); s(26, nm.length); });
    cd.push(rec(46, (s, l) => { l(0, 0x02014b50); s(4, 20); s(6, 20); s(8, 0x800); s(10, m); s(12, tm); s(14, dt); l(16, c); l(20, d.length); l(24, b.length); s(28, nm.length); l(42, at); }), nm);
    out.push(h, nm, d); off += 30 + nm.length + d.length;
  }
  const n = cd.length / 2, len = cd.reduce((a, b) => a + b.length, 0), all = [...out, ...cd, rec(22, (s, l) => { l(0, 0x06054b50); s(8, n); s(10, n); l(12, len); l(16, off); })], r = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let i = 0; for (const b of all) { r.set(b, i); i += b.length; } return r;
}
// 立體檔很大，瀏覽器會壓縮就先壓縮
async function zipSmall(files) {
  const small = {}; if (typeof CompressionStream === 'function') try { await Promise.all(Object.entries(files).map(async ([p, t]) => { if (t instanceof Uint8Array) small[p] = new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); })); } catch (e) { return zip(files); }
  return zip(files, new Date(), small);
}
const csvq = v => { v = String(v); if (/^[=+\-@]/.test(v) && !/^-?\d/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function csv(m) {
  const L = [['線號', '類型', 'Pico 腳號', 'GPIO', '圖面長度 mm', '建議裁切 mm', '鍵上焊點數', '依序焊接的鍵']];
  for (const i of ordered(m)) { const n = m.nets[i]; L.push([netName(n), KIND[n.kind], n.pin ?? '', netTo(n), n.len.toFixed(0), cutOf(n), n.p === 'G' ? 2 : n.keys.length, n.kind === 'enc' ? netName(n) + (n.p === 'G' ? '（中間腳與按壓腳各一點）' : '') : n.keys.map(k => k.l || '無標籤').join(' ')]); }
  for (const n of m.lw || []) L.push([netName(n), KIND.link, n.pin, n.id, n.len.toFixed(0), cutOf(n), 0, `接口 ${n.slot} 號腳`]);
  return '\ufeff' + L.map(r => r.map(csvq).join(',')).join('\r\n') + '\r\n';
}

const S42 = () => { const o = PRESETS.stagger[1](); return o.map((k, i) => ({ ...k, h: k.x >= 6 && !(k.y > 3 && k.x < 6) ? 1 : 0, x: k.x + (k.x >= 6 ? 1 : 0) })); };
const PRESETS = {
  split48: ['分離 4×6（48 鍵，直列）', () => ['Esc Q W E R T Y U I O P Back', "Tab A S D F G H J K L ; '", 'Shift Z X C V B N M , . / Enter', 'Ctrl Win Alt Fn Lo Sp Sp Hi Left Down Up Right'].flatMap((r, y) => r.split(' ').map((l, x) => ({ x: x + (x > 5 ? 1 : 0), y, w: 1, l, h: x > 5 ? 1 : 0 }))), { split: true, board: 'pico' }],
  split42: ['分離 42 鍵（縱向錯位）', () => S42(), { split: true, board: 'pico' }],
  split60: ['分離 60%（63 鍵）', () => {
    const cut = [7, 6, 6, 6, 3], out = [];
    let ks = PRESETS.ansi60[1]().filter(k => k.l !== 'Space');
    ks.push({ x: 3.75, y: 4, w: 2.25, l: 'Space' }, { x: 6, y: 4, w: 2.75, l: 'Space' }, { x: 8.75, y: 4, w: 1.25, l: 'Fn' });
    for (let y = 0; y < 5; y++) ks.filter(k => k.y === y).sort((a, b) => a.x - b.x).forEach((k, i) => { const h = i >= cut[y] + (y === 4 ? 1 : 0) ? 1 : 0; out.push({ ...k, h, x: k.x + h * 1.5 }); });
    return out;
  }, { split: true, board: 'pico' }],
  ansi60: ['60% 標準（61 鍵）', () => {
    const R = [
      [['`'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['0'], ['-'], ['='], ['Back', 2]],
      [['Tab', 1.5], ['Q'], ['W'], ['E'], ['R'], ['T'], ['Y'], ['U'], ['I'], ['O'], ['P'], ['['], [']'], ['\\', 1.5]],
      [['Caps', 1.75], ['A'], ['S'], ['D'], ['F'], ['G'], ['H'], ['J'], ['K'], ['L'], [';'], ["'"], ['Enter', 2.25]],
      [['Shift', 2.25], ['Z'], ['X'], ['C'], ['V'], ['B'], ['N'], ['M'], [','], ['.'], ['/'], ['Shift', 2.75]],
      [['Ctrl', 1.25], ['Win', 1.25], ['Alt', 1.25], ['Space', 6.25], ['Alt', 1.25], ['Win', 1.25], ['Menu', 1.25], ['Ctrl', 1.25]]];
    return R.flatMap((r, y) => { let x = 0; return r.map(([l, w = 1]) => { const k = { x, y, w, l }; x += w; return k; }); });
  }, { split: false, board: 'pico', dio: 'key' }],
  ortho: ['直列 4×12（48 鍵）', () => ['Esc Q W E R T Y U I O P Back', 'Tab A S D F G H J K L ; Enter', 'Shift Z X C V B N M , . / Up', 'Ctrl Win Alt Fn Lo Sp Sp Hi Fn Left Down Right'].flatMap((r, y) => r.split(' ').map((l, x) => ({ x, y, w: 1, l }))), { split: false, board: 'pico', dio: 'key' }],
  stagger: ['縱向錯位（42 鍵）', () => {
    const o = [0.5, 0.5, 0.25, 0, 0.25, 0.25], t = ['Tab Q W E R T', 'Ctrl A S D F G', 'Shift Z X C V B'], u = ['Y U I O P Back', "H J K L ; '", 'N M , . / Esc'], out = [];
    t.forEach((r, y) => r.split(' ').forEach((l, x) => out.push({ x, y: y + o[x], w: 1, l })));
    u.forEach((r, y) => r.split(' ').forEach((l, x) => out.push({ x: x + 7, y: y + o[5 - x], w: 1, l })));
    ['Win', 'Lo', 'Sp'].forEach((l, i) => out.push({ x: 3 + i, y: 3.25, w: 1, l }));
    ['Ent', 'Hi', 'Alt'].forEach((l, i) => out.push({ x: 7 + i, y: 3.25, w: 1, l }));
    return out;
  }, { split: false, board: 'pico', dio: 'key' }],
  pad: ['小鍵盤 3×4（12 鍵）', () => '7 8 9 4 5 6 1 2 3 0 . Enter'.split(' ').map((l, i) => ({ x: i % 3, y: Math.floor(i / 3), w: 1, l })), { split: false, board: 'pico', dio: 'key' }]
};
