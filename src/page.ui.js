{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const WID = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.75, 3, 6.25, 7];
for (const i of ['nw', 'kw']) $(i).innerHTML = WID.map(w => `<option value="${w}">${w}u</option>`).join('');
const SL = [['tl', '左轉'], ['tr', '右轉'], ['c', '按下']], slots = k => isEnc(k) ? ['tl', 'tr', 'c'] : ['c'], LT = [0, 1, 2, 3];
$('er').innerHTML = '<option value="">左右各自設定</option>' + PAIRS.map((v, i) => `<option value="${i}">${v[0]}</option>`).join('');
const pairOf = (k, L) => PAIRS.findIndex(v => v[1] === codeOf(k, L, 'tl') && v[2] === codeOf(k, L, 'tr'));
$('cats').innerHTML = CATS.map(c => `<button data-g="${c[0]}"></button>`).join('');
const say = c => c === NO ? '空鍵' : c === TR ? '沿用下層' : lab(c);
// 把鍵名（舊存檔、範例）換成鍵碼。右邊重複的修飾鍵改用右側版本；沒有「層1」時 Fn 就當層1
const fit = keys => {
  const old = keys.filter(k => !k.c);
  for (const k of old) for (const q of slots(k)) k[q] = [codeOf(k, 0, q)];
  const plain = old.filter(k => !isEnc(k)).sort((a, b) => a.x - b.x), has = c => keys.some(k => codeOf(k) === c);
  for (const c of ['KC_LSFT', 'KC_LCTL', 'KC_LALT', 'KC_LGUI']) plain.filter(k => k.c[0] === c).slice(1).forEach(k => { const r = c.replace('_L', '_R'); if (!has(r)) k.c[0] = r; });
  if (!has('MO(1)')) for (const k of plain) if (k.c[0] === 'MO(3)') k.c[0] = 'MO(1)';
  for (const k of old) { if (!isEnc(k)) { if (k.c[0] === NO && (k.l || '').trim()) k.o = k.l; k.l = lab(k.c[0]); } delete k.ccw; delete k.cw; delete k.press; delete k.own; delete k.ownp; }
  return keys;
};
$('preset').innerHTML = '<option value="">自訂</option>' + Object.entries(PRESETS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
let S = { op: '', lay: 0, cat: 'abc', slot: 'tl', wires: {}, keys: [], tab: 1, sel: null, net: -1, nid: 1, set: { snap: '0.25', kerf: '0', sym: '0', view: 'back', round: '2', preset: 'split48', split: '1', board: 'pico', ball: '1', d: '1', dio: 'bank', look: 'two', cur: '0', plate: '1', make: 'print', form: 'fit', holes: 'grid', hw: '14', dw: '0.7', bed: '220', capc: 'black', platec: 'black', bcase: '1', lnk: 'm8', lnkat: 'back', feet: '0', tilt: '10', show3: 'all' }, mcu: [{ side: 'right', pos: 0, usb: 'up', bs: 'top' }, { side: 'left', pos: 0, usb: 'up', bs: 'top' }] }, undo = [], redo = [], M = null, MS = [], CK = null, drag = null, note = '', note2 = '', nsel = -1, Z = { k: 1, x: 0, y: 0 }, FA = [], PL = [null, null], OFF = [0, 0];
const load = p => {
  const c = PRESETS[p][2]; S.keys = fit(PRESETS[p][1]().map(k => ({ ...k, h: k.h || 0, id: S.nid++ }))); S.sel = null; S.lay = 0; S.net = -1; S.wires = {};
  Object.assign(S.set, { split: c.split ? '1' : '0', board: c.board, ball: c.ball === false ? '0' : '1', dio: c.dio || 'bank', cur: '0' });
  S.mcu = [{ side: 'right', pos: 0, usb: 'up', bs: 'top' }, { side: 'left', pos: 0, usb: 'up', bs: 'top' }];
};
const wide = t => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 255 && !'←→↑↓'.includes(c) ? 1 : /[A-ZMmw]/.test(c) ? .72 : .56), 0);
const fitf = (t, w, max) => r3(Math.min(max, w / Math.max(.5, wide(t))));
// 鍵面文字：第 0 層直接寫；其他層把第 0 層的鍵名縮小放左上角，沿用下層的鍵用淡色
function face(k) {
  const x = r3(at(k) + k.w / 2), T = (t, X, Y, f, o = 1, a = 'middle', c = 'var(--ink)') => `<text x="${r3(X)}" y="${r3(Y)}" font-size="${f}" text-anchor="${a}" fill="${c}" opacity="${o}">${esc(t)}</text>`, L = S.lay;
  if (isEnc(k)) {
    const r = knobR(k) / U, on = k.id === S.sel, p = pairOf(k, L), t = slots(k).every(q => codeOf(k, L, q) === TR) ? '▽' : p >= 0 ? PAIRS[p][0] : '旋鈕', hot = q => on && S.slot === q ? 'var(--row)' : 'var(--mut)';
    return T('↺', x - r * .56, k.y + .52, .24, 1, 'middle', hot('tl')) + T('↻', x + r * .56, k.y + .52, .24, 1, 'middle', hot('tr')) + `<circle cx="${x}" cy="${r3(k.y + .44)}" r=".07" fill="${hot('c')}"/>` + T(t, x, k.y + .74, fitf(t, r * 1.45, .2), t === '▽' ? .5 : 1);
  }
  const c = codeOf(k, L), base = lab(codeOf(k)), t = c === TR ? base : lab(c), w = k.w - .16;
  if (L && c === TR) return T(t, x, k.y + .6, fitf(t, w, .27), .38);
  return (L && base ? T(base, at(k) + .11, k.y + .26, fitf(base, w * .75, .19), .65, 'start') : '') + T(t, x, k.y + (L ? .72 : .6), fitf(t, w, .27));
}
const at = k => k.x + OFF[k.h || 0]; // 畫面上的 X：右半往右移開，兩塊板才不會疊在一起
const isSplit = () => S.set.split === '1', cur = () => isSplit() ? +S.set.cur : 0;
// ---- 左右對稱：0 不強制，1 板子對稱，2 鍵位也對稱 ----
const sym = () => isSplit() ? +S.set.sym : 0, halfOf = h => S.keys.filter(k => k.h === h);
// 分離式只比同一半的鍵。兩半是兩塊板，畫面上也分開，存的 X 重疊沒有關係
const clash = () => isSplit() ? [0, 1].flatMap(h => overlaps(halfOf(h))) : overlaps(S.keys);
const syncPos = h => { if (sym()) S.mcu[1 - h] = mirrorPos(S.mcu[h]); };
// 把左右的鍵一一配對：各列鍵數相同就照順序配，否則找鏡射後最近的
function pairUp() {
  const L = halfOf(0), Q = halfOf(1), en = a => a.filter(isEnc).length; if (!L.length || L.length !== Q.length || en(L) !== en(Q)) return false;
  const c = S.ax = mirrorFit(L, Q).axis, flip = k => ({ ...k, x: c - k.x - k.w }), Rf = Q.map(flip), ids = a => matrix(a.filter(k => !isEnc(k))).rows.map(r => r.map(k => k.id)), a = ids(L), b = ids(Rf), byId = i => S.keys.find(k => k.id === i), link = (i, j) => { byId(i).m = j; byId(j).m = i; };
  const near = (A, B) => { const rest = [...B]; for (const k of A) { const t = rest.reduce((p, q) => Math.hypot(q.x - k.x, (q.y - k.y) * 3) < Math.hypot(p.x - k.x, (p.y - k.y) * 3) ? q : p); rest.splice(rest.indexOf(t), 1); link(k.id, t.id); } };
  if (a.length === b.length && a.every((r, i) => r.length === b[i].length)) a.forEach((r, i) => r.forEach((id, j) => link(id, b[i][j]))); else near(L.filter(k => !isEnc(k)), Rf.filter(k => !isEnc(k)));
  near(L.filter(isEnc), Rf.filter(isEnc)); return true;
}
// 以 h 這一半為準，另一半的位置、寬度跟著鏡射；多出來的鍵補上，少掉的鍵拿掉
function follow(h) {
  if (sym() !== 2) return; const A = halfOf(h), ids = new Set(A.map(k => k.id)); S.keys = S.keys.filter(k => k.h === h || ids.has(k.m));
  for (const k of A) {
    let t = S.keys.find(q => q.id === k.m); const p = { x: r3(S.ax - k.x - k.w), y: k.y, w: k.w, ...(k.a ? { a: -k.a } : {}) }; if (t && !k.a) delete t.a;
    if (!t) { t = isEnc(k) ? { ...k, tl: [...k.tl], tr: [...k.tr], c: [...k.c] } : { c: [NO], l: '' }; Object.assign(t, { id: S.nid++, m: k.id, h: 1 - h }); k.m = t.id; S.keys.push(t); }
    Object.assign(t, p); if (isEnc(k)) t.dia = k.dia;
  }
}
// 開啟或換配列後，讓資料符合目前的對稱設定。鍵數不同時退回「板子對稱」
function applySym(base = 0) {
  if (!sym()) return ''; syncPos(base); if (sym() !== 2) return '';
  if (!pairUp()) { const n = h => halfOf(h).length; S.set.sym = '1'; return `左半 ${n(0)} 顆、右半 ${n(1)} 顆，數量不同，鍵位不能鏡射。已改成只有板子對稱。`; }
  const was = halfOf(1 - base).map(k => [k, k.x, k.y, k.w, k.a || 0]); follow(base); const c = was.filter(([k, x, y, w, a]) => Math.abs(k.x - x) + Math.abs(k.y - y) + Math.abs(k.w - w) + Math.abs((k.a || 0) - a) > .01).length;
  return c ? `${['右半', '左半'][base]}有 ${c} 顆鍵移到鏡射的位置。` : '';
}
// 依中心位置把鍵分成兩半：找最大的水平空隙，沒有空隙就取正中央
const assign = () => { const mid = (Math.min(...S.keys.map(k => spanOf(k)[0])) + Math.max(...S.keys.map(k => spanOf(k)[2]))) / 2; S.keys.forEach(k => { k.h = k.x + k.w / 2 < mid ? 0 : 1; }); };
const snap = () => JSON.stringify({ keys: S.keys, split: S.set.split, sym: S.set.sym, ax: S.ax, mcu: S.mcu, wires: S.wires, dio: S.set.dio });
const restore = t => { const v = JSON.parse(t); S.keys = v.keys; S.set.split = v.split; S.set.sym = v.sym; S.ax = v.ax; S.mcu = v.mcu; S.wires = v.wires || {}; if (v.dio) S.set.dio = v.dio; nsel = -1; $('klem').textContent = ''; };
const snapv = () => +S.set.snap, sn = v => Math.round(Math.round(v / snapv()) * snapv() * 1000) / 1000;
const push = () => { undo.push(snap()); if (undo.length > 100) undo.shift(); redo = []; };
const keep = () => { try { localStorage.setItem('hw-kb-2', JSON.stringify(S)); } catch (e) {} };
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };

const clampN = (v, a, b, d) => Math.max(a, Math.min(b, num(v) ?? d));
const caseOpt = (on, level, aid) => ({ on: on && printing() && S.set.bcase === '1', link: S.set.lnk, side: S.set.lnkat, feet: +S.set.feet, level, aid });
// 穩固度：畫面先出來，停手之後才在背景算。太軟就補強一級再算，最多三級。算過的排列會記住
const FIRMS = new Map(); let FK = '', firmT = 0, firmJob = null;
const firmKey = () => { const { capc, platec, cur: c, view, look, bed, snap: s, preset, plate, kerf, make, tilt, show3, ...set } = S.set; return JSON.stringify([S.keys.map(k => [k.id, k.x, k.y, k.w, k.h, k.t, k.dia, k.a]), S.mcu, S.wires, set]); };
const boardKey = level => [FK, level, S.set.kerf, S.set.make].join('|');
const firmEnd = (r, ms, shapes, floors) => { firmJob = null; if (r) { FIRMS.set(FK, r); if (r.level && ms) { MS = ms; ms.forEach((m, i) => SHAPE.set(m, shapes[i])); CKEY = boardKey(r.level); } else if (shapes) MS.forEach((m, i) => { if (!SHAPE.has(m) && shapes[i]) { SHAPE.set(m, shapes[i]); if (m.cas && floors?.[i]) m.cas.floor = floors[i]; } }); if (FIRMS.size > 40) FIRMS.delete(FIRMS.keys().next().value); if (r.level) calc(); else MS.forEach((m, i) => { if (m.cas) m.cas.firm = r.firm[i]; }); } for (const f of FW.splice(0)) f(); };
const firmOpen = () => MS.some(m => m.cas) && !MS.some(m => m.errors.length) && !FIRMS.has(FK), FW = []; // FW：等結果的人
// 背景執行緒：一條算穩固度，一條算定位板的形狀、3D 模型和列印檔。瀏覽器不給開的時候，照舊在頁面裡分段算
const BACK = {}; let noBack = !window.Worker || !window.Blob, VK = '', viewT = 0, viewAsk = '';
const backSrc = () => [...document.querySelectorAll('script[data-e]')].map(e => e.textContent).join('\n;\n') + '\n;backJobs();';
function back(line, data) {
  if (noBack) return false; try { if (!BACK[line]) { BACK.url ||= URL.createObjectURL(new Blob([backSrc()], { type: 'text/javascript' })); const w = BACK[line] = new Worker(BACK.url); w.onmessage = e => heard(e.data); w.onerror = e => { e.preventDefault?.(); noBack = true; for (const k of ['firm', 'view']) { BACK[k]?.terminate(); BACK[k] = null; } if (PRINT) { const f = PRINT; PRINT = null; f({}); } if (S.tab === 4) draw(); firmLater(); }; } BACK[line].postMessage(data); return true; } catch (e) { noBack = true; return false; }
}
const upOf = () => { const f = FIRMS.get(FK); return f ? { level: f.level, aid: f.aid, firm: f.firm } : null; }, viewKey = () => FK + '|' + (FIRMS.get(FK)?.level || 0) + '|' + S.set.make;
function heard(d) {
  if (d.what === 'firm') { if (d.key === FK && !drag) { firmEnd(d.r, d.ms, d.shapes, d.floors); draw(); viewLater(); } return; }
  if (d.what === 'print') { const f = PRINT; PRINT = null; f?.(d); return; } if (d.key !== VK || drag || VK !== viewKey()) return;
  if (d.what === 'shape') MS.forEach((m, i) => { if (!SHAPE.has(m)) { SHAPE.set(m, d.shapes[i]); if (m.cas) m.cas.floor = d.floors[i]; } });
  if (d.what === 'mesh') { MS.forEach((m, i) => { if (!MESH.has(m)) { MESH.set(m, d.mesh[i]); if (m.cas) Object.assign(m.cas, d.extra[i]); } }); if (S.tab === 4) draw(); }
}
let PRINT = null;
const ready3 = () => MS.every(m => MESH.has(m) && SHAPE.has(m));
// 畫面停下來以後，先把定位板形狀和 3D 模型在背景準備好，切分頁就不用等
function viewLater(ms = 350) { clearTimeout(viewT); if (noBack || drag || !printing() && S.tab !== 4 || MS.some(m => m.errors.length) || ready3()) return; const key = viewKey(); if (viewAsk === key && VK === key) return; viewT = setTimeout(() => { if (drag || key !== viewKey()) return; VK = viewAsk = key; back('view', { kind: 'view', key, q: spec(), up: upOf() }); }, ms); }
function firmLater() {
  clearTimeout(firmT); firmJob = null; if (!firmOpen()) return; const key = FK, job = firmJob = { key, it: null };
  const go = () => { if (firmJob !== job || key !== FK) return; if (drag) { firmT = setTimeout(go, 400); return; } job.it = job.it || firmRun(MS, spec(), shapeOf); const r = job.it.next(); if (r.done) { firmEnd(r.value); draw(); } else firmT = setTimeout(go, 20); };
  firmT = setTimeout(() => { if (drag || !back('firm', { kind: 'firm', key, q: spec(), up: null })) go(); }, noBack ? 500 : 300);
}
// 存檔前一定要有結果
const firmNow = () => new Promise(done => { if (!firmOpen()) return done(); FW.push(done); if (!noBack) { if (!firmJob) firmLater(); return; } clearTimeout(firmT); const it = firmRun(MS, spec(), shapeOf); let r; do r = it.next(); while (!r.done); firmEnd(r.value); draw(); });
const printFiles = () => new Promise(done => { const key = viewKey(), own = () => done(printPack(MS, +S.set.hw, +S.set.dw, +S.set.tilt)); PRINT = d => d.files ? done(d.files) : own(); if (!back('view', { kind: 'print', key, q: spec(), up: upOf(), tilt: +S.set.tilt })) { PRINT = null; own(); } else BACK.view.addEventListener('error', () => { if (PRINT) { PRINT = null; own(); } }, { once: true }); });
const firmBad = () => new Set(MS.flatMap(m => m.cas && m.cas.firm ? [...m.cas.firm.soft, ...m.cas.firm.tip] : []));
const firmText = only => {
  const F = MS.filter(m => m.cas).map(m => m.cas.firm); if (!F.length) return ''; if (F.some(f => !f)) return only ? '' : '穩固度計算中。'; const name = q => q.map(id => `「${S.keys.find(k => k.id === id)?.l || '無標籤'}」`).slice(0, 6).join('') + (q.length > 6 ? `等 ${q.length} 顆` : ''), mm = Math.max(...F.map(f => f.mm)), soft = F.flatMap(f => f.soft), tip = F.flatMap(f => f.tip).filter(id => !soft.includes(id)), lv = (FIRMS.get(FK) || {}).level, up = ['', '軟的鍵旁邊加支撐柱，中間加腳墊', '底面加厚到 4 mm、軟的鍵旁邊加支撐柱', '底面加厚到 4 mm、支撐柱加密'][lv || 0];
  return (only ? '' : `穩固度${soft.length ? '偏軟' : '足夠'}：最軟的鍵按 3 公斤下沉 ${mm.toFixed(1)} mm。${up ? `已自動補強：${up}。` : ''}`) + (soft.length ? `${name(soft)}偏軟，按 3 公斤會下沉 ${mm.toFixed(1)} mm（上限 ${MAT.ok} mm）。讓它靠近其他按鍵，或在旁邊加鍵。` : '') + (tip.length ? `${name(tip)}在腳墊外面太遠，用力按會翹起來。往中間移，或換腳座位置${MS.some(m => m.cas?.link?.side === 'inner') ? '，或把 M8 接口改放後側' : ''}。` : '');
};
// quick：拖曳途中不做走線檢查；quick 為 1 時連其他走法都不試
// 送給計算引擎的資料。背景執行緒收到一樣的東西，就會算出一樣的板子
const spec = () => {
  const k = printing() ? 0 : Math.max(0, Math.min(0.3, num(S.set.kerf) ?? 0)), two = isSplit(), opt = h => ({ kerf: k, round: +S.set.round, board: S.set.board, d: +S.set.d, dio: S.set.dio, ball: S.set.ball === '1', serial: two, even: !two, ...S.mcu[h] });
  return { halves: two ? [halfOf(0), halfOf(1)] : [S.keys], opt: two ? [opt(0), opt(1)] : [opt(0)], pair: !!(sym() && halfOf(0).length && halfOf(1).length), wires: S.wires, look: { fit: S.set.form !== 'rect', bio: printing() && S.set.holes === 'bone' }, kase: caseOpt(true), hw: +S.set.hw, dw: +S.set.dw };
};
let CKEY = ''; const CHK = new WeakMap(), checked = m => { if (!CHK.has(m)) CHK.set(m, check(m)); return CHK.get(m); };
function calc(quick) {
  FK = quick ? '' : firmKey(); const F0 = FIRMS.get(FK), key = quick ? '' : boardKey(F0 ? F0.level : 0);
  if (key && key === CKEY) { // 只換了鍵的功能、分頁或選取，板子沒變：沿用上次的結果，只更新鍵名和鍵碼
    const by = new Map(S.keys.map(k => [k.id, k])); for (const m of MS) for (const k of [...m.keys, ...m.encs]) { const s = by.get(k.id); for (const p of ['l', 'c', 'tl', 'tr', 'o']) if (p in s) k[p] = s[p]; else delete k[p]; }
  } else { MS = makeBoards(spec(), quick, F0); CKEY = MS.some(m => m.errors.length) ? '' : key; }
  M = MS[cur()]; if (F0) MS.forEach((m, i) => { if (m.cas) m.cas.firm = F0.firm[i]; });
  CK = quick || M.errors.length ? null : checked(M);
  for (const i of [0, 1]) { // 每塊定位板在排列座標（u）裡的位置
    const m = MS[i], ks = S.keys.filter(q => !isSplit() || q.h === i);
    if (m && !m.errors.length) { const t = [...m.keys, ...m.encs][0], q = ks.find(z => z.id === t.id); PL[i] = { m, x: q.x + q.w / 2 - t.X / U, y: q.y + .5 - t.Y / U, w: m.W / U, h: m.H / U }; } // 用實際的鍵對位：對稱時板子可能比這一半的鍵多留一列
    else if (!quick || !m) PL[i] = null;
  }
  if (M.nets && S.net >= wires(M).length) S.net = -1;
}
// 插座背面的樣子：左右兩半的 1、3、4 號腳各在哪裡
const linkPic = () => !M.cas?.link || !MS.every(m => m.lw && m.lw.length) ? '' : MS.map((m, i) => `<svg viewBox="0 0 120 112" width="150" height="140" role="img" aria-label="${['左半', '右半'][i]}插座的焊腳位置" style="margin-right:16px"><rect x="6" y="8" width="108" height="13" rx="2" fill="var(--plate)" stroke="var(--ink)" stroke-width=".8"/><text x="60" y="17.6" font-size="8.5" text-anchor="middle" fill="var(--ink)">定位板</text><circle cx="60" cy="58" r="32" fill="none" stroke="var(--ink)" stroke-width="1.2"/>${['1', '3', '4'].map(s => { const [x, y] = m8Pin(s, m.lw[0].rot).map(v => v * 10.5); return `<circle cx="${r3(60 + x)}" cy="${r3(58 - y)}" r="8.5" fill="${s === '4' ? 'var(--ink)' : 'var(--cap)'}" stroke="var(--ink)" stroke-width=".8"/><text x="${r3(60 + x)}" y="${r3(61.5 - y)}" font-size="10" font-weight="600" text-anchor="middle" fill="${s === '4' ? 'var(--cap)' : 'var(--ink)'}">${s}</text>`; }).join('')}<text x="60" y="106" font-size="9" text-anchor="middle" fill="var(--ink)">${['左半', '右半'][i]}，從鍵盤裡面看</text></svg>`).join('');
const nlen = m => m.nets.reduce((q, n) => q + n.len + 20 + (n.pin ? UPRIGHT : 0), 0), mlen = m => nlen(m) + (m.lw || []).reduce((q, n) => q + n.len + 20, 0), lieOf = c => c.side === 'top', copper = (ms, own) => ms.some(m => m.errors.length) ? 0 : ms.reduce((s, m) => s + (own ? nlen : mlen)(m), 0) / 1000; // 銅線總長（m），每條含 20 mm 裁切餘量
// 位置名稱：分離式用內側（拇指側）與外側，一體式用左右
const SIDE = { right: '右側', left: '左側', top: '上方' }, sideName = (v, h = cur()) => !isSplit() || v === 'top' ? SIDE[v] : (v === 'right') === (h === 0) ? '內側（拇指側）' : '外側';
const usbName = (v, h = cur()) => ({ up: '上', down: '下' })[v] || (isSplit() ? ((v === 'right') === (h === 0) ? '內側' : '外側') : v === 'right' ? '右' : '左');
const label = () => isSplit() ? ['左半', '右半'][cur()] : '';
const wires = m => [...m.nets, ...(m.lw || [])], order = () => [...ordered(M), ...(M.lw || []).map((n, i) => M.nets.length + i)]; // 接口的三條線排在最後，只能看，不能拖

// 二極體：玻璃管本體 4 mm，黑色帶是陰極。glass：只畫從正面窗口看得到的玻璃
function diodeSvg(d, m, c, f, glass) {
  const [a, b] = d.pts.slice(-2), v = Math.abs(a[0] - b[0]) < .01, x = f((a[0] + b[0]) / 2), dir = v ? Math.sign(b[1] - a[1]) : Math.sign(f(b[0]) - f(a[0])), y = v && !m.bank ? b[1] - 3.3 : (a[1] + b[1]) / 2;
  return (glass ? '' : `<polyline points="${d.pts.map(q => r3(f(q[0])) + ',' + r3(q[1])).join(' ')}" fill="none" stroke="${c.mut}" stroke-width=".5"/>`) + (v
      ? `<rect x="${r3(x - .95)}" y="${r3(y - 2)}" width="1.9" height="4" rx=".6" fill="${c.dio}"/><rect x="${r3(x - .95)}" y="${r3(y + dir * 1.25 - .35)}" width="1.9" height=".7" fill="${c.ink}"/>`
      : `<rect x="${r3(x - 2)}" y="${r3(y - .95)}" width="4" height="1.9" rx=".6" fill="${c.dio}"/><rect x="${r3(x + dir * 1.25 - .35)}" y="${r3(y - .95)}" width=".7" height="1.9" fill="${c.ink}"/>`);
}
// 板子外框
const edgeSvg = (m, st, f) => m.form ? `<path d="${ringD(m.form.ring, f)}" ${st}/>` : `<rect width="${r3(m.W)}" height="${r3(m.H)}" rx="3" ${st}/>`;
// 圖面：同一函式供畫面與 SVG 匯出使用
function wireSvg(m, back, only, c) {
  const f = x => back ? m.W - x : x, P = p => p.map(q => r3(f(q[0])) + ',' + r3(q[1])).join(' ');
  let s = edgeSvg(m, `fill="${c.plate}" stroke="${c.line}" stroke-width=".3"`, f) + (c.win ? c.win(f) : '');
  for (const k of m.keys) {
    s += (k.a ? `<path d="${ringD(sqRing(k.X, k.Y, 14, 14, k.a), f)}" ` : `<rect x="${r3(f(k.X) - 7)}" y="${r3(k.Y - 7)}" width="14" height="14" rx=".5" `) + `fill="${c.cap}" stroke="${c.line}" stroke-width=".25"/><circle cx="${r3(f(k.X))}" cy="${r3(k.Y)}" r="${SW.post}" fill="${c.plate}"/>`;
    const g = m.mir ? SW.leg2 : SW.leg, [a, b] = turnV(m.mir ? -g[0] : g[0], g[1], k.a ? k.sa : 0); s += `<path d="M${r3(f(k.X + a))} ${r3(k.Y + b)}m-1.2 -1.2l2.4 2.4m0 -2.4l-2.4 2.4" fill="none" stroke="${c.use}" stroke-width=".4" stroke-linecap="round"/>`; // 第三支腳：剪掉。畫在銅線下面，線才不會看起來被切斷
  }
  for (const k of m.encs) { // EC11 本體背面，外圈虛線是旋鈕帽
    s += `<circle cx="${r3(f(k.X))}" cy="${r3(k.Y)}" r="${r3(knobR(k))}" fill="none" stroke="${c.enc}" stroke-width=".3" stroke-dasharray="1.2 .8"/><rect x="${r3(f(k.X) - 6)}" y="${r3(k.Y - 6)}" width="12" height="12" rx=".8" fill="${c.cap}" stroke="${c.enc}" stroke-width=".35"/>`;
  }
  const u = m.mcu, FX = (x, w = 0) => back ? m.W - x - w : x, L = FX(u.x, u.w), lie = u.w > u.h;
  const [ux, uy, uw, uh] = { up: [u.x + u.w / 2 - 3.2, u.y - .8, 6.4, 3], down: [u.x + u.w / 2 - 3.2, u.y + u.h - 2.2, 6.4, 3], left: [u.x - .8, u.y + u.h / 2 - 3.2, 3, 6.4], right: [u.x + u.w - 2.2, u.y + u.h / 2 - 3.2, 3, 6.4] }[u.usb], tx = r3(FX(ux, uw) + uw / 2), ty = r3(uy + uh / 2);
  s += `<g data-mcu="1" style="cursor:move"><rect x="${r3(L)}" y="${r3(u.y)}" width="${r3(u.w)}" height="${r3(u.h)}" rx="1" fill="${c.cap}" stroke="${c.ink}" stroke-width=".35"/><rect x="${r3(FX(ux, uw))}" y="${r3(uy)}" width="${uw}" height="${uh}" rx="1" fill="${c.line}"/><text ${lie ? `transform="translate(${r3(+tx + .8)} ${ty}) rotate(-90)"` : `x="${tx}" y="${r3(+ty + .8)}"`} font-size="2.2" text-anchor="middle" fill="${c.ink}">USB</text>`;
  for (const [x, y] of picoHoles(m)) s += `<circle cx="${r3(f(x))}" cy="${r3(y)}" r="${back ? 2.2 : 1.9}" fill="${c.plate}" stroke="${c.mut}" stroke-width=".2"/><circle cx="${r3(f(x))}" cy="${r3(y)}" r="1" fill="none" stroke="${c.mut}" stroke-width=".2"/>`;
  let tags = ''; const over = (x, y) => (m.lw || []).some(n => n.pts.some((b, i) => { if (!i) return false; const a = n.pts[i - 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) < 1; }));
  for (const p of u.pads) { // 腳位文字朝板子內側；主控橫放時文字也轉 90°。文字畫在最上面，被接口的銅線壓住就改到外側，外側也有線就不寫
    const x = f(p.x), t = p.use || (p.g === null ? (m.nets.some(n => n.p === 'G' && n.pin === p.pin) ? 'GND' : '') : p.g), ix = back ? -p.in[0] : p.in[0], iy = p.in[1], start = lie ? iy < 0 : ix > 0;
    s += `<circle cx="${r3(x)}" cy="${r3(p.y)}" r=".75" fill="${p.use ? c.use : 'none'}" stroke="${p.use ? c.use : c.mut}" stroke-width=".25"/>`;
    const hit = v => [1.8, 3, 4.2].some(q => over(p.x + p.in[0] * q * v, p.y + p.in[1] * q * v)), v = hit(1) ? hit(-1) ? 0 : -1 : 1, st = start === v > 0;
    if (t !== '' && v) tags += `<text ${lie ? `transform="translate(${r3(x + .7)} ${r3(p.y + iy * 1.5 * v)}) rotate(-90)"` : `x="${r3(x + ix * 1.5 * v)}" y="${r3(p.y + .7)}"`} font-size="1.9" text-anchor="${st ? 'start' : 'end'}" fill="${p.use ? c.use : c.mut}" stroke="${v > 0 ? c.cap : c.plate}" stroke-width=".3" paint-order="stroke">${t}</text>`;
  }
  s += '</g>';
  const one = only == null ? null : wires(m)[only], on = n => !one || one.id === n.id, rowOn = k => !one || one.keys.some(q => q.id === k.id);
  const body = d => diodeSvg(d, m, c, f);
  const dOn = d => !one || one.id === d.id || (one.kind === (m.vert ? 'col' : 'row') && rowOn(d.key)) || (!m.bank && rowOn(d.key));
  for (const d of m.diodes) s += `<g opacity="${dOn(d) ? 1 : .2}">${body(d)}</g>`;
  for (const kind of m.vert ? ['key', 'col', 'row', 'enc'] : ['key', 'row', 'col', 'enc']) for (const n of m.nets) if (n.kind === kind) s += (n.hi && on(n) ? `<polyline points="${P(n.pts)}" fill="none" stroke="${c.plate}" stroke-width="${m.d + .5}" stroke-linejoin="round"/>` : '') + `<polyline points="${P(n.pts)}" fill="none" stroke="${c[kind]}" stroke-width="${only != null && on(n) ? m.d + .5 : m.d}" stroke-linejoin="round" stroke-linecap="round" opacity="${on(n) ? 1 : .3}"/>`;
  for (const j of m.joints) { const act = !one || j.net === one.id; s += `<circle cx="${r3(f(j.x))}" cy="${r3(j.y)}" r="${act && only != null ? 1.7 : 1.25}" fill="${j.net[0] === 'D' && !m.bank ? c.ink : c.tin}" stroke="${j.net[0] === 'E' ? c.enc : j.net[0] === 'C' ? c.col : j.net[0] === 'R' ? c.row : m.bank ? c.key : c.ink}" stroke-width=".4" opacity="${act ? 1 : .15}"/>`; }
  if (m.lw && m.lw.length) s += linkSvg(m, f, P, one, c); s += `<g pointer-events="none">${tags}</g>`;
  for (const j of m.joints) if (j.t && j.t !== 'SW') s += `<text x="${r3(f(j.x))}" y="${r3(j.y + (j.y < j.key.Y ? 3.4 : -1.9))}" font-size="2" text-anchor="middle" fill="${c.enc}" stroke="${c.cap}" stroke-width=".6" paint-order="stroke">${j.t === 'G' ? '地' : j.t}</text>`;
  for (const k of [...m.keys, ...m.encs]) s += `<text x="${r3(f(k.X - 0.6))}" y="${r3(k.Y + 0.9)}" font-size="${fitf(k.l || '', 13, 2.5)}" text-anchor="middle" fill="${c.ink}" stroke="${c.cap}" stroke-width=".7" paint-order="stroke">${esc(k.l || '')}</text>`;
  return s;
}
// 接口的插座和三條銅線（最外面一層，跨在其他線上面，所以畫一圈底色）
function linkSvg(m, f, P, one, c) {
  const K = m.cas.link, L = LINKS[m.cas.kind], w = wallAt(K), X = p => [m.cas.flip ? m.W - p[0] : p[0], p[1]], box = (...a) => P(w.box(...a).map(X)), o = CS.wall, e = L.long - L.back, bg = c.hole === 'none' ? '#fff' : c.hole, rect = (col, ...a) => `<polygon points="${box(...a)}" fill="${col}" stroke="${c.ink}" stroke-width=".3"/>`; let s = `<polygon points="${P(clip('and', [turn(socketGap(m.cas).ring)], [turn(m.form ? m.form.ring : frameRing(m.W, m.H, 3, 0))])[0] || [])}" fill="${bg}" stroke="${c.line}" stroke-width=".3"/>` + rect(c.cap, -L.pin - .8, L.pin + .8, L.back - .2, L.tail) + rect(c.cap, -5, 5, 6.2 - e, 1) + rect(c.cap, -L.fl, L.fl, L.back - L.th, L.back) + rect(c.cap, -L.nut / 2, L.nut / 2, -o - 2, -o) + rect(c.cap, -L.shell, L.shell, -e, 6.2 - e);
  const on = n => !one || one.id === n.id; for (const n of m.lw) s += `<g opacity="${on(n) ? 1 : .3}"><polyline points="${P(n.pts)}" fill="none" stroke="${c.plate}" stroke-width="${n.d + .5}" stroke-linejoin="round"/><polyline points="${P(n.pts)}" fill="none" stroke="${c.link}" stroke-width="${one && on(n) ? n.d + .5 : n.d}" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${r3(f(n.pts[n.pts.length - 1][0]))}" cy="${r3(n.pts[n.pts.length - 1][1])}" r="${one && on(n) ? 1.7 : 1.25}" fill="${c.tin}" stroke="${c.link}" stroke-width=".4"/></g>`;
  const q = X(w.loc(0, 3.1 - e)); return s + `<text x="${r3(f(q[0]))}" y="${r3(q[1] + .8)}" font-size="2.2" text-anchor="middle" fill="${c.ink}">M8</text>`;
}
function plateSvg(m, c) {
  return laserCut(m).map((q, i) => q.t === 'circle' ? `<circle cx="${r3(q.x)}" cy="${r3(q.y)}" r="${r3(q.r)}" fill="${c.hole}" stroke="${c.ink}" stroke-width="${c.sw}"/>` : q.t === 'poly' ? `<path d="${ringD(q.ring)}" fill="${q.hole ? c.hole : c.plate}" stroke="${c.ink}" stroke-width="${c.sw}"/>` : `<rect x="${r3(q.x)}" y="${r3(q.y)}" width="${r3(q.w)}" height="${r3(q.h)}" rx="${q.r}" fill="${i ? c.hole : c.plate}" stroke="${c.ink}" stroke-width="${c.sw}"/>`).join('');
}
// 3D 列印版：鏤空、背面挖空（虛線）、USB 缺口
const SHAPE = new WeakMap(), shapeOf = m => { if (!SHAPE.has(m)) SHAPE.set(m, plateShape(m, +S.set.hw, undefined, +S.set.dw)); return SHAPE.get(m); };
const ringD = (r, f = x => x) => 'M' + r.map(p => r3(f(p[0])) + ' ' + r3(p[1])).join('L') + 'z';
const postSvg = (p, c, f, w, dash) => p.posts.map(q => q.ring ? `<path d="${ringD(q.ring, f)}" fill="${dash ? 'none' : c.line}" stroke="${c.mut}" stroke-width="${w}"${dash}/>` : q.r ? `<circle cx="${r3(f(q.x))}" cy="${r3(q.y)}" r="${q.r}" fill="none" stroke="${c.mut}" stroke-width="${w}"${dash}/>` : `<rect x="${r3(Math.min(f(q.x), f(q.x + q.w)))}" y="${r3(q.y)}" width="${r3(q.w)}" height="${r3(q.h)}" rx=".8" fill="${dash ? 'none' : c.line}" stroke="${c.mut}" stroke-width="${w}"${dash}/>`).join('');
const winSvg = (p, c, f) => `<path d="${[...p.soft, ...(p.cradle ? p.cradle.slots.map(r => softRing(rectRing(r.x, r.y, r.w, r.h), 0, DI.r)) : []), ...p.pico.slot].map(r => ringD(r, f)).join('')}" fill="${c.hole}" stroke="${c.line}" stroke-width=".3"/>`;
function printSvg(m, c) {
  const p = shapeOf(m), st = `stroke="${c.ink}" stroke-width="${c.sw}"`;
  return (p.ring ? `<path d="${ringD(p.ring)}" fill="${c.plate}" ${st}/>` : edgeSvg(m, `fill="${c.plate}" ${st}`)) + `<path d="${p.pico.floors.map(q => ringD(q.o)).join('')}" fill="none" stroke="${c.mut}" stroke-width=".3" stroke-dasharray="1 1"/>` + winSvg(p, c) + (p.cradle ? m.diodes.map(d => diodeSvg(d, m, c, x => x, 1)).join('') : '') + postSvg(p, { ...c, mut: c.line }, x => x, .4, ' ')
    + [...p.holes, ...p.thru].map(h => h.r ? `<circle cx="${r3(h.x)}" cy="${r3(h.y)}" r="${r3(h.r)}" fill="${c.hole}" ${st}/>` : h.a ? `<path d="${ringD(sqRing(h.x + h.w / 2, h.y + h.h / 2, h.w, h.h, h.a))}" fill="${c.hole}" ${st}/>` : `<rect x="${r3(h.x)}" y="${r3(h.y)}" width="${r3(h.w)}" height="${r3(h.h)}" fill="${c.hole}" ${st}/>`).join('');
}
const printing = () => S.set.make === 'print', half = i => isSplit() ? ['左半', '右半'][i] : '定位板';
// 列印前就能看出來的問題
const printWarn = () => { const w = MS.map((m, i) => { if (m.errors.length) return []; const p = shapeOf(m), b = +S.set.bed, o = []; if (!fitsBed(m.W, m.H, b)) o.push(`${m.W.toFixed(0)} × ${m.H.toFixed(0)} mm 放不進 ${b} × ${b} mm 的平台（斜放也不行）。把主控或二極體排移近按鍵，或在「其他設定」換大一點的平台。`); if (p.usb && p.usb.hit) o.push(`USB 插頭前方有${p.usb.hit === 'key' ? '按鍵' : '走線'}，線插不進去。點「主控」按「轉 90°」，或把主控移到板邊。`); if (m.cas) { const [cw, ch] = caseBox(m.cas); if (!fitsBed(cw, ch, b)) o.push(`底殼 ${cw.toFixed(0)} × ${ch.toFixed(0)} mm 放不進 ${b} × ${b} mm 的平台。`); o.push(...m.cas.notes); if (m.cas.out > 12) o.push('有按鍵落在四支腳的範圍外，用力按會翹起來。'); } return o; }); return w.length > 1 && w[0].join() === w[1].join() ? w[0].map(t => '左右兩塊：' + t) : w.flatMap((o, i) => o.map(t => (w.length > 1 ? half(i) + '：' : '') + t)); };
const V = { plate: 'var(--plate)', cap: 'var(--cap)', line: 'var(--line)', ink: 'var(--ink)', mut: 'var(--mut)', row: 'var(--row)', col: 'var(--col)', hole: 'var(--bg)', use: 'var(--bad)', tin: 'var(--cap)', key: 'var(--key)', enc: 'var(--enc)', link: 'var(--link)', dio: 'var(--dio)', sw: .4 };
const F = { plate: '#fff', cap: '#fff', line: '#999', ink: '#111', mut: '#777', row: '#b34d12', col: '#1257a6', hole: 'none', use: '#b00020', tin: '#fff', key: '#7a5a10', enc: '#8a2b7a', link: '#0b6b3a', dio: '#e08a2e', sw: .1 };
const skin = c => S.set.look === 'cu' ? { ...c, col: c.row, key: c.row, enc: c.row, link: c.row } : c;
const file = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${r3(w)}mm" height="${r3(h)}mm" viewBox="0 0 ${r3(w)} ${r3(h)}" font-family="sans-serif">${body}</svg>`;
// 插座凸出板子的那一邊，圖要多留多少
const linkPad = (back, e) => { if (!M.lw || !M.lw.length) return [e, e, e, e]; const K = M.cas.link, L = LINKS[M.cas.kind], o = [0, 0, 0, 0]; for (const t of [7, -7]) { const q = wallAt(K).loc(t, L.back - L.long), x0 = M.cas.flip ? M.W - q[0] : q[0], x = back ? M.W - x0 : x0; o[0] = Math.max(o[0], -x); o[1] = Math.max(o[1], -q[1]); o[2] = Math.max(o[2], x - M.W); o[3] = Math.max(o[3], q[1] - M.H); } return o.map(v => Math.max(e, Math.ceil(v + 1))); };
const outWire = () => { const e = linkPad(S.set.view === 'back', 0); return file(M.W + e[0] + e[2], M.H + 12 + e[1] + e[3], `<g transform="translate(${e[0]} ${e[1]})">` + wireSvg(M, S.set.view === 'back', null, skin(F)) + `<path d="M5 ${r3(M.H + 4)}v4m0-2h50m0-2v4" stroke="#111" stroke-width=".3" fill="none"/><text x="58" y="${r3(M.H + 7)}" font-size="3.2">這段量起來必須是 50 mm，否則列印比例錯誤。${S.set.view === 'back' ? '背面視角' : '正面視角'}　${label()}</text><text x="58" y="${r3(M.H + 11)}" font-size="3.2">紅叉是三腳軸的第三支腳，剪到和軸體底部齊平，不是剪線。</text></g>`); };

// 排列頁裡的定位板：外框、尺寸線、主控、二極體、螺絲孔。單位是 u
function plan(p, i) {
  const m = p.m, x = p.x + OFF[i], v = n => r3(n / U), X = n => r3(x + n / U), Y = n => r3(p.y + n / U), c = m.mcu, name = isSplit() ? ['左半', '右半'][i] : '';
  const box = (bx, by, bw, bh, t, col) => `<rect x="${X(bx)}" y="${Y(by)}" width="${v(bw)}" height="${v(bh)}" rx=".06" fill="var(--cap)" stroke="${col}" stroke-width=".03" stroke-dasharray=".12 .08"/><text x="${X(bx + bw / 2)}" y="${Y(by + bh / 2 + 2)}" font-size=".3" text-anchor="middle" fill="${col}">${t}</text>`;
  let s = `<g data-plate="${i}" style="pointer-events:none">${m.form ? `<path d="${ringD(m.form.ring.map(q => [x + q[0] / U, p.y + q[1] / U]))}"` : `<rect x="${r3(x)}" y="${r3(p.y)}" width="${r3(p.w)}" height="${r3(p.h)}" rx=".16"`} fill="var(--plate)" stroke="var(--row)" stroke-width=".05"/>`;
  s += m.cut.filter(q => q.t === 'circle' && q.r < 2).map(q => `<circle cx="${X(q.x)}" cy="${Y(q.y)}" r="${v(q.r)}" fill="var(--bg)" stroke="var(--mut)" stroke-width=".02"/>`).join('');
  s += `<g data-mcu="${i}" style="pointer-events:auto;cursor:move">` + box(c.x, c.y, c.w, c.h, '主控', 'var(--ink)') + '</g>';
  if (m.box) { const d = m.box; s += `<g data-bank="${i}" style="pointer-events:auto;cursor:move">` + box(d.x, d.y, d.w, d.h, '', 'var(--dio)') + `<text ${d.w > d.h ? `x="${X(d.x + d.w / 2)}" y="${Y(d.y + d.h / 2 + 2)}"` : `transform="translate(${X(d.x + d.w / 2 + 2)} ${Y(d.y + d.h / 2)}) rotate(-90)"`} font-size=".3" text-anchor="middle" fill="var(--ink)">二極體</text></g>`; }
  const l = r3(x), r = r3(x + p.w), T = r3(p.y), B = r3(p.y + p.h), line = `stroke="var(--row)" stroke-width=".03" fill="none"`;
  s += `<path d="M${l} ${r3(p.y - .3)}v.2M${r} ${r3(p.y - .3)}v.2M${l} ${r3(p.y - .2)}H${r}M${r3(x - .3)} ${T}h.2M${r3(x - .3)} ${B}h.2M${r3(x - .2)} ${T}V${B}" ${line}/>`;
  s += `<text x="${r3(x + p.w / 2)}" y="${r3(p.y - .33)}" font-size=".36" font-weight="700" text-anchor="middle" fill="var(--row)">${name}定位板　寬 ${m.W.toFixed(1)} mm</text><text transform="translate(${r3(x - .33)} ${r3(p.y + p.h / 2)}) rotate(-90)" font-size=".36" font-weight="700" text-anchor="middle" fill="var(--row)">高 ${m.H.toFixed(1)} mm</text>`;
  return s + '</g>';
}
// 3D 列印的板子有沒有二極體夾座
const clipped = () => S.set.make === 'print' && M && !M.errors.length && !!shapeOf(M).cradle;
// 定位板與走線頁上可拖曳的二極體框
const bankHit = back => { const d = M.box; if (!d) return ''; const x = back ? M.W - d.x - d.w : d.x; return `<g data-bank="1" style="cursor:move"><rect x="${r3(x)}" y="${r3(d.y)}" width="${r3(d.w)}" height="${r3(d.h)}" rx="1.5" fill="var(--dio)" fill-opacity="${S.tab === 2 && !clipped() ? .2 : 0}" stroke="var(--dio)" stroke-width=".5" stroke-dasharray="2 1"/>${S.tab === 2 && !clipped() ? `<text ${d.w > d.h ? `x="${r3(x + d.w / 2)}" y="${r3(d.y + d.h / 2 + 1.2)}"` : `transform="translate(${r3(x + d.w / 2 + 1.2)} ${r3(d.y + d.h / 2)}) rotate(-90)"`} font-size="3.4" text-anchor="middle" fill="var(--ink)">二極體</text>` : ''}</g>`; };
// ---- 走線頁：縮放、節點把手 ----
const wkey = n => cur() + '|' + n.id, mirror = () => S.tab === 3 && S.set.view === 'back', fx = x => mirror() ? M.W - x : x;
// 放開之後畫面不亂跳：內容還在視野內就完全不動，超出才往外擴，縮小很多才重新對準
let FIT = null;
function fitView(key, t) {
  const st = $('stage'), A = st.clientWidth / (parseFloat(getComputedStyle(st).maxHeight) || 600), wide = ([x, y, w, h]) => w / h < A ? [x - (h * A - w) / 2, y, h * A, h] : [x, y, w, h];
  const b = FIT && FIT.key === key ? FIT.b : null, e = .02;
  if (b && t[0] >= b[0] - e && t[1] >= b[1] - e && t[0] + t[2] <= b[0] + b[2] + e && t[1] + t[3] <= b[1] + b[3] + e && Math.max(t[2] / b[2], t[3] / b[3]) > .75) return b;
  const x = b ? Math.min(b[0], t[0]) : t[0], y = b ? Math.min(b[1], t[1]) : t[1], u = b && Math.max(t[2] / b[2], t[3] / b[3]) > .75 ? [x, y, Math.max(b[0] + b[2], t[0] + t[2]) - x, Math.max(b[1] + b[3], t[1] + t[3]) - y] : t;
  FIT = { key, b: wide(u) }; return FIT.b;
}
// 定位板頁與走線頁的視野，以按鍵區左上角為原點記錄
function zoomBox() {
  if (drag?.part) return; const e = S.tab === 3 ? linkPad(mirror(), 2) : [2, 2, 2, 2], X = dispX(M), Y = M.block.y, key = `${S.tab}|${cur()}|${mirror()}`, b = fitView(key, [-e[0] - X, -e[1] - Y, M.W + e[0] + e[2], M.H + e[1] + e[3]]), k = S.tab === 3 ? Z.k : 1;
  if (Z.ref?.key === key) { Z.x += X - Z.ref.X; Z.y += Y - Z.ref.Y; } Z.ref = { key, X, Y };
  const w = b[2] / k, h = b[3] / k, x = b[0] + X, y = b[1] + Y, cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (k <= 1) { Z.x = x + b[2] / 2; Z.y = y + b[3] / 2; }
  Z.x = cl(Z.x, x + w / 2, x + b[2] - w / 2); Z.y = cl(Z.y, y + h / 2, y + b[3] - h / 2);
  $('stage').setAttribute('viewBox', [Z.x - w / 2, Z.y - h / 2, w, h].map(r3).join(' '));
}
const pxmm = () => $('stage').getScreenCTM()?.a || 5; // 螢幕上 1 mm 有幾個像素
function handles(n) {
  const k = pxmm(), R = Math.max(.7, 6 / k), hit = Math.max(1.2, 13 / k), warn = drag && drag.wire ? FA : CK && CK.man || [];
  let s = '';
  if (n) {
    const ns = nodes(M, n);
    for (let i = 1; i < ns.length; i++) { const a = ns[i - 1], b = ns[i], L = Math.hypot(a.x - b.x, a.y - b.y); if (L * k < 44) continue; const x = r3(fx((a.x + b.x) / 2)), y = r3((a.y + b.y) / 2), q = r3(R * .95); s += `<g data-sg="${i}" style="cursor:move"><circle cx="${x}" cy="${y}" r="${r3(hit)}" fill="transparent"/><path d="M${x} ${r3(y - q)}l${q} ${q}l${-q} ${q}l${-q} ${-q}z" fill="var(--bg)" stroke="var(--ink)" stroke-width="${r3(1.5 / k)}"/></g>`; }
    ns.forEach((q, i) => { const x = r3(fx(q.x)), y = r3(q.y), z = r3(R * .8);
      s += q.f ? `<rect x="${r3(x - z)}" y="${r3(y - z)}" width="${r3(z * 2)}" height="${r3(z * 2)}" fill="var(--mut)" stroke="var(--bg)" stroke-width="${r3(1 / k)}" style="pointer-events:none"/>`
        : `<g data-nd="${i}" style="cursor:grab"><circle cx="${x}" cy="${y}" r="${r3(hit)}" fill="transparent"/><circle cx="${x}" cy="${y}" r="${r3(R)}" fill="${i === nsel ? 'var(--row)' : 'var(--bg)'}" stroke="var(--ink)" stroke-width="${r3(2 / k)}"/></g>`; });
  }
  for (const q of warn) s += `<circle cx="${r3(fx(q.x))}" cy="${r3(q.y)}" r="${r3(Math.max(1.8, 12 / k))}" fill="none" stroke="var(--bad)" stroke-width="${r3(3 / k)}" style="pointer-events:none"/>`;
  return s;
}
// 對稱時，一半的手動走線鏡射到另一半同名的線。焊點用另一半自己的，與焊點對齊的轉折點跟著焊點走
function twinWire(h, n, ns, r) {
  if (!sym()) return; const a = MS[h], b = MS[1 - h], t = b.nets?.find(q => q.id === n.id); if (!t) return;
  const own = nodes(b, { ...t, ns: null }).filter(q => q.f), src = ns.filter(q => q.f); if (own.length !== src.length) return;
  let i = 0; const out = ns.map(q => {
    if (q.f) return { ...own[i++] }; const near = v => { const c = [src[i - 1], src[i]].map((z, j) => [z, own[i - 1 + j]]).filter(z => z[0]); return c.find(z => Math.abs(z[0][v] - q[v]) < .03); }, x = near('x'), y = near('y');
    return { x: x ? x[1].x : a.W - q.x, y: y ? y[1].y : q.y, ...(q.r === 0 ? { r: 0 } : {}) };
  });
  S.wires[(1 - h) + '|' + n.id] = packWire(out, r);
}
const saveWire = (n, ns, r, was) => { undo.push(was || snap()); if (undo.length > 100) undo.shift(); redo = []; S.wires[wkey(n)] = packWire(ns, r); twinWire(cur(), n, ns, r); refresh(); };
const segAt = (ns, x, y) => { let bi = 1, bd = Infinity; for (let i = 1; i < ns.length; i++) { const d = ptSeg([x, y], [ns[i - 1].x, ns[i - 1].y], [ns[i].x, ns[i].y]); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; };
// 點一下：點到已選的線就加轉折點，點到別條線就改選那條
function pick(x, y) {
  const tol = Math.max(1, 10 / pxmm()), dist = n => n.pts.reduce((m, q, i) => i ? Math.min(m, ptSeg([x, y], n.pts[i - 1], q)) : m, Infinity), all = wires(M), sel = S.net >= 0 && all[S.net];
  const best = all.map((n, i) => [dist(n) - (n.hi ? .1 : n.kind === 'link' ? .2 : 0) - (n === sel ? .3 : 0), i]).sort((a, b) => a[0] - b[0])[0];
  if (!best || best[0] > tol) { if (nsel >= 0) { nsel = -1; draw(); } return false; }
  S.op = 'wire'; if (best[1] !== S.net) { S.net = best[1]; nsel = -1; draw(); keep(); return true; }
  if (sel.kind === 'link') return true; const ns = nodes(M, sel), [i] = segAt(ns, x, y), a = ns[i - 1], b = ns[i], L = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = L ? ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / L : 0;
  if (L * t * t < 1 || L * (1 - t) * (1 - t) < 1) { draw(); return true; }
  ns.splice(i, 0, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); nsel = i; saveWire(sel, ns, sel.r); return true;
}
const half5 = v => Math.round(v * 2) / 2;
// 拖曳節點或線段；靠近左右鄰點的水平或垂直位置時會自動對齊
function bend(d, x, y) {
  const n = M.nets[S.net], ns = d.ns.map(q => ({ ...q })), dx = x - d.x, dy = y - d.y, cl = (v, m) => Math.max(2, Math.min(m - 2, v)), tol = Math.max(.5, 6 / pxmm());
  const put = (q, nx, ny, nb) => { q.x = cl(half5(nx), M.W); q.y = Math.min(cl(half5(ny), M.H), M.low - LOWW); for (const t of nb) if (t) { if (Math.abs(t.x - nx) < tol) q.x = t.x; if (Math.abs(t.y - ny) < tol) q.y = t.y; } delete q.r; };
  if (d.wire === 'nd') { const q = d.ns[d.i]; put(ns[d.i], q.x + dx, q.y + dy, [ns[d.i - 1], ns[d.i + 1]]); nsel = d.i; }
  else {
    const a = d.ns[d.i - 1], b = d.ns[d.i];
    if (!a.f && !b.f) { // 整段平行移動
      const L = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L; let m = half5(dx * nx + dy * ny);
      for (const [q, t] of [[a, d.ns[d.i - 2]], [b, d.ns[d.i + 1]]]) if (t) { const g = (t.x - q.x) * nx + (t.y - q.y) * ny; if (Math.abs(g - m) < tol) m = g; }
      for (const i of [d.i - 1, d.i]) { ns[i].x = cl(d.ns[i].x + nx * m, M.W); ns[i].y = cl(d.ns[i].y + ny * m, M.H); } nsel = -1;
    } else { const q = {}; put(q, (a.x + b.x) / 2 + dx, (a.y + b.y) / 2 + dy, [a, b]); ns.splice(d.i, 0, q); nsel = d.i; }
  }
  d.out = ns; CKEY = ''; setWire(M, n, ns, n.r); FA = faults(M, n.id); draw();
}
// 鍵位設定的提醒：只講會讓鍵盤不能用的事
function advice() {
  const all = LT.flatMap(L => S.keys.flatMap(k => slots(k).map(q => [L, codeOf(k, L, q), k]))), out = [], ks = S.keys.filter(k => !isEnc(k) && codeOf(k) === NO), to = (c, r) => { const m = r.exec(c); return m ? +m[1] : 0; };
  if (ks.length) { const o = ks.map(k => k.o).filter(Boolean); out.push(`有 ${ks.length} 顆鍵還沒選功能（虛線框）${o.length ? `，其中 ${o.slice(0, 5).map(t => `「${t}」`).join('')}在清單裡沒有對應的鍵` : ''}。`); }
  for (const n of [1, 2, 3]) {
    const used = all.some(q => q[0] === n && q[1] !== TR);
    if (used && !all.some(q => to(q[1], /^(?:MO|TG|OSL|LT)\((\d)/) === n)) out.push(`第 ${n} 層放了鍵，但沒有任何鍵能切過去，請到「圖層」分類放一顆「層${n}」。`);
    if (all.some(q => to(q[1], /^TG\((\d)/) === n) && !S.keys.some(k => slots(k).some(q => codeOf(k, n, q) === `TG(${n})` || (codeOf(k, n, q) === TR && codeOf(k, 0, q) === `TG(${n})`)))) out.push(`第 ${n} 層鎖住後沒有鍵能回來，請在第 ${n} 層也放一顆「鎖層${n}」。`);
  }
  const odd = [...new Set(all.map(q => q[1]).filter(c => c !== NO && c !== TR && !CODE[c]))]; if (odd.length) out.push(`舊的自訂鍵碼 ${odd.join('、')} 不在清單裡，匯出時照原樣輸出。`);
  return out.join('');
}
// 鍵位面板：先點鍵，再點鍵位
function palette(k) {
  const L = S.lay, en = !!k && isEnc(k), q = en ? S.slot : 'c', now = k ? codeOf(k, L, q) : '';
  document.querySelectorAll('[data-l]').forEach((b, i) => { b.setAttribute('aria-pressed', i === L); const n = S.keys.filter(t => slots(t).some(z => ![TR, NO].includes(codeOf(t, i, z)))).length; b.textContent = `第 ${i} 層・${n} 鍵`; });
  const box = $('caps'); if (box.dataset.now !== S.cat) { box.dataset.now = S.cat; box.className = S.cat === 'lay' ? 'lay' : ''; box.innerHTML = CATS.find(c => c[0] === S.cat)[2].map(([c, t, d]) => `<button data-c="${esc(c)}" title="${esc(d)}"><b>${esc(t)}</b>${S.cat === 'lay' ? `<small>${esc(d)}</small>` : ''}</button>`).join(''); }
  const where = {}; for (const t of S.keys) for (const i of LT) for (const z of slots(t)) (where[codeOf(t, i, z)] ??= new Set()).add(i);
  document.querySelectorAll('[data-g]').forEach(b => { const c = CATS.find(t => t[0] === b.dataset.g); b.setAttribute('aria-pressed', c[0] === S.cat); b.textContent = c[1]; b.title = `已放 ${c[2].filter(t => where[t[0]]).length}/${c[2].length}`; });
  for (const b of box.children) { const c = b.dataset.c, u = where[c]; b.setAttribute('aria-pressed', c === now); if (u) b.dataset.u = [...u].sort().join(' '); else delete b.dataset.u; }
  box.classList.toggle('idle', !k); $('noneb').hidden = !k; $('trns').hidden = !L; $('knob').hidden = !en; $('who').className = '';
  if (en) { for (const [z, t] of SL) { const b = document.querySelector(`[data-s=${z}]`); b.setAttribute('aria-pressed', z === q); b.textContent = `${t}：${say(codeOf(k, L, z))}`; } const p = pairOf(k, L); $('er').value = p < 0 ? '' : p; $('ed').value = String(k.dia); }
  const d = CODE[now] && CODE[now][2] !== CODE[now][1] ? `（${CODE[now][2]}）` : '';
  $('who').textContent = !k ? (S.done || '點圖上的一顆鍵或旋鈕，再點下面的鍵位。') : en ? `第 ${L} 層，旋鈕「${SL.find(t => t[0] === q)[1]}」，目前是「${say(now)}」${d}。` : `第 ${L} 層${L ? `（第 0 層是「${say(codeOf(k))}」）` : ''}，目前是「${say(now)}」${d}。點鍵位後自動跳到下一顆。`;
}
// 由左到右、由上到下的下一顆鍵；最後一顆之後不再繞回，避免蓋掉前面設好的
const nextKey = k => {
  const row = t => { const m = MS[isSplit() ? t.h : 0], q = m && !m.errors.length && m.keys.find(z => z.id === t.id); return q ? q.row : Math.floor(t.y + .45); };
  const o = S.keys.filter(t => !isEnc(t)).map(t => [row(t), at(t), t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(t => t[2]); return o[o.indexOf(k) + 1];
};
const setCode = c => {
  const k = one(); if (!k) { $('who').className = 'bad'; return; }
  const q = isEnc(k) ? S.slot : 'c'; push(); (k[q] ??= [])[S.lay] = c; for (let i = 0; i < S.lay; i++) k[q][i] ??= i ? TR : NO;
  if (!isEnc(k)) { k.l = lab(codeOf(k)); if (codeOf(k) !== NO) delete k.o; }
  if (isEnc(k)) { const o = slots(k), n = o[o.indexOf(q) + 1]; if (n) S.slot = n; else { S.sel = null; S.slot = 'tl'; S.done = '這顆旋鈕設定完了。點下一顆鍵或旋鈕繼續。'; } }
  else { const n = nextKey(k); S.sel = n ? n.id : null; if (!n) S.done = '已經設定到最後一顆鍵。點任何一顆可以再改。'; }
  S.set.preset = ''; refresh(); S.done = '';
};
function draw() {
  for (const e of document.querySelectorAll('[data-p]')) e.hidden = !e.dataset.p.includes(S.tab);
  for (const e of document.querySelectorAll('[data-m]')) e.hidden = S.tab !== 2 || e.dataset.m !== S.set.make;
  if (S.tab === 2 && !printing()) $('holes').parentElement.hidden = true; // 雷射切割的板子不鏤空
  if (S.op === 'wire' && S.tab !== 3 || S.op === 'case' && (S.tab % 2 || !printing())) S.op = '';
  for (const e of document.querySelectorAll('[data-q]')) e.hidden = !e.dataset.q.split(' ').includes(S.op);
  for (const e of document.querySelectorAll('[data-o]')) e.setAttribute('aria-expanded', e.dataset.o === S.op);
  for (const e of document.querySelectorAll('[data-t]')) e.setAttribute('aria-selected', +e.dataset.t === S.tab);
  for (const k in S.set) if (document.activeElement !== $(k)) $(k).value = S.set[k];
  const mc = S.mcu[cur()], top = lieOf(mc), type = (i, v) => { if (document.activeElement !== $(i)) $(i).value = v; }; $('hl').hidden = !isSplit() || S.tab === 1 || S.tab === 4; for (const i of ['side', 'bs']) for (const q of $(i).options) if (SIDE[q.value]) q.textContent = sideName(q.value); for (const q of $('usb').options) q.textContent = '朝' + usbName(q.value); $('side').value = mc.side; $('usb').value = mc.usb;
  $('syml').hidden = !isSplit() || S.tab !== 1; $('symn').hidden = !isSplit() || (!note2 && !/還不能/.test(symText())); $('mcut').textContent = (isSplit() ? half(cur()) : '') + '主控'; $('bankt').textContent = (isSplit() ? half(cur()) : '') + '二極體'; $('boardl').hidden = $('board').options.length < 2; if (isSplit()) $('symn').textContent = symText();
  $('midb').hidden = isSplit(); $('midb').disabled = mc.side === 'top' && !!M && !M.errors.length && Math.abs(M.mcu.gx) < .02; $('mgxl').textContent = top ? '左右（mm，0 置中）' : '離按鍵（mm）'; $('mgyl').textContent = top ? '離按鍵（mm）' : '上下（mm）'; ['t', 'c', 'b'].forEach((v, i) => { $('mal').options[i + 2].textContent = (top ? ['齊按鍵左緣', '左右置中', '齊按鍵右緣'] : ['齊按鍵上緣', '上下置中', '齊按鍵下緣'])[i]; });
  if (M && !M.errors.length) { type('mgx', r3(M.mcu.gx)); type('mgy', r3(M.mcu.gy)); $('mal').value = mc.gx == null && mc.gy == null ? '0' : Object.entries(aligns(M)).find(([, v]) => Math.abs(v - (top ? M.mcu.gx : M.mcu.gy)) < .02)?.[0] || ''; }
  $('bankbar').hidden = S.set.dio !== 'bank'; $('bs').value = mc.bs || 'auto'; if (M?.box) { type('bgx', r3(M.box.gx)); type('by', r3(M.box.by)); } $('bgxl').textContent = '離按鍵（mm）'; $('byl').textContent = M?.vert ? '左右（mm，0 置中）' : '上下（mm）'; $('b0').disabled = !(mc.bs !== 'top' || mc.bx || mc.by || mc.bgx != null); showBest();
  caseInfo(); $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  $('desk').classList.toggle('one', S.tab === 1); const st = $('stage'), ov = clash(), bad = new Set(ov.flat().map(k => k.id)), msg = $('msg'); msg.className = ''; st.toggleAttribute('hidden', S.tab === 4); $('c3').hidden = S.tab !== 4; if (S.tab === 4) return draw3(msg);
  if (S.tab === 1) {
    const shown = S.set.plate === '1';
    if (!drag || drag.part) {
      const was = OFF[1], gap = PL[0] && PL[1] ? PL[1].x + was - PL[0].x - PL[0].w : 0; // 兩塊板的間距還合適就不動右半；要動時一次移整數 u，不影響吸附
      if (!shown || !isSplit()) OFF = [0, 0]; else if (PL[0] && PL[1] && (!FIT || gap < 1 || gap > 3.6)) OFF = [0, Math.max(0, Math.ceil(PL[0].x + PL[0].w + 1.4 - PL[1].x))];
      if (drag?.h && OFF[1] !== was) { S.vb[0] += OFF[1] - was; drag.X0 += OFF[1] - was; if (FIT) FIT.b[0] += OFF[1] - was; }
    }
    if (!drag) {
      const ps = shown ? PL.map((p, i) => p && { x: p.x + OFF[i] - .7, y: p.y - .7, r: p.x + OFF[i] + p.w, b: p.y + p.h }).filter(Boolean) : [], g = ps.length ? .3 : 1;
      const sp = S.keys.map(k => { const q = spanOf(k), o = OFF[k.h || 0]; return [q[0] + o, q[1], q[2] + o, q[3]]; }), xs = [...sp.map(q => q[0]), ...ps.map(p => p.x)], ys = [...sp.map(q => q[1]), ...ps.map(p => p.y)], a = Math.min(...(ps.length ? [] : [0]), ...xs) - g, b = Math.min(...(ps.length ? [] : [0]), ...ys) - g;
      S.vb = fitView(`1|${shown}|${isSplit()}`, [a, b, Math.max(8, ...sp.map(q => q[2]), ...ps.map(p => p.r)) + g - a, Math.max(3, ...sp.map(q => q[3]), ...ps.map(p => p.b)) + g - b]).map(r3);
    }
    const [a, b, w, h] = S.vb; st.setAttribute('viewBox', S.vb.join(' '));
    const weak = firmBad(); let s = ''; for (let i = Math.ceil(a); i <= a + w; i++) s += `<path d="M${i} ${b}v${h}" stroke="var(--line)" stroke-width=".01"/>`;
    for (let i = Math.ceil(b); i <= b + h; i++) s += `<path d="M${a} ${i}h${w}" stroke="var(--line)" stroke-width=".01"/>`;
    if (shown) s += PL.map((p, i) => p ? plan(p, i) : '').join('');
    s += S.keys.filter(isEnc).map(k => { const on = k.id === S.sel, r = knobR(k) / U; return `<g class="key" data-k="${k.id}"><circle cx="${r3(at(k) + .5)}" cy="${k.y + .5}" r="${r3(r)}" fill="${on ? 'var(--sel)' : isSplit() && k.h ? 'var(--h1)' : shown ? 'var(--cap)' : 'var(--plate)'}" stroke="${bad.has(k.id) ? 'var(--bad)' : weak.has(k.id) ? 'var(--dio)' : 'var(--enc)'}" stroke-width="${bad.has(k.id) || weak.has(k.id) || on ? .06 : .035}"/><path d="M${r3(at(k) + .5)} ${r3(k.y + .5 - r + .05)}v.14" stroke="var(--enc)" stroke-width=".05"/>${face(k)}</g>`; }).join('');
    const tm = new Set(team().map(k => k.id)), on = k => tm.has(k.id);
    s += S.keys.filter(k => !isEnc(k)).map(k => `<g class="key" data-k="${k.id}"${k.a ? ` transform="rotate(${k.a} ${r3(at(k) + k.w / 2)} ${r3(k.y + .5)})"` : ''}><rect x="${r3(at(k) + .03)}" y="${k.y + .03}" width="${k.w - .06}" height=".94" rx=".14" fill="${on(k) ? 'var(--sel)' : isSplit() && k.h ? 'var(--h1)' : shown ? 'var(--cap)' : 'var(--plate)'}" stroke="${bad.has(k.id) ? 'var(--bad)' : on(k) ? 'var(--row)' : weak.has(k.id) ? 'var(--dio)' : 'var(--mut)'}" stroke-width="${bad.has(k.id) || on(k) ? .05 : weak.has(k.id) ? .07 : .02}"${codeOf(k) === NO ? ' stroke-dasharray=".08 .05"' : ''}/>${face(k)}</g>`).join('') + knob();
    st.innerHTML = s; guides();
    const k = S.keys.find(q => q.id === S.sel), mx = Math.min(...S.keys.map(q => q.x)), my = Math.min(...S.keys.map(q => q.y));
    for (const i of ['kx', 'ky', 'kw', 'del']) $(i).disabled = !k; $('half').hidden = !isSplit(); $('half').disabled = !k || sym() === 2 || tm.size > 1; $('multi').setAttribute('aria-pressed', multi);
    const put = (i, v) => { if (document.activeElement !== $(i)) $(i).value = v; };
    put('kx', k ? r3(k.x - mx) : ''); put('ky', k ? r3(k.y - my) : ''); put('ka', k ? k.a || 0 : ''); if (k && ![...$('kw').options].some(o => +o.value === k.w)) $('kw').add(new Option(k.w + 'u', k.w)); $('kw').value = k ? k.w : '';
    const en = !!k && isEnc(k); $('kwl').hidden = en; $('kab').hidden = en && tm.size < 2; $('ekey').hidden = !k; if (!drag) palette(k); if (tm.size > 1 && !drag) $('who').textContent = `已選 ${tm.size} 顆，會一起拖、一起轉、一起刪除。點鍵位只改最後點的那一顆。`;
    const nk = S.keys.filter(isEnc).length;
    const off = S.keys.filter(q => !q.a && Math.abs(q.w / snapv() - Math.round(q.w / snapv())) > 1e-6);
    if (ov.length) { msg.className = 'bad'; msg.textContent = `有 ${ov.length} 處重疊，紅框處必須移開${ov.flat().some(isEnc) ? '，或把旋鈕帽改小' : ''}。`; }
    else msg.textContent = `${S.keys.length - nk} 顆鍵${nk ? `、${nk} 顆旋鈕` : ''}，沒有重疊。` + (isSplit() ? (sym() ? symText().replace(/：外框、軸孔.*/, '。') : '') + (S.keys.some(q => q.w >= 6) ? '長空白鍵會整顆歸到一半，請改成兩顆短鍵。' : '') : '') + (off.length ? `其中 ${off.length} 顆的寬度不是 ${snapv()}u 的整數倍，旁邊會留下縫。` : '');
    if (!ov.length) {
      const er = MS.map((m, i) => m.errors.length ? `${isSplit() ? ['左半', '右半'][i] : ''}定位板算不出來：${m.errors.join(' ').replace(isSplit() ? '、改成分離式' : '', '')}` : '').filter(Boolean);
      if (er.length) { msg.className = 'bad'; msg.textContent = er.join(' '); if (!drag) addFix(MS.map((m, h) => /二極體放在|擠不進|單鍵線/.test(m.errors.join()) ? { h } : null).filter(Boolean)); }
      else msg.textContent += `銅線共 ${copper(MS).toFixed(1)} m。` + (shown ? '' : '定位板 ' + MS.map((m, i) => `${isSplit() ? ['左半', '右半'][i] + ' ' : ''}${m.W.toFixed(1)} × ${m.H.toFixed(1)} mm`).join('，') + '。') + advice() + firmText(true);
      if (!er.length && !drag) wireNote();
    } else msg.textContent += '移開之前，定位板無法計算。';
    $('snapnote').textContent = '挪動單位建議用 0.25u。標準鍵帽寬度（1.25u、1.75u、2.25u 等）都是 0.25u 的倍數，可以緊密排列。0.1u 對不齊這些寬度，會留下 0.05u（0.95 mm）的縫，只適合全部用 1u、1.5u 或 2u 的配列。';
    return;
  }
  if (!M || M.errors.length) { st.innerHTML = ''; st.setAttribute('viewBox', '0 0 100 8'); msg.className = 'bad'; msg.textContent = M ? label() + (label() ? '：' : '') + M.errors.join(' ') : ''; $('dim').innerHTML = $('nets').innerHTML = ''; return; }
  zoomBox();
  if (S.tab === 2) {
    const weak = firmBad(), u = M.mcu;
    let svg = (printing() ? printSvg : plateSvg)(M, V) + M.encs.map(k => `<circle cx="${r3(k.X)}" cy="${r3(k.Y)}" r="${r3(knobR(k))}" fill="none" stroke="var(--enc)" stroke-width=".4" stroke-dasharray="1.5 1"/>`).join('');
    svg += M.keys.map(k => `<rect x="${r3(k.X - k.w * U / 2 + .5)}" y="${r3(k.Y - U / 2 + .5)}" width="${r3(k.w * U - 1)}" height="${r3(U - 1)}" rx="2"${k.a ? ` transform="rotate(${k.a} ${r3(k.X)} ${r3(k.Y)})"` : ''} fill="none" stroke="var(--${weak.has(k.id) ? 'dio' : 'mut'})" stroke-width="${weak.has(k.id) ? 1.2 : .3}"${weak.has(k.id) ? '' : ' stroke-dasharray="1.2 1"'}/>`).join('') + [...M.keys, ...M.encs].map(k => `<text x="${r3(k.X)}" y="${r3(k.Y + 1.2)}" font-size="3.4" text-anchor="middle" fill="var(--mut)">${esc(k.l || '')}</text>`).join('');
    svg += `<rect data-mcu="1" style="cursor:move" x="${r3(u.x)}" y="${r3(u.y)}" width="${u.w}" height="${u.h}" rx="1" fill="var(--sel)" fill-opacity=".5" stroke="var(--row)" stroke-width=".5" stroke-dasharray="2 1"/><text x="${r3(u.x + u.w / 2)}" y="${r3(u.y + u.h / 2)}" font-size="3.4" text-anchor="middle" fill="var(--ink)">主控</text>` + bankHit(false);
    st.innerHTML = svg; hold(); guides();
    const sb = M.keys.filter(k => k.w >= 2).length;
    msg.textContent = `${label() || '定位板'} ${M.W.toFixed(1)} × ${M.low.toFixed(1)} mm${printing() ? `，鏤空 ${(shapeOf(M).open * 100).toFixed(0)}%` : ''}。${isSplit() ? '左右' : ''}銅線共 ${copper(MS).toFixed(1)} m。主控${M.box ? '和二極體排' : ''}可以直接拖曳。`;
    if (printing()) { const w = [...printWarn(), firmText(true)].filter(Boolean); if (w.length) { msg.className = 'bad'; msg.textContent = w.join(' '); } }
    $('dim').innerHTML = [['外框', `${M.W.toFixed(1)} × ${M.low.toFixed(1)} mm`], ['下緣', `最下面的鍵帽到外殼 ${lipOf(M).toFixed(1)} mm`], ['軸孔', `${M.keys.length} 個，${printing() ? (+S.set.hw).toFixed(1) + ' × ' + (+S.set.hw).toFixed(1) : '14 × 14'} mm`], ...(printing() ? [['厚度', `板 ${THICK} mm，軸孔四周 ${LIP} mm`], ['支撐柱', `${shapeOf(M).posts.length} 根，柱底離正面 ${TALL} mm`], ...(clipped() ? [['二極體窗口', `寬 ${2 * DI.slot} mm，玻璃低於板面 1.7 mm，夾槽寬 ${(+S.set.dw).toFixed(1)} mm`]] : []), ['鏤空', `${(shapeOf(M).open * 100).toFixed(0)}%（不含軸孔）`], ...(M.cas ? [['穩固度', M.cas.firm ? `最軟的鍵按 3 公斤下沉 ${M.cas.firm.mm.toFixed(1)} mm（${M.cas.firm.soft.length ? '偏軟' : '足夠'}，上限 ${MAT.ok} mm）` : '計算中'], ['底殼', `高 ${M.cas.D.toFixed(1)} mm（不含腳），底面厚 ${M.cas.th} mm、鏤空 ${M.cas.floor ? (M.cas.floor.open * 100).toFixed(0) : 48}%，${caseBox(M.cas).map(v => v.toFixed(0)).join(' × ')} mm`]] : []), S.set.holes === 'bone' ? ['骨架', `外框寬 ${RIM} mm，洞和洞之間最窄 ${PM.strut} mm`] : ['肋條', `外框寬 ${RIM} mm，肋條寬 ${RIB} mm`], ['用料', `實心 ${shapeOf(M).cm3.toFixed(0)} cm³`]] : []), ...(M.encs.length ? [['旋鈕孔', `${M.encs.length} 個，直徑 ${printing() ? (7.4 + +S.set.hw - 14).toFixed(1) : 7.2} mm`]] : []), ...(sb ? [['2u 以上的鍵', `${sb} 顆，沒有衛星軸，只靠一顆軸`]] : []), ['螺絲孔', '直徑 2.2 mm'], ['1u 間距', '19.05 mm']].map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('');
  } else {
    const only = S.net >= 0 ? S.net : null, far = !!M.vert, n = only != null && wires(M)[only], wd = drag && drag.wire, own = n && n.kind !== 'link', cutmm = cutOf; // 單鍵線接的是離板上緣較遠的那支軸腳
    st.innerHTML = wireSvg(M, S.set.view === 'back', only, { ...skin(V), win: printing() ? f => winSvg(shapeOf(M), V, f) + (S.set.view === 'back' ? postSvg(shapeOf(M), V, f, .3, '') : '') : null }) + bankHit(S.set.view === 'back') + handles(own && n);
    hold(); guides(); $('wr').value = String(n ? n.r ?? M.round : M.round); $('wr').disabled = !own;
    for (const e of document.querySelectorAll('.w1')) e.hidden = !own; $('wiret').textContent = n ? netName(n) : '走線'; $('allw').hidden = $('prev').hidden = !n;
    $('wdel').disabled = !(own && nsel >= 0); $('wauto').disabled = !(own && S.wires[wkey(n)]); $('wall').hidden = !Object.keys(S.wires).some(q => q.startsWith(cur() + '|'));
    $('zo').hidden = $('zf').hidden = Z.k <= 1; $('zi').disabled = Z.k >= 8;
    if (wd) { if (FA.length) { msg.className = 'bad'; msg.textContent = `${netName(n)} ${FA[0].t}。`; } else msg.textContent = `${netName(n)} 這個走法可以。圖面長 ${n.len.toFixed(0)} mm。`; return; }
    else if (!CK) msg.textContent = '';
    else if (!CK.ok) { msg.className = 'bad'; msg.textContent = '走線不合格，不可照圖焊接：' + (CK.man.length ? CK.man.slice(0, 3).map(q => `${netName(M.nets.find(t => t.id === q.net))} ${q.t}`).join('；') + (CK.man.length > 3 ? `；另外還有 ${CK.man.length - 3} 處` : '') + '。拖開紅圈處，或按「恢復自動」。' : [stuckNote(M), CK.same && `同層線交叉 ${CK.same} 處`, CK.minJ < CK.need && `線到其他焊點最近 ${CK.minJ.toFixed(1)} mm（需 ${CK.need.toFixed(1)}）`, CK.gap < CK.needGap && `同層線中心距最近 ${CK.gap.toFixed(1)} mm（需 ${CK.needGap.toFixed(1)}）`, CK.minX < 2 && `交叉點離焊點最近 ${CK.minX.toFixed(1)} mm（需 2.0）`].filter(Boolean).join('、') + (CK.dip > .05 ? `、銅線超出下緣 ${CK.dip.toFixed(1)} mm` : '') + (M.encs.length ? '。把旋鈕移到最上排，或改用「二極體：集中成一排」。' : '。')); if (!CK.man.length) addFix([{ h: cur() }]); }
    else if (n && !own) msg.textContent = `第 ${order().indexOf(only) + 1} / ${order().length} 條：${label()} ${netName(n)}，接 Pico 第 ${n.pin} 腳，另一頭接 ${LINKS[M.cas.kind].name}的 ${n.slot} 號腳。用 ${n.d} mm 漆包線。圖面長 ${n.len.toFixed(0)} mm，裁 ${cutmm(n)} mm。最後才焊，走在其他線的上面。走法自動算，不能拖。`;
    else if (n && n.kind === 'key') msg.textContent = `第 ${order().indexOf(only) + 1} / ${order().length} 條：${label()} ${n.id}，從「${n.keys[0].l || '無標籤'}」${far ? '離板上緣較遠' : '靠板上緣'}的軸腳，拉到二極體無色帶端。圖面長 ${n.len.toFixed(0)} mm，裁 ${cutOf(n)} mm。`;
    else if (n && n.kind === 'enc') msg.textContent = `第 ${order().indexOf(only) + 1} / ${order().length} 條：${label()} ${netName(n)}，接 Pico 第 ${n.pin} 腳（${netTo(n)}）。圖面長 ${n.len.toFixed(0)} mm，裁 ${cutOf(n)} mm。${n.p === 'G' ? '焊三支腳的中間腳，再接到按壓開關的一支腳。' : ''}`;
    else if (n) msg.textContent = `第 ${order().indexOf(only) + 1} / ${order().length} 條：${label()} ${n.id} 接 Pico 第 ${n.pin} 腳（GP${n.gp}）。圖面長 ${n.len.toFixed(0)} mm，裁 ${cutOf(n)} mm。依序焊 ${n.keys.map(k => k.l || '無標籤').join('、')}。`;
    else msg.textContent = `${label()}走線檢查合格，漆包線共約 ${(mlen(M) / 1000).toFixed(1)} m。紅叉是要剪掉的第三支腳，不是剪線。`;
    $('chk').textContent = CK?.ok ? `${label()}檢查合格：${M.R} 列 × ${M.C} 欄${M.encs.length ? ` + ${M.encs.length} 顆旋鈕` : ''}，用 ${M.need} 支腳，可用 ${M.avail} 支。${M.bank ? `${M.diodes.length} 顆二極體集中成一排，每鍵各有一條單鍵線。` : ''}同層線零交叉；上下層交叉 ${CK.cross} 處，靠漆皮絕緣，離最近焊點 ${CK.minX.toFixed(1)} mm。漆包線共約 ${(mlen(M) / 1000).toFixed(1)} m。` : '';
    if (M.paused && !wd) msg.textContent += ` 有 ${M.paused} 條手動走線因為按鍵、主控或二極體移動而停用，目前用自動走法。移回原位會恢復。`;
    if (sym() && isSplit() && !wd && !n && CK?.ok && MS.length > 1 && !MS.some(m => m.errors.length) && !MS[1].mir) msg.textContent += ' 這個擺法的右半走線放不進鏡射位置，右半的軸體要和左半同方向裝。';
    $('sdir').textContent = M.mir ? '右上角' : '左上角'; $('slogo').textContent = M.mir ? '上' : '左'; $('sdirh').textContent = isSplit() ? label() + '的' : ''; { const a = M.vert ? '欄線' : '列線', b = M.vert ? '列線' : '欄線'; for (const e of document.querySelectorAll('.chain')) e.textContent = a; for (const e of document.querySelectorAll('.cross')) e.textContent = b; $('kinds').innerHTML = `<span class="k">單鍵線</span>由軸腳接到二極體（只在集中排列時有），<span class="${M.vert ? 'c' : 'r'}">${a}</span>串起二極體色帶端，<span class="${M.vert ? 'r' : 'c'}">${b}</span>接另一支軸腳，<span class="e">旋鈕線</span>每顆旋鈕 4 條，<span class="l">接口線</span>每一半 3 條。點一列可單獨顯示。圖上打紅叉的是要剪掉的第三支腳。${M.keys.some(k => k.a) ? '轉過的鍵，軸要轉到第三支腳對準紅叉的方向再壓進去。' : ''}`; }
    $('sbank').hidden = !M.bank; $('skey').hidden = M.bank; $('slast').start = M.bank ? 10 : 9; { const v = [...new Set([...wires(M).filter(n => n.pin).map(n => n.pin), ...(isSplit() ? LPIN.map(q => q[1]) : [])])].sort((a, b) => a - b); $('spins').textContent = `${label() ? label() + '：' : ''}第 ${v.join('、')} 腳，共 ${v.length} 支`; }
    $('link').hidden = !isSplit(); $('senc').hidden = !M.encs.length;
    $('linkp').innerHTML = linkPic();
    $('linkt').textContent = '用 3 條線，左右同腳號相接：第 39 腳 VSYS（供電）、第 38 腳 GND、第 6 腳 GP4（圖上標「連線」，傳資料）。' + (M.cas?.link ? `底殼接口是 ${LINKS[M.cas.kind].name}（母座，板前鎖），這 3 條用 ${LINKD} mm 漆包線，焊杯放不下更粗的：` + LINKW[M.cas.kind].map(([p, , q]) => `第 ${p} 腳接 ${q}`).join('，') + '。' + linkText(M.cas) + (linkFace(MS) && '焊線前先把插座轉對方向。' + linkFace(MS)) : '') + '不要用第 36 腳 3V3 互接。同時只插一邊的 USB；插拔這條線之前，先拔 USB。';
    const two = combo(MS).map(k => `「${lab(codeOf(k)) || '沒有鍵名的鍵'}」`), empty = S.keys.filter(k => !isEnc(k) && codeOf(k) === NO).length, cmd = f => `<code>make handwired/custom_kb:vial${f ? ' EXTRAFLAGS=-DINIT_EE_HANDS_' + f : ''}</code>`;
    $('flash').innerHTML = ['先把走線定案。鍵數、接腳、旋鈕有改，才要重新編譯；只改鍵位不用。', 'Windows 安裝 QMK MSYS，打開後執行 <code>git clone --depth 1 -b vial https://github.com/vial-kb/vial-qmk.git</code>，再執行 <code>cd vial-qmk && make git-submodule</code>。',
      '存韌體資料包，解壓縮到 vial-qmk 資料夾，讓裡面的 keyboards 資料夾合併進去。', isSplit() ? `先做左半：執行 ${cmd('LEFT')}，完成後按住左半 Pico 的 BOOTSEL 再插 USB，把 vial-qmk 資料夾裡的 handwired_custom_kb_vial.uf2 拖進跳出的磁碟。右半改執行 ${cmd('RIGHT')}，同樣做一次。兩個檔同名，做完一半再做另一半。` : `執行 ${cmd('')}，完成後按住 Pico 的 BOOTSEL 再插 USB，把 vial-qmk 資料夾裡的 handwired_custom_kb_vial.uf2 拖進跳出的磁碟。`,
      '用 Chrome 或 Edge 開 https://vial.rocks，選這把鍵盤，就能即時改鍵位和旋鈕。'].map(t => `<li>${t}</li>`).join('');
    $('flash2').textContent = `Vial 要求解鎖時，同時按住${two.join('和')}。重新燒錄後，在 Vial 改過的鍵位會回到這裡匯出時的設定。不用 Vial 的話，同一包放進 qmk_firmware，把指令裡的 vial 換成 default。` + (empty ? `目前有 ${empty} 顆鍵沒有功能，請回「1 排列」選鍵位。` : '');
    $('nets').innerHTML = '<tr><th>線</th><th>Pico 腳號或鍵</th><th>接到</th><th>裁切</th><th>焊點</th></tr>' + order().map(i => { const q = wires(M)[i]; if (q.kind === 'link') return `<tr data-n="${i}" class="${i === only ? 'on' : ''}"><td class="l">${netName(q)}</td><td>${q.pin}</td><td>接口 ${q.slot} 號腳</td><td>${cutmm(q)} mm</td><td>2</td></tr>`; return `<tr data-n="${i}" class="${i === only ? 'on' : ''}"><td class="${q.kind[0]}">${netName(q)}${q.ns ? '（手動）' : ''}</td><td>${q.kind === 'key' ? esc(q.keys[0].l || '無標籤') + ' 鍵' : q.pin}</td><td>${q.kind === 'key' ? '二極體' : netTo(q)}</td><td>${cutOf(q)} mm</td><td>${q.p === 'G' ? 2 : q.keys.length}</td></tr>`; }).join('');
  }
}
// 3D 預覽：兩半一起畫。鍵位、擺法、手動走線有變才重建模型
let bare = false, dims = true, t3d = 0;
// 外殼的長寬高，寫成一行字
function sizeText() {
  const c = MS[0].cas && S.set.show3 !== 'nocase' ? MS[0].cas : null, n = c ? '外殼' : '定位板', one = MS.map(m => View3D.sizeOf(m, S.set.show3).map(v => v.toFixed(1))), same = one.length < 2 || one[0].join() === one[1].join(), say = ([l, h, w]) => `長 <b>${l}</b> × 寬 <b>${w}</b> × 高 <b>${h}</b> mm`, cap = View3D.CAP.lift + View3D.CAP.h;
  const t = [same ? `${n}尺寸${one.length > 1 ? '（每一半）' : ''}：${say(one[0])}。` : `${n}尺寸：左半${say(one[0])}，右半${say(one[1])}。`]; if (c) t.push(`平放時連鍵帽和軟墊總高 ${(c.D + CS.pad + cap).toFixed(1)} mm${c.link ? `，${LINKS[c.kind].name}從側面凸出約 ${plugOut(c)} mm` : ''}。`); else t.push('高度算到支撐柱的底。'); return t.join('');
}
function draw3(msg) {
  const er = ovl() || MS.flatMap((m, i) => m.errors.length ? [(isSplit() ? half(i) + '：' : '') + m.errors.join(' ')] : []).join(' '); $('symn').hidden = true; $('bare').setAttribute('aria-pressed', bare); $('dims').setAttribute('aria-pressed', dims); $('size3').innerHTML = er ? '' : sizeText(); $('c3').hidden = !!er; $('s7').disabled = !!er;
  if (er) { msg.className = 'bad'; msg.textContent = er; return; }
  const { capc, platec, cur: c, view, look, bed, snap: s, preset, plate, kerf, tilt, show3, ...set } = S.set;
  const o3 = { canvas: $('c3'), marks: $('c3d'), dims, shape: shapeOf, cap: capc, plate: platec, bare, tilt: +tilt, only: show3, key: JSON.stringify([S.keys.map(k => [k.x, k.y, k.w, k.h, k.t, k.dia, k.a]), S.mcu, S.wires, set, (FIRMS.get(FK) || {}).level || 0]) }, go = () => { try { View3D.show(MS, o3); $('s7').disabled = false; msg.textContent = '拖曳可以轉動。點過畫面後，滾輪可以縮放，按住 Shift 拖曳可以平移。'; }
  catch (e) { $('c3').hidden = true; $('s7').disabled = true; msg.className = 'bad'; msg.textContent = '這個瀏覽器開不了 3D 畫面（需要 WebGL）。請換用電腦版 Chrome 或 Edge。'; } };
  clearTimeout(t3d); if (View3D.has(o3.key) || ready3()) go(); else if ($('s7').disabled = true, !noBack) { msg.textContent = '正在建立 3D 模型，需要幾秒。'; viewLater(0); } else { msg.textContent = '正在建立 3D 模型，需要幾秒。'; t3d = setTimeout(() => { if (S.tab === 4) go(); }, 40); }
}
// 底殼面板的說明
function caseInfo() {
  const c = M && !M.errors.length && M.cas, one = !isSplit(); $('casebar').hidden = S.set.bcase !== '1'; for (const e of document.querySelectorAll('.cs2')) e.hidden = one; $('feetl').hidden = one || !(c && c.opts.length > 1); if (S.op !== 'case') return;
  if (S.set.bcase !== '1') { $('caset').textContent = '不產生底殼。定位板的支撐柱要立在平面上。'; return; } if (!c) { $('caset').textContent = ''; return; }
  const deg = +S.set.tilt, lo = Math.max(...MS.filter(m => m.cas).map(m => minTilt(m.cas))), up = c.ears.length && deg >= lo, L = up ? MS.flatMap(m => legsOf(m.cas, deg)) : [], t = [`底殼高 ${c.D.toFixed(1)} mm（不含腳）。`, c.link ? 'M8 插座焊好線，跟著定位板一起從上面放進側壁的槽，螺帽在外面鎖。' : '', firmText()];
  const spot = c.opts.map(p => [...new Set(p.q.map(q => lugSide(q, c)))].join('＋')); $('feet').innerHTML = spot.map((t, i) => `<option value="${i}">${i ? '' : '最穩：'}${t}${spot.indexOf(t) < i ? `（${spot.slice(0, i + 1).filter(q => q === t).length}）` : ''}</option>`).join(''); $('feet').value = String(c.at || 0);
  t.push(`底下 ${c.pads.length + c.flat.length} 個圓槽貼橡膠墊${one ? '' : '，不裝腳座就能平放'}。`);
  if (!one && c.ears.length) t.push(up ? `墊高 ${deg}°：每一半在側壁鎖兩個腳座，裝螺桿長 ${Math.max(...L.map(q => q.bolt))} mm 的 M6 調整腳。後腳伸出 ${L[0].p.toFixed(0)} mm，前腳 ${L[1].p.toFixed(0)} mm。角度可以隨時轉螺桿改，不用重印。` : deg ? `這個尺寸裝上調整腳後最低 ${Math.ceil(lo)}°，現在以平放顯示。` : '現在以平放顯示。'); if (c.at) t.push('腳座換了位置，底殼要重新存檔；定位板不用。'); $('caset').textContent = [...t, ...c.notes].join('');
}
// 走線不合格的那一半，和一鍵找合格排法的按鈕。手動走線造成的不合格，要回去改那條線
const badWire = () => MS.map((m, h) => { if (m.errors.length) return null; const c = checked(m); return c.ok ? null : { h, man: c.man.length }; }).filter(Boolean), part2 = h => isSplit() ? ['左半', '右半'][h] : '';
const stuckNote = m => m && m.stuck ? `${m.stuck.map(i => S.keys.find(k => k.id === i)).filter(Boolean).slice(0, 4).map(k => k.l || '沒有功能的鍵').join('、')} 轉過以後銅線繞不過去，把角度改小，或離旁邊的鍵遠一點` : '';
const badText = b => b.map(q => `${part2(q.h)}走線不合格。${stuckNote(MS[isSplit() ? +q.h : 0]) && stuckNote(MS[isSplit() ? +q.h : 0]) + '。'}${q.man ? '到「3 走線與焊接」拖開紅圈處，或按「恢復自動」。' : ''}`).join('');
const addFix = b => { const q = b.find(t => !t.man); if (!q) return; const e = document.createElement('button'); e.type = 'button'; e.dataset.fix = q.h; e.textContent = `幫${sym() ? '左右兩半' : part2(q.h) || '我'}找合格的排法`; $('msg').append(' ', e); };
const wireNote = () => { const b = badWire(); if (!b.length) return; $('msg').className = 'bad'; $('msg').textContent = badText(b); addFix(b); };
$('msg').addEventListener('click', e => { const b = e.target.closest('[data-fix]'); if (!b) return; S.set.cur = b.dataset.fix; S.op = S.set.dio === 'bank' ? 'bank' : 'mcu'; S.sel = null; S.net = -1; refresh(); findBest(); });
const ovl = () => clash().length ? '有按鍵重疊，請先回「1 排列」移開。' : '';
$('v3').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) View3D.view(b.dataset.v, isSplit()); });
$('bare').addEventListener('click', () => { bare = !bare; draw(); }); $('dims').addEventListener('click', () => { dims = !dims; draw(); }); $('v3i').addEventListener('click', () => View3D.zoom(1.35)); $('v3o').addEventListener('click', () => View3D.zoom(1 / 1.35));
$('s7').addEventListener('click', async () => save('3D預覽.png', await View3D.shot()));
const symText = () => {
  if (MS.some(m => m.errors.length)) return ''; if (!sym()) return '左右兩塊板各自計算，尺寸可能不同。';
  const n = h => halfOf(h).filter(k => !isEnc(k)).length, cnt = h => `${n(h)} 鍵${S.keys.some(isEnc) ? ` ${halfOf(h).filter(isEnc).length} 旋鈕` : ''}`, same = halfOf(0).length && halfOf(1).length && mirrorFit(halfOf(0), halfOf(1)).same;
  if (MS[0].form?.odd) return `上緣、兩側、主控、二極體排左右對稱。最下面的鍵左右高低不同，所以下緣各自跟著鍵走，都是 ${EDGE} mm。`;
  return !mirrored(MS[0], MS[1], same) ? '左右的板子還不能完全對稱。' : same ? '左右完全對稱：外框、軸孔、主控、二極體排、螺絲孔都是鏡射。' : `外框、主控、螺絲孔左右對稱；鍵位本身不同（左 ${cnt(0)}、右 ${cnt(1)}）。`;
};
// 下緣實際多寬：最下面的鍵帽到外殼最外側
const lipOf = m => Math.max(...(m.form ? m.form.ring.map(p => p[1]) : [m.H])) + SHELL - Math.max(...[...m.keys, ...m.encs].map(k => k.Y + lowOf(k) - EDGE + SHELL));
// 對齊位置：側邊看上下，上方看左右
const aligns = m => { const b = m.block, u = m.mcu, hh = b.bot - b.top; return lieOf(S.mcu[MS.indexOf(m)]) ? { t: (u.w - b.w) / 2, c: 0, b: (b.w - u.w) / 2 } : { t: 0, c: r3((hh - u.h) / 2), b: r3(hh - u.h) }; };
// 拖曳時畫面不縮放，按鍵固定不動
const dispX = m => mirror() ? m.W - m.block.x - m.block.w : m.block.x;
function hold() { const d = drag; if (!d?.part || !d.vb || S.tab === 1) return; $('stage').setAttribute('viewBox', [d.vb[0] + dispX(M) - d.bx, d.vb[1] + M.block.y - d.by, d.vb[2], d.vb[3]].map(r3).join(' ')); }
// 對齊線與「想放的位置」的虛線框
function guides() {
  const d = drag; if (!d?.part || !d.t) return; const m = MS[d.h], one = S.tab === 1, k = one ? 1 / U : 1, bx = m.block.x, by = m.block.y, X = v => one ? d.X0 + v * k : fx(bx + v), Y = v => one ? d.Y0 + v * k : by + v, far = one ? 40 : 600, w = r3(.5 * k * (one ? 1.4 : 1));
  let q = ''; for (const v of d.gd.y) q += `<path d="M${r3(X(m.block.w / 2) - far)} ${r3(Y(v))}h${2 * far}"/>`; for (const v of d.gd.x) q += `<path d="M${r3(X(v))} ${r3(Y(0) - far)}v${2 * far}"/>`;
  if (d.miss) { const x = Math.min(X(d.t.x), X(d.t.x + d.w)); q += `<rect x="${r3(x)}" y="${r3(Y(d.t.y))}" width="${r3(d.w * k)}" height="${r3(d.hh * k)}" stroke="var(--bad)"/>`; }
  $('stage').insertAdjacentHTML('beforeend', `<g fill="none" stroke="var(--col)" stroke-width="${w}" stroke-dasharray="${r3(3 * k)} ${r3(2 * k)}" style="pointer-events:none">${q}</g>`);
}
const objOf = (d, m) => d.part === 'bank' ? m.box : m.mcu;
// 主控與二極體排目前的位置都改記成明確的數字，之後移動其中一個，另一個不會跟著跑
function pin(h) { const m = MS[h], c = S.mcu[h]; Object.assign(c, { gx: m.mcu.gx, gy: m.mcu.gy }); if (m.box) Object.assign(c, { bs: m.box.side, bgx: m.box.gx, by: m.box.by, bx: 0 }); }
function dragPart(d, e) {
  const half = v => Math.round(v * 2) / 2, p = pt(e), m0 = MS[d.h], one = S.tab === 1; // 指標相對於按鍵區左上角的位置（mm）
  let x = (one ? (p.x - d.X0) * U : fx(p.x) - m0.block.x) - d.dx, y = (one ? (p.y - d.Y0) * U : p.y - m0.block.y) - d.dy;
  if (d.part === 'bank' && d.vert0 === undefined) d.vert0 = d.w > d.hh; const b = m0.block, kt = b.top - b.y, kb = b.bot - b.y, tol = Math.max(.8, 7 / (one ? pxmm() / U : pxmm())), gd = { x: [], y: [] }; let ty = half(y), tx = half(x), tcx = 0, tcy = 0; // tcx、tcy：想放的中心
  const fitY = l => { for (const [v, g] of l) if (Math.abs(y - v) < tol) { ty = v; gd.y = [g]; return; } };
  const run = (c, q) => { S.mcu[d.h] = c; syncPos(d.h); calc(q || true); const m = MS[d.h]; if (m.errors.length) return null; const o = objOf(d, m); return Math.hypot(o.x + o.w / 2 - m.block.x - tcx, o.y + o.h / 2 - m.block.y - tcy); };
  let best = null;
  const fitX = l => { for (const [v, g] of l) if (Math.abs(x - v) < tol) { tx = v; gd.x = [g]; return; } };
  if (d.part === 'mcu') {
    fitY([[kt, kt], [(kt + kb - d.hh) / 2, (kt + kb) / 2], [kb - d.hh, kb]]); const sx = [[(b.w - d.w) / 2, b.w / 2], [0, 0], [b.w - d.w, b.w]].find(([v], i) => Math.abs(x - v) < tol * (i ? 1 : 1.6)); // 上方、下方：左右置中最好吸
    const c = d.base, now = d.side || c.side, xl = sx ? sx[0] : tx, mid = xl + d.w / 2 - b.w / 2; tcy = ty + d.hh / 2;
    for (const [side, gx, gy, away] of [['right', tx - b.w, ty - kt, tx - b.w], ['left', -tx - d.w, ty - kt, -tx - d.w], ['top', mid, kt - ty - d.hh, kt - ty - d.hh]].sort((a, b) => b[3] - a[3])) {
      if (away < -45 && best) continue; const lie = lieOf({ side }); tcx = (lie ? xl : tx) + d.w / 2; const o = { ...c, side, gx: r3(lie ? gx : Math.max(0, gx)), gy: r3(lie ? Math.max(0, gy) : gy) }, v = run(o, 1); if (v === null) continue; const z = v - (side === now ? 1.5 : 0); if (!best || z < best.z) best = { z, v, o, lie };
    }
    if (best) { if (best.lie) { tx = xl; if (sx) gd.x = [sx[1]]; } tcx = tx + d.w / 2; }
  } else { // 二極體排：看中心落在按鍵區的哪一邊，直排橫排自動換
    const c = d.base, turn = d.vert0 !== undefined && d.w > d.hh !== d.vert0, cx = turn ? x + d.dx : x + d.w / 2, cy = turn ? y + d.dy : y + d.hh / 2, now = d.bs || c.bs;
    const out = [['left', -cx], ['right', cx - b.w], ['top', kt - cy]].map(([s, v]) => [s, v + (s === now ? 4 : 0)]).sort((a, b) => b[1] - a[1]);
    for (const [bs] of out) {
      const lie = bs === 'top', v0 = run({ ...c, bs, bgx: 0, by: null }, 1); if (v0 === null) continue;
      const q = MS[d.h].box, B = MS[d.h].block, nx = q.x - B.x, ny = q.y - B.y, L = cx - q.w / 2, T = cy - q.h / 2; tx = half(L); ty = half(T); gd.x = []; gd.y = []; x = L; y = T;
      tcx = tcy = 0; if (lie) fitX([[nx, nx + q.w / 2], [0, 0], [(b.w - q.w) / 2, b.w / 2], [b.w - q.w, b.w]]); else fitY([[ny, ny + q.h / 2], [kt, kt], [(kt + kb - q.h) / 2, (kt + kb) / 2], [kb - q.h, kb]]);
      const o = { ...c, bs, bgx: r3(Math.max(0, { left: -tx - q.w, right: tx - b.w, top: -ty - q.h }[bs])), by: r3(lie ? tx + q.w / 2 - b.w / 2 : ty - ny) }; tcx = tx + q.w / 2; tcy = ty + q.h / 2; const v = run(o, 1); if (v === null) continue;
      best = { v, o }; d.w = q.w; d.hh = q.h; d.bs = bs; break;
    }
  }
  if (!best) { S.mcu[d.h] = { ...d.base }; syncPos(d.h); calc(true); d.t = null; note = ''; draw(); $('msg').className = 'bad'; $('msg').textContent = '這個位置放不下，請換個地方。'; return; }
  const fin = run(best.o); const m = MS[d.h], u = objOf(d, m); if (fin !== null) best.v = fin; d.side = best.o.side; d.t = { x: tx, y: ty }; d.miss = best.v > .6; d.gd = d.miss ? { x: [], y: [] } : gd; draw();
  const f = v => Math.abs(v).toFixed(1), bank = d.part === 'bank', up = lieOf({ side: bank ? best.o.bs : best.o.side }), yy = u.y - m.block.top, cx0 = u.x + u.w / 2 - m.block.x - m.block.w / 2;
  $('msg').className = ''; $('msg').textContent = `${isSplit() ? ['左半', '右半'][d.h] : ''}${d.part === 'mcu' ? '主控' : '二極體排'}：離按鍵 ${f(up && !bank ? u.gy : u.gx)} mm，` + (up ? (Math.abs(cx0) < .05 ? '左右置中' : `中心偏${cx0 > 0 ? '右' : '左'} ${f(cx0)} mm`) : Math.abs(yy) < .05 ? '和按鍵上緣齊' : `比按鍵上緣${yy > 0 ? '低' : '高'} ${f(yy)} mm`) + '。' + (!d.miss ? '' : ty + d.hh > m.low - m.block.y ? `下緣固定 ${EDGE} mm，不能放東西，已停在最近能放的位置。` : '紅框處會壓到按鍵，或線轉不過去，已停在最近能放的位置。') + `銅線共 ${copper(MS).toFixed(1)} m。` + (sym() ? '另一半同步鏡射。' : '');
}
const refresh = () => { calc(); draw(); keep(); firmLater(); viewLater(); if (note2) { $('symn').textContent = note2; note2 = ''; } if (note) { $('msg').className = 'bad'; $('msg').textContent = '放不下，已退回：' + note; note = ''; } };

// ---- 選好幾顆、轉角度 ----
let G = new Set(), multi = false; const team = () => { const k = one(); return !k ? [] : G.size > 1 && G.has(k.id) ? S.keys.filter(q => G.has(q.id)) : [k]; };
const pivot = ks => [0, 1].map(i => ks.reduce((s, k) => s + (i ? k.y + .5 : k.x + k.w / 2), 0) / ks.length); // 一起轉的中心
const spinKeys = (was, c, d) => { for (const [k, x, y, a] of was) { const q = turnV(x + k.w / 2 - c[0], y + .5 - c[1], d), b = isEnc(k) ? 0 : angOf(a + d); if (was.length > 1) { k.x = r3(c[0] + q[0] - k.w / 2); k.y = r3(c[1] + q[1] - .5); } if (b) k.a = b; else delete k.a; } };
const wasOf = ks => ks.map(k => [k, k.x, k.y, k.a || 0]), turnBy = d => { const ks = team(); if (d && ks.length) change(() => spinKeys(wasOf(ks), pivot(ks), d)); };
function knob() { // 選取的鍵右上角的圓點，拖著它轉
  const ks = team(), k = one(); if (S.tab !== 1 || !k || (isEnc(k) && ks.length < 2) || drag?.k) return ''; let x, y; const o = OFF[k.h || 0];
  if (ks.length === 1) { const q = turnV(k.w / 2, -.5, k.a || 0); x = at(k) + k.w / 2 + q[0]; y = k.y + .5 + q[1]; } else { const sp = ks.map(spanOf); x = Math.max(...sp.map(q => q[2])) + o; y = Math.min(...sp.map(q => q[1])); if (drag?.rot) [x, y] = drag.at; }
  return `<g class="rot" data-rot="1" transform="translate(${r3(x)} ${r3(y)})"><circle r=".26" fill="transparent"/><circle r=".13" fill="var(--row)" stroke="var(--cap)" stroke-width=".03"/><path d="M-.055 .03A.065 .065 0 1 1 .02 .062M.02 .062l.035 -.05M.02 .062l-.055 -.02" fill="none" stroke="var(--cap)" stroke-width=".022" stroke-linecap="round"/></g>`;
}
const pt = e => { const m = $('stage').getScreenCTM().inverse(); return new DOMPoint(e.clientX, e.clientY).matrixTransform(m); };
$('stage').addEventListener('pointerdown', e => {
  if (S.tab === 3 && M && !M.errors.length) {
    const p = pt(e), x = fx(p.x), hd = e.target.closest('[data-nd],[data-sg]');
    if (hd && S.net >= 0) { document.activeElement?.blur(); const nd = hd.hasAttribute('data-nd'), i = +hd.getAttribute(nd ? 'data-nd' : 'data-sg'); FA = []; drag = { wire: nd ? 'nd' : 'sg', i, ns: nodes(M, M.nets[S.net]), x, y: p.y, cx: e.clientX, cy: e.clientY, was: snap() }; $('stage').setPointerCapture(e.pointerId); return; }
    if (!e.target.closest('[data-mcu],[data-bank]')) { drag = { pan: 1, cx: e.clientX, cy: e.clientY, zx: Z.x, zy: Z.y, k: pxmm(), x, y: p.y }; $('stage').setPointerCapture(e.pointerId); return; }
  }
  const part = e.target.closest('[data-mcu],[data-bank]');
  if (part) { // 主控或二極體排：先拖一個影子，放開才重算走線
    const bank = part.hasAttribute('data-bank'), h = S.tab === 1 ? +part.getAttribute(bank ? 'data-bank' : 'data-mcu') : cur(), m = MS[h]; if (!m || m.errors.length) return;
    document.activeElement?.blur(); const p = pt(e), o = bank ? m.box : m.mcu, one = S.tab === 1, X0 = one ? PL[h].x + OFF[h] + m.block.x / U : 0, Y0 = one ? PL[h].y + m.block.y / U : 0;
    drag = { part: bank ? 'bank' : 'mcu', h, X0, Y0, w: o.w, hh: o.h, dx: (one ? (p.x - X0) * U : fx(p.x) - m.block.x) - (o.x - m.block.x), dy: (one ? (p.y - Y0) * U : p.y - m.block.y) - (o.y - m.block.y), x: p.x, y: p.y, cx: e.clientX, cy: e.clientY, was: snap(), gd: { x: [], y: [] } };
    if (!one) { drag.vb = $('stage').getAttribute('viewBox').split(' ').map(Number); drag.bx = dispX(m); drag.by = m.block.y; } $('stage').setPointerCapture(e.pointerId); return;
  }
  if (S.tab !== 1) return;
  if (e.target.closest('[data-rot]')) { document.activeElement?.blur(); const ks = team(), c = pivot(ks), p = pt(e), o = OFF[one().h || 0]; drag = { rot: 1, k0: one(), a0: one().a || 0, was: snap(), pos: wasOf(ks), c, o, t0: Math.atan2(p.y - c[1], p.x - o - c[0]), at: [p.x, p.y], d: 0 }; $('stage').setPointerCapture(e.pointerId); return; }
  const g = e.target.closest('[data-k]');
  if (!g) { G = new Set(); S.sel = null; S.op = ''; draw(); return; } if (S.op !== 'more') S.op = '';
  document.activeElement?.blur(); const k = S.keys.find(q => q.id === +g.dataset.k), add = (multi || e.shiftKey) && one() && one().h === k.h, had = add && team().includes(k); G = new Set(add ? [...team().map(q => q.id), k.id] : team().includes(k) ? team().map(q => q.id) : [k.id]); S.sel = k.id; draw(); const p = pt(e); if (isEnc(k)) { const v = (p.x - at(k) - .5) / (knobR(k) / U); S.slot = v < -.3 ? 'tl' : v > .3 ? 'tr' : 'c'; } drag = { k, dx: p.x - at(k), dy: p.y - k.y, ox: k.x, oy: k.y, was: snap(), pos: wasOf(team()), add, had };
  $('stage').setPointerCapture(e.pointerId); draw();
});
const stepOf = ks => ks.some(k => k.a) ? .05 : 0; // 轉過的鍵不在格子上，用 0.05u 微調
const runMove = (d, v) => {
  if (d.wire) { const p = pt(v); bend(d, fx(p.x), p.y); return; }
  if (d.part) { dragPart(d, v); return; }
  const p = pt(v);
  if (d.rot) { const g = v.shiftKey ? 1 : 5, t = (Math.atan2(p.y - d.c[1], p.x - d.o - d.c[0]) - d.t0) * 180 / Math.PI, da = r3(Math.round((d.a0 + t) / g) * g - d.a0); d.at = [p.x, p.y]; if (da !== d.d) { d.d = da; spinKeys(d.pos, d.c, da); follow(d.k0.h); calc(1); } draw(); $('msg').className = ''; $('msg').textContent = `角度 ${d.k0.a || 0}°。`; return; }
  const st = stepOf(d.pos.map(q => q[0])), go = (q, o) => st || d.pos.length > 1 ? r3(o + Math.round((q - o) / (st || snapv())) * (st || snapv())) : sn(q), x = go(p.x - d.dx - OFF[d.k.h || 0], d.ox), y = go(p.y - d.dy, d.oy); if (x !== d.k.x || y !== d.k.y) { for (const [k, a, b] of d.pos) { k.x = r3(a + x - d.ox); k.y = r3(b + y - d.oy); } follow(d.k.h); calc(1); draw(); }
};
const schedMove = (d, e) => { const go = !d.ev; d.ev = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey }; if (go) requestAnimationFrame(() => { const v = d.ev; d.ev = null; if (drag === d && v) runMove(d, v); }); };
$('stage').addEventListener('pointermove', e => { if (!drag) return;
  if (drag.wire || drag.pan) {
    if (!drag.moved && Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < 4) return; drag.moved = 1;
    if (drag.wire) schedMove(drag, e); else if (Z.k > 1) { Z.x = drag.zx - (e.clientX - drag.cx) / drag.k; Z.y = drag.zy - (e.clientY - drag.cy) / drag.k; zoomBox(); }
    return;
  }
  if (drag.part) { // 每個畫面只算一次
    const d = drag; if (!d.moved) { if (Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 4) return; d.moved = 1; pin(d.h); d.base = { ...S.mcu[d.h] }; $('stage').classList.add('free'); }
    schedMove(d, e); return;
  }
  schedMove(drag, e); });
const end = () => { if (!drag) return; const d = drag; if (d.ev && (!d.part || d.moved)) { const v = d.ev; d.ev = null; runMove(d, v); } drag = null; $('stage').classList.remove('free');
  if (d.wire) { const n = M.nets[S.net]; if (d.moved && d.out) saveWire(n, d.out, n.r, d.was); else { nsel = d.wire === 'nd' ? d.i : -1; draw(); } return; }
  if (d.pan) { if (!d.moved) pick(d.x, d.y); return; }
  if (d.part && !d.moved) { if (S.tab === 3 && pick(fx(d.x), d.y)) return; S.op = d.part; S.sel = null; S.net = -1; S.set.cur = String(isSplit() ? d.h : 0); refresh(); return; }
  if (d.part) { const say = $('msg').textContent; undo.push(d.was); if (undo.length > 100) undo.shift(); redo = []; refresh(); if (S.tab === 2 || (S.tab === 1 && !MS.some(m => m.errors.length))) $('msg').textContent = say; return; }
  if (d.rot) { if (d.d) { undo.push(d.was); if (undo.length > 100) undo.shift(); redo = []; S.set.preset = ''; } refresh(); return; }
  if (d.k.x === d.ox && d.k.y === d.oy) { if (d.had && G.size > 1) { G.delete(d.k.id); S.sel = [...G].pop(); } else if (!d.add) G = new Set([d.k.id]); }
  if (d.k.x !== d.ox || d.k.y !== d.oy) { if (sym() !== 2 && d.pos.length < 2) dropHalf(d.k); follow(d.k.h); undo.push(d.was); if (undo.length > 100) undo.shift(); redo = []; S.set.preset = ''; } refresh(); };
$('stage').addEventListener('pointerup', end); $('stage').addEventListener('pointercancel', end);
const change = fn => { push(); const h = one()?.h ?? 0; fn(); follow(one()?.h ?? h); S.set.preset = ''; refresh(); };
addEventListener('keydown', e => {
  if (S.tab === 3 && M && !M.errors.length && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) {
    const n = S.net >= 0 && S.net < M.nets.length && M.nets[S.net], v = { ArrowLeft: [-.5, 0], ArrowRight: [.5, 0], ArrowUp: [0, -.5], ArrowDown: [0, .5] }[e.key];
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? 'redo' : 'undo').click(); }
    else if (n && nsel >= 0 && v) { e.preventDefault(); const ns = nodes(M, n), q = ns[nsel]; if (q && !q.f) { q.x = Math.max(2, Math.min(M.W - 2, q.x + (mirror() ? -v[0] : v[0]))); q.y = Math.max(2, Math.min(M.H - 2, q.y + v[1])); saveWire(n, ns, n.r); } }
    else if (n && nsel >= 0 && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); $('wdel').click(); }
    return;
  }
  if (S.tab === 2 && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? 'redo' : 'undo').click(); return; }
  if (S.tab !== 1 || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const k = S.keys.find(q => q.id === S.sel), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? 'redo' : 'undo').click(); }
  else if (k && d) { e.preventDefault(); change(() => { const ks = team(), v = stepOf(ks) || snapv(); for (const q of ks) { q.x = r3(q.x + d[0] * v); q.y = r3(q.y + d[1] * v); } }); }
  else if (k && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); $('del').click(); }
});
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { S.tab = +b.dataset.t; S.op = ''; FIT = null; refresh(); } });
$('ops').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (b) { S.op = S.op === b.dataset.o ? '' : b.dataset.o; draw(); keep(); } });
$('preset').addEventListener('change', e => { if (!e.target.value) return; push(); S.set.preset = e.target.value; S.net = -1; load(S.set.preset); $('klem').textContent = ''; FIT = null; note2 = applySym(); obey(); note3 = ''; refresh(); });
$('split').addEventListener('change', e => { push(); S.set.split = e.target.value; S.set.cur = '0'; S.net = -1; Object.assign(S.mcu[0], { side: 'right', pos: 0, gx: null, gy: null, bs: 'top', bx: 0, by: null, bgx: null }); freeUsb(S.mcu[0]); if (isSplit()) { assign(); S.set.dio = 'bank'; S.mcu[1] = mirrorPos({ ...S.mcu[0] }); note2 = applySym(); } else { const dx = apart(halfOf(0), halfOf(1)); if (dx) halfOf(1).forEach(k => { k.x = r3(k.x + dx); }); S.keys.forEach(k => { k.h = 0; }); S.set.dio = 'key'; } S.set.preset = ''; obey(); note3 = ''; refresh(); });
// 改主控或二極體排的設定：可復原，對稱時另一半同步
const place = fn => { push(); FIT = null; const c = S.mcu[cur()]; fn(c); syncPos(cur()); refresh(); };
$('sym').addEventListener('change', e => { push(); S.set.sym = e.target.value; note2 = applySym(cur()); refresh(); if (sym()) { const h = cur(), w = Object.keys(S.wires).filter(q => q.startsWith(h + '|')); for (const q of w) { const n = MS[h].nets?.find(t => t.id === q.slice(2)); if (n && n.ns) twinWire(h, n, n.ns, S.wires[q].r); } if (w.length) refresh(); } });
// 換邊時離按鍵的距離重新取最近，線才會短；USB 若正對按鍵就轉開
const AWAY = { right: 'right', left: 'left', top: 'up' }, INTO = { right: 'left', left: 'right', top: 'down' }, freeUsb = c => { if (c.usb === INTO[c.side]) c.usb = AWAY[c.side]; };
$('side').addEventListener('change', e => place(c => { const was = lieOf(c); c.side = e.target.value; c.gx = c.gy = null; if (lieOf(c) !== was) c.pos = lieOf(c) ? .5 : 0; freeUsb(c); }));
// 轉方向：位置是手動放的就以中心為軸，原本是預設就維持預設
const spinTo = u => place(c => { const m = M.mcu, q = sideways(u) !== sideways(c.usb), lie = lieOf(c); if (q && (c.gx != null || c.gy != null)) { const w = m.w - m.h; pin(cur()); if (!lie) { c.gx = r3(Math.max(0, m.gx + w / 2)); c.gy = r3(m.gy - w / 2); } else c.gy = r3(Math.max(0, m.gy - w / 2)); } c.usb = u; });
$('usb').addEventListener('change', e => { if (M && !M.errors.length) spinTo(e.target.value); else place(c => { c.usb = e.target.value; }); });
$('spin').addEventListener('click', () => { const c = S.mcu[cur()], u = { up: 'right', right: 'down', down: 'left', left: 'up' }[c.usb]; if (M && !M.errors.length) spinTo(u); else place(q => { q.usb = u; }); });
$('midb').addEventListener('click', () => place(c => { Object.assign(c, { side: 'top', pos: .5, gx: 0, gy: null }); if (c.usb === 'down') c.usb = 'up'; }));
$('mal').addEventListener('change', e => { const v = e.target.value; if (v) place(c => { if (v === '0') { c.gx = c.gy = null; return; } const a = aligns(M)[v]; pin(cur()); c[lieOf(c) ? 'gx' : 'gy'] = a; }); else draw(); });
for (const [i, a] of [['mgx', 'gx'], ['mgy', 'gy']]) $(i).addEventListener('change', e => { const v = num(e.target.value); if (v !== null && M && !M.errors.length) place(c => { pin(cur()); c[a] = Math.max(-200, Math.min(200, v)); if (a === (lieOf(c) ? 'gy' : 'gx')) c[a] = Math.max(0, c[a]); }); if (M && !M.errors.length) e.target.value = r3(M.mcu[a]); });
$('bs').addEventListener('change', e => place(c => { Object.assign(c, { bs: e.target.value, bx: 0, by: null, bgx: null }); c[lieOf(c) ? 'gy' : 'gx'] = null; })); // 換位置時距離都重新取最近
for (const a of ['bgx', 'by']) $(a).addEventListener('change', e => { const v = num(e.target.value); if (v !== null && M?.box) place(c => { c.bx = 0; c.bgx = M.box.gx; c[a] = Math.max(a === 'bgx' ? 0 : -200, Math.min(200, v)); calc(true); if (M.box) c[a] = r3(a === 'bgx' ? M.box.gx : M.box.by); }); if (M?.box) e.target.value = r3(a === 'bgx' ? M.box.gx : M.box.by); }); // 超出範圍時改成可用的極限值
$('b0').addEventListener('click', () => place(c => { Object.assign(c, { bs: 'top', bx: 0, by: null, bgx: null }); c[lieOf(c) ? 'gy' : 'gx'] = null; }));
// ---- 自動找最短：每種二極體位置各找一個最省線的主控位置 ----
let BEST = null;
const bestKey = () => JSON.stringify([S.keys.map(k => [k.x, k.y, k.w, k.h, k.t, k.a]), S.set.split, S.set.d, S.set.dio, S.set.ball, S.set.board, sym(), sym() ? 0 : cur()]);
const asMcu = q => ({ pos: q.pos, side: q.side, usb: q.usb, gx: null, gy: null, bs: q.bs, bx: 0, by: null, bgx: null });
function tryPos(q, quick) { // 不動到目前的設定，只試算
  const h = cur(), o = i => ({ round: +S.set.round, board: S.set.board, d: +S.set.d, dio: S.set.dio, ball: S.set.ball === '1', serial: isSplit(), ...(i === h ? asMcu(q) : mirrorPos(asMcu(q))) });
  const ms = !isSplit() ? [build(S.keys, o(h), quick)] : sym() && halfOf(0).length && halfOf(1).length ? buildPair(halfOf(0), halfOf(1), o(0), o(1), quick) : [build(halfOf(h), o(h), quick)]; return ms.every(m => m.nets) ? ms : null;
}
const usbFar = m => { const u = m.mcu; return { up: u.y, down: m.H - u.y - u.h, left: u.x, right: m.W - u.x - u.w }[u.usb]; };
function findBest() {
  const key = bestKey(), bank = S.set.dio === 'bank', list = [];
  for (const bs of bank ? ['top', 'left', 'right'] : ['auto']) for (const side of ['right', 'left', 'top']) for (const usb of ['up', 'down', 'left', 'right']) for (const pos of [0, .5, 1]) if (usb !== INTO[side]) list.push({ side, usb, bs, pos });
  const job = BEST = { key, n: 0, of: list.length, rows: null }, got = [], group = q => bank ? q.bs : q.side; let todo = null;
  const step = () => {
    if (BEST !== job) return; if (bestKey() !== key) { BEST = null; draw(); return; } const t = performance.now();
    while (performance.now() - t < 40) {
      if (job.n < list.length) { const q = list[job.n++], ms = tryPos(q, true); if (ms && ms.every(m => usbFar(m) <= PLUG)) got.push({ q, len: copper(ms, 1) }); continue; } // USB 插頭要搆得到板邊
      todo ??= [...new Set(got.map(z => group(z.q)))].map(g => got.filter(z => group(z.q) === g).sort((a, b) => a.len - b.len).slice(0, 14)); // 再由短到長逐一做完整檢查
      const l = todo.find(l => !l.done); if (!l) { job.rows = todo.map(l => l.ok).filter(Boolean).sort((a, b) => a.len - b.len); break; }
      const z = l.shift(); if (!z) { l.done = 1; continue; }
      const ms = tryPos(z.q); if (ms && ms.every(m => check(m).ok && !usbRoom(m, m.mcu.usb)?.hit)) { l.ok = { q: z.q, len: copper(ms, 1), w: ms[0].W, h: ms[0].H }; l.done = 1; }
    }
    showBest(); if (!job.rows) requestAnimationFrame(step);
  };
  showBest(); step();
}
function showBest() {
  const b = BEST && BEST.key === bestKey() ? BEST : null, on = S.op === 'mcu' || S.op === 'bank', part = isSplit() && !sym() ? [M] : MS, now = M && !MS.some(m => m.errors.length) ? copper(part, 1) : 0, c = S.mcu[cur()], bank = S.set.dio === 'bank'; if (!on) return;
  $('find').disabled = !!b && !b.rows; $('find').textContent = b && !b.rows ? `計算中 ${Math.round(b.n / b.of * 100)}%` : '自動找最短'; $('nowl').textContent = now ? `${isSplit() ? (sym() ? '左右' : label()) : ''}銅線共 ${now.toFixed(1)} m${part.some(m => m.lw && m.lw.length) ? '（不含接口線）' : ''}` : '';
  $('best').innerHTML = b && b.rows ? b.rows.map((r, i) => { const same = c.side === r.q.side && c.usb === r.q.usb && (!bank || c.bs === r.q.bs) && c.gx == null && c.gy == null && c.bgx == null && Math.abs(r.len - now) < .02; return `<button data-best="${i}" aria-pressed="${same}"><b>${r.len.toFixed(1)} m</b><span>${bank ? `二極體${sideName(r.q.bs).replace(/（.*/, '')}，` : ''}主控${sideName(r.q.side).replace(/（.*/, '')}，USB 朝${usbName(r.q.usb)}</span><small>${r.w.toFixed(0)} × ${r.h.toFixed(0)} mm</small></button>`; }).join('') || '<span>沒有合格的排法。把孤立或錯開的鍵移近其他鍵，或減少鍵數，再找一次。</span>' : '';
}
$('find').addEventListener('click', findBest);
$('best').addEventListener('click', e => { const b = e.target.closest('[data-best]'); if (b) place(c => Object.assign(c, asMcu(BEST.rows[b.dataset.best].q))); });
$('cur').addEventListener('change', () => { S.net = -1; nsel = -1; Z.k = 1; });
for (const i of ['snap', 'kerf', 'view', 'round', 'board', 'ball', 'd', 'dio', 'look', 'cur', 'plate', 'make', 'form', 'holes', 'hw', 'dw', 'bed', 'capc', 'platec', 'bcase', 'lnk', 'lnkat', 'feet', 'tilt', 'show3']) $(i).addEventListener('change', e => { S.set[i] = e.target.value; if (i === 'dio' && !isSplit() && e.target.value === 'bank') { const c = S.mcu[0]; if (!c.bs || c.bs === 'auto') c.bs = 'top'; } refresh(); }); // 一體式太寬，集中排列時預設放上方
// ---- 匯入 KLE ----
const kleOpen = on => { $('kle').hidden = !on; $('kleb').setAttribute('aria-expanded', on); $('klen').textContent = ''; if (on) $('klet').focus(); };
$('kleb').addEventListener('click', () => kleOpen($('kle').hidden));
document.querySelector('nav').addEventListener('click', () => kleOpen(false));
function kleTake(text) {
  let v; const t = text.trim(); if (!t) { $('klen').textContent = '還沒貼上內容。'; return; }
  try { v = kleImport(t); } catch (e) { $('klen').textContent = (/^https?:/i.test(t) ? '這是網址，網頁讀不到裡面的排列。' : `沒有匯入：${/^(裡面|有 )/.test(e.message) ? e.message : '格式不對'}。`) + '請到 KLE 的「Raw data」，全選複製裡面的文字再貼一次。'; return; }
  push(); S.keys = v.keys.map(k => ({ ...k, id: S.nid++ })); Object.assign(S, { sel: null, lay: 0, net: -1, wires: {}, op: '', mcu: [{ side: 'right', pos: 0, usb: 'up', bs: 'top' }, { side: 'left', pos: 0, usb: 'up', bs: 'top' }] });
  Object.assign(S.set, { split: v.split ? '1' : '0', dio: v.split ? 'bank' : 'key', cur: '0', preset: '' }); if (S.set.sym === '2' && !(v.split && mirrorFit(halfOf(0), halfOf(1)).same)) S.set.sym = '1'; // 不能鏡射的排列照原樣放
  FIT = null; note2 = applySym(); obey(); refresh(); kleOpen(false); $('klet').value = ''; const q = v.info;
  $('klem').textContent = `匯入 ${v.keys.length} 顆鍵，當成${v.split ? '分離式' : '一體式'}。不對的話，到「其他設定」改「形式」。` + (q.turned ? `${q.turned} 顆斜的或直的鍵，照原本的角度放。` : '') + (q.knobs ? `${q.knobs} 顆旋鈕沒有匯入，請用「加一顆旋鈕」。` : '') + (q.blank ? `${q.blank} 顆鍵沒有功能，在下面點選，或之後在 Vial 設。` : ''); note3 = '';
}
$('klego').addEventListener('click', () => kleTake($('klet').value));
$('klef').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 1e6) { $('klen').textContent = '檔案太大，不是 KLE 的排列檔。'; return; } kleTake(await f.text()); });
$('add').addEventListener('click', () => change(() => { const y = S.keys.length ? Math.max(...S.keys.map(k => k.y)) + 1 : 0, k = { x: 0, y: sn(y), w: +$('nw').value, l: '', h: 0, id: S.nid++ }; fit([k]); S.keys.push(k); S.sel = k.id; }));
// 屬於哪一半，看最近的按鍵。dropHalf 用畫面上的位置判斷，換半時把 X 換算到另一塊板的座標
const near = (k, px, pos) => { const q = S.keys.filter(t => !isEnc(t) && t !== k); if (!isSplit() || !q.length) return k.h; const d = t => Math.hypot(pos(t) + t.w / 2 - px - k.w / 2, t.y - k.y); return q.reduce((a, b) => d(b) < d(a) ? b : a).h; };
const dropHalf = k => { const h = near(k, at(k), at); if (h !== k.h) { k.x = r3(at(k) - OFF[h]); k.h = h; } };
$('addk').addEventListener('click', () => change(() => { // 預設放在最上方外側；分離式先給旋鈕較少的那一半
  const n = h => S.keys.filter(q => isEnc(q) && q.h === h).length, h = isSplit() && n(1) < n(0) ? 1 : 0, ks = S.keys.filter(q => !isEnc(q) && (!isSplit() || q.h === h));
  const y = ks.length ? Math.min(...ks.map(q => q.y)) - 1.25 : 0, d = h ? -1 : 1, k = { t: 'enc', x: ks.length ? (h ? Math.max(...ks.map(q => q.x + q.w)) - 1 : Math.min(...ks.map(q => q.x))) : 0, y: r3(y), w: 1, l: '旋鈕', h, id: S.nid++, dia: 15, ccw: 'KC_VOLD', cw: 'KC_VOLU', press: 'KC_MUTE' };
  while (S.keys.some(q => isEnc(q) && (!isSplit() || q.h === k.h) && Math.abs(q.y - k.y) < 1.5 && Math.abs(q.x - k.x) < 1.5)) k.x = r3(k.x + d * 1.5);
  k.x = r3(k.x); fit([k]); S.keys.push(k); S.sel = k.id; S.slot = 'tl';
}));
$('del').addEventListener('click', () => { if (S.sel != null) change(() => { const no = new Set(team().map(k => k.id)); S.keys = S.keys.filter(k => !no.has(k.id)); G = new Set(); S.sel = null; }); });
const one = () => S.keys.find(k => k.id === S.sel);
$('ed').addEventListener('change', e => one() && change(() => { one().dia = +e.target.value; }));
$('er').addEventListener('change', e => { const v = PAIRS[e.target.value]; if (one() && v) change(() => { const k = one(); for (const [q, c] of [['tl', v[1]], ['tr', v[2]]]) { (k[q] ??= [])[S.lay] = c; for (let i = 0; i < S.lay; i++) k[q][i] ??= i ? TR : NO; } S.slot = 'c'; }); });
$('lays').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { S.lay = +b.dataset.l; draw(); keep(); } });
$('cats').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { S.cat = b.dataset.g; draw(); keep(); } });
$('acts').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { S.slot = b.dataset.s; draw(); keep(); } });
$('caps').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b && e.detail < 2) setCode(b.dataset.c); }); // 連點兩下只算一次
$('none').addEventListener('click', e => e.detail < 2 && setCode(NO)); $('trns').addEventListener('click', e => e.detail < 2 && setCode(TR));
$('half').addEventListener('click', () => one() && change(() => { // 換過去的位置已經有鍵，就排到那一半的內側
  const k = one(); k.h = k.h ? 0 : 1; const o = halfOf(k.h).filter(q => q !== k), g = isEnc(k) ? .5 : 0; if (o.length && overlaps([...o, k]).length > overlaps(o).length) k.x = r3(k.h ? Math.min(...o.map(q => q.x)) - k.w - g : Math.max(...o.map(q => q.x + q.w)) + g);
}));
$('kw').addEventListener('change', e => one() && change(() => { const k = one(), w = +e.target.value; if (k.a) k.x = r3(k.x + (k.w - w) / 2); k.w = w; }));
$('ka').addEventListener('change', e => { const v = num(e.target.value), k = one(); if (k && v !== null) turnBy(r3(angOf(v) - (k.a || 0))); e.target.value = one()?.a || 0; });
$('kl').addEventListener('click', () => turnBy(-15)); $('kr').addEventListener('click', () => turnBy(15)); $('multi').addEventListener('click', () => { multi = !multi; if (!multi && one()) G = new Set([S.sel]); draw(); });
for (const [i, a] of [['kx', 'x'], ['ky', 'y']]) $(i).addEventListener('change', e => { const v = num(e.target.value), k = one(); if (k && v !== null) { const m = Math.min(...S.keys.map(q => q[a])); change(() => { k[a] = r3(m + (k.a ? r3(v) : sn(v))); if (isEnc(k) && sym() !== 2) dropHalf(k); }); e.target.value = r3(k[a] - Math.min(...S.keys.map(q => q[a]))); } });
const hist = (a, b) => { if (!a.length) return; b.push(snap()); restore(a.pop()); S.sel = null; S.set.preset = ''; if (S.set.split !== '1') S.set.cur = '0'; refresh(); };
$('undo').addEventListener('click', () => hist(undo, redo)); $('redo').addEventListener('click', () => hist(redo, undo));
$('wdel').addEventListener('click', () => { const n = M.nets[S.net], ns = n && nodes(M, n); if (!ns || !ns[nsel] || ns[nsel].f) return; ns.splice(nsel, 1); nsel = -1; saveWire(n, ns, n.r); });
$('wr').addEventListener('change', e => { const n = M.nets[S.net]; if (n) saveWire(n, nodes(M, n), +e.target.value); });
const dropWires = f => { push(); for (const q of Object.keys(S.wires)) if (f(q)) delete S.wires[q]; nsel = -1; refresh(); };
$('wauto').addEventListener('click', () => { const n = M.nets[S.net]; if (n) dropWires(q => q === wkey(n) || (sym() && q.slice(2) === n.id)); });
$('wall').addEventListener('click', () => dropWires(q => sym() || q.startsWith(cur() + '|')));
const zoom = f => { const n = S.net >= 0 && S.net < M.nets.length && M.nets[S.net], q = n && nsel >= 0 && nodes(M, n)[nsel]; if (q) { Z.x = fx(q.x); Z.y = q.y; } Z.k = Math.max(1, Math.min(8, Z.k * f)); draw(); };
$('zi').addEventListener('click', () => zoom(1.6)); $('zo').addEventListener('click', () => zoom(1 / 1.6)); $('zf').addEventListener('click', () => { FIT = null; zoom(0); });
$('stage').addEventListener('wheel', e => { if (S.tab !== 3 || !e.ctrlKey || !M || M.errors.length) return; e.preventDefault(); const p = pt(e), k = Math.max(1, Math.min(8, Z.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2))), f = Z.k / k; Z.x = p.x + (Z.x - p.x) * f; Z.y = p.y + (Z.y - p.y) * f; Z.k = k; draw(); }, { passive: false });
const step = d => { nsel = -1; if (!M?.nets) return; const o = order(), i = o.indexOf(S.net); S.net = i < 0 ? o[d > 0 ? 0 : o.length - 1] : o[(i + d + o.length) % o.length]; draw(); keep(); };
$('next').addEventListener('click', () => step(1)); $('prev').addEventListener('click', () => step(-1)); $('allw').addEventListener('click', () => { S.net = -1; nsel = -1; draw(); keep(); });
$('nets').addEventListener('click', e => { const r = e.target.closest('[data-n]'); if (r) { nsel = -1; S.net = S.net === +r.dataset.n ? -1 : +r.dataset.n; draw(); keep(); } });

async function save(name, data) {
  $('fall').hidden = true;
  if (!M || M.errors.length) return;
  if (/^(線|走)/.test(name) && !CK.ok) { $('msg').className = 'bad'; $('msg').textContent = '已停止匯出。' + badText([{ h: cur(), man: CK.man.length }]); if (!CK.man.length) addFix([{ h: cur() }]); return; }
  try {
    if (window.claude?.use) { const d = await claude.use('downloads'); if (!d) throw 0; const raw = /\.(svg|csv|zip|png)$/.test(name); await d.save(raw ? { filename: name, data } : { filename: name.replace(/\.(\w+)$/, '-$1.zip'), data: zip({ [name]: data }) }); } // 這個網頁平台不收 DXF，先包成 ZIP
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  } catch (e) { if (e?.code === 'declined') return; if (typeof data !== 'string') { $('msg').className = 'bad'; $('msg').textContent = '這裡無法存檔。請用電腦的瀏覽器開啟這個網頁再存一次。'; return; } $('fall').hidden = false; $('fn').textContent = name; $('out').value = data; $('fall').scrollIntoView({ block: 'nearest' }); }
}
const sfx = () => label() ? '-' + label() : '';
const fw = () => { if (MS.some(m => m.errors.length || !check(m).ok)) { $('msg').className = 'bad'; const b = badWire(); $('msg').textContent = '韌體檔已停止匯出。' + badText(b) + MS.flatMap(m => m.errors).join(' '); addFix(b); return; } save('韌體資料包.zip', zip(pack(MS, 'custom_kb', { board: S.set.board, ball: S.set.ball === '1' }))); };
$('s0').addEventListener('click', async () => { if (MS.some(m => m.errors.length)) { $('msg').className = 'bad'; $('msg').textContent = '有一半的定位板算不出來，已停止匯出。' + MS.flatMap(m => m.errors).join(' '); return; } const old = $('msg').textContent, cls = $('msg').className; $('s0').disabled = true; $('msg').textContent = '正在產生列印檔，需要幾秒。'; await new Promise(r => setTimeout(r, 40)); try { await firmNow(); $('msg').textContent = '正在產生列印檔，需要幾秒。'; await save('3D列印檔.zip', await zipSmall(await printFiles())); } finally { $('s0').disabled = false; if ($('msg').textContent.startsWith('正在產生')) { $('msg').textContent = old; $('msg').className = cls; } } });
$('hw').innerHTML = TRY.map((w, i) => `<option value="${w}">${w.toFixed(1)} mm（試片第 ${i + 1} 格）</option>`).join('');
$('dw').innerHTML = TRYD.map((w, i) => `<option value="${w}">${w.toFixed(1)} mm（二極體試片第 ${i + 1} 格）</option>`).join('');
$('s1').addEventListener('click', () => M && !M.errors.length && save(`定位板${sfx()}.dxf`, plateDxf(M)));
$('s2').addEventListener('click', () => M && !M.errors.length && save(`定位板${sfx()}.svg`, file(M.W, M.H, plateSvg(M, { ...F, plate: 'none' }))));
$('s3').addEventListener('click', () => M && !M.errors.length && save(`走線圖${sfx()}.svg`, outWire()));
$('s4').addEventListener('click', () => M && !M.errors.length && save(`走線圖${sfx()}-背面.dxf`, wireDxf(M)));
$('s5').addEventListener('click', () => M && !M.errors.length && save(`線表${sfx()}.csv`, csv(M)));
$('s6').addEventListener('click', fw);
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('out').value); $('copy').textContent = '已複製'; } catch (e) { $('out').select(); } });

let note3 = '';
// 下緣固定 10 mm：舊存檔或匯入的排列，把放在按鍵下方、或會把下緣撐寬的二極體和主控改到上方
function obey() {
  let n = 0; for (const c of S.mcu) { const o = lifted(c); if (o === c) continue; if (o.side !== c.side) { c.gx = c.gy = null; if (c.usb === 'down') c.usb = 'up'; } if (o.bs !== c.bs) Object.assign(c, { by: null, bgx: null, bx: 0 }); Object.assign(c, { side: o.side, bs: o.bs }); n++; }
  calc(); if (S.set.dio === 'bank') { const bad = MS.map(m => m.errors.some(e => e.includes('下緣固定'))), all = sym() && bad.some(Boolean); S.mcu.forEach((c, h) => { if ((all || bad[h]) && c.bs !== 'top') { Object.assign(c, { bs: 'top', by: null, bgx: null, bx: 0 }); n++; } }); }
  if (n) note3 = `下緣現在固定 ${EDGE} mm，所以放在下緣的二極體或主控已經改到按鍵上方。`;
}
function start(d) {
  let v = d && d.keys ? d : null;
  if (!v) try { v = JSON.parse(localStorage.getItem('hw-kb-2')); } catch (e) {}
  if (!v) try { const o = JSON.parse(localStorage.getItem('hw-kb-1')); if (o && Array.isArray(o.keys)) v = { keys: o.keys, nid: o.nid, set: { snap: o.set?.snap || '0.25', kerf: o.set?.kerf || '0', split: '0', board: 'pico', preset: o.set?.preset || '' } }; } catch (e) {}
  if (v && Array.isArray(v.keys)) { v.keys.forEach(k => { k.h = k.h || 0; if (k.a != null && !(k.a = angOf(k.a))) delete k.a; }); fit(v.keys); v.lay = LT.includes(v.lay) ? v.lay : 0; if (!CATS.some(c => c[0] === v.cat)) v.cat = 'abc'; }
  if (v && v.set && !v.set.dio) { v.set.dio = v.set.split === '1' ? 'bank' : 'key'; v.set.d = '1'; }
  if (v) v.wires = v.wires || {};
  if (v) v.op = ''; if (v && v.set) { v.set.board = 'pico'; v.set.lnk = 'm8'; for (const k in v.set) if (!$(k)) delete v.set[k]; } // 目前只開放 Pico，舊存檔一併轉換；接口定案用 M8；已經拿掉的功能，存過的設定也丟掉
  if (v && Array.isArray(v.keys)) S = { ...S, ...v, set: { ...S.set, ...v.set } }; else { S.set.sym = '1'; load('split48'); }
  obey(); refresh(); if (note3) $('klem').textContent = note3; note3 = '';
}
window.claude?.hot?.snapshot?.(() => S);
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
}
