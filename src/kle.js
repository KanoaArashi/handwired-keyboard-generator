// 讀取 keyboard-layout-editor.com 的檔案（Raw data 貼上的文字，或下載的 .json）。規則照該站的 serial.js
// Raw data 不是標準 JSON：最外層沒有中括號，屬性名稱沒有引號，所以自己讀，不用 eval
function kleRead(text) {
  let i = 0; const s = '[' + String(text).replace(/^\uFEFF/, '') + ']', bad = () => { throw new Error('格式不對'); }, ws = () => { while (/\s/.test(s[i] || '')) i++; return s[i]; };
  const str = q => { let j = i + 1; for (; s[j] !== q; j++) { if (j >= s.length) bad(); if (s[j] === '\\') j++; } const raw = s.slice(i + 1, j); i = j + 1; return raw.replace(/\\(u[0-9a-fA-F]{4}|[\s\S])/g, (_, c) => c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : { n: '\n', t: '\t', r: '', b: '', f: '' }[c] ?? c); };
  const val = d => {
    const c = ws(); if (d > 12 || c === undefined) bad(); if (c === '"' || c === "'") return str(c);
    if (c === '[') { const a = []; i++; while (ws() !== ']') { a.push(val(d + 1)); if (ws() === ',') i++; else if (s[i] !== ']') bad(); } i++; return a; }
    if (c === '{') { const o = Object.create(null); i++; while (ws() !== '}') { const k = s[i] === '"' || s[i] === "'" ? str(s[i]) : (/^[\w$]+/.exec(s.slice(i, i + 60)) || bad())[0]; if (/^[\w$]/.test(s[i]) && s.startsWith(k, i)) i += k.length; if (ws() !== ':') bad(); i++; o[k] = val(d + 1); if (ws() === ',') i++; else if (s[i] !== '}') bad(); } i++; return o; }
    const m = /^(true|false|null|[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?)/.exec(s.slice(i, i + 40)) || bad(); i += m[0].length; return m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'null' ? null : +m[0];
  };
  let a = val(0); if (ws() !== undefined) bad();
  if (a.length === 1 && a[0] && !Array.isArray(a[0]) && typeof a[0] === 'object' && a[0].layouts) a = a[0].layouts.keymap || bad(); // Vial 和 VIA 的 json 把同樣的格式放在 layouts.keymap
  else if (a.length === 1 && Array.isArray(a[0]) && a[0].some(r => Array.isArray(r))) a = a[0];
  return a.some(r => Array.isArray(r) && r.some(q => typeof q === 'string')) ? a : bad();
}
// 展開成一顆一顆的鍵：左上角、寬高、旋轉
function kleKeys(rows) {
  const out = [], n = v => typeof v === 'number' && Number.isFinite(v) ? v : 0; let c = { x: 0, y: 0, w: 1, h: 1, d: false }, r = 0, rx = 0, ry = 0;
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    for (const q of row) {
      if (typeof q === 'string') { out.push({ ...c, r, rx, ry, t: q.split('\n') }); c.x += c.w; c.w = c.h = 1; c.d = false; continue; }
      if (!q || typeof q !== 'object') continue;
      if (q.r != null) r = n(q.r); if (q.rx != null || q.ry != null) { if (q.rx != null) rx = n(q.rx); if (q.ry != null) ry = n(q.ry); c.x = rx; c.y = ry; }
      c.x += n(q.x); c.y += n(q.y); if (n(q.w) > 0) c.w = q.w; if (n(q.h) > 0) c.h = q.h; if (q.d) c.d = true;
    }
    c.y++; c.x = rx;
  }
  return out;
}
// 鍵帽上的字換成鍵碼。一顆鍵可能有好幾個字，例如 "!\n1"：上面是 Shift 的字，下面才是這顆鍵
const KLEW = (() => {
  const o = {}, add = (c, s) => s.split('|').forEach(t => { o[t] = c; });
  for (const [c, s] of Object.entries({ KC_ESC: 'esc|escape', KC_TAB: 'tab|tab ↹', KC_CAPS: 'caps|caps lock|capslock', KC_LSFT: 'shift|lshift|left shift|l shift|⇧', KC_RSFT: 'rshift|right shift|r shift', KC_LCTL: 'ctrl|control|ctl|lctrl|left ctrl|l ctrl|⌃', KC_RCTL: 'rctrl|right ctrl|r ctrl', KC_LALT: 'alt|option|opt|lalt|left alt|⌥', KC_RALT: 'ralt|right alt|alt gr|altgr|alt graph', KC_LGUI: 'win|windows|super|gui|meta|os|cmd|command|⌘|lgui|left win|lwin', KC_RGUI: 'rwin|right win|rgui', KC_APP: 'menu|app|application', KC_SPC: 'space|spacebar|spc', KC_ENT: 'enter|return|ent|↵|⏎', KC_BSPC: 'backspace|back space|back|bksp|bspc|bs|⌫', KC_DEL: 'delete|del|⌦', KC_INS: 'insert|ins', KC_HOME: 'home', KC_END: 'end', KC_PGUP: 'pgup|page up|pg up|pageup', KC_PGDN: 'pgdn|page down|pg dn|pagedown|pgdown', KC_LEFT: '←|⇦|left|left arrow|◄|◀', KC_RGHT: '→|⇨|right|right arrow|►|▶', KC_UP: '↑|up|up arrow|▲', KC_DOWN: '↓|⇩|down|down arrow|▼', KC_PSCR: 'printscr sysreq|printscr|prtsc sysrq|prtsc|print screen|prtscr|prt sc|printscreen|print|psc', KC_SCRL: 'scroll lock|scrlk|scroll|scrolllock|scrlock', KC_PAUS: 'pause|break|pause break', KC_NUM: 'num lock|num|numlock|nmlk', 'MO(1)': 'lower|layer 1|mo(1)|fn1|l1', 'MO(2)': 'raise|layer 2|mo(2)|fn2|l2', 'MO(3)': 'adjust|layer 3|mo(3)|fn3|l3', KC_MUTE: 'mute', KC_VOLU: 'vol up|vol+|volume up', KC_VOLD: 'vol down|vol-|volume down', KC_MPLY: 'play|play/pause' })) add(c, s);
  o['¬'] = 'KC_GRV'; for (const [a, c] of ['-MINS', '=EQL', '[LBRC', ']RBRC', '\\BSLS', ';SCLN', "'QUOT", ',COMM', '.DOT', '/SLSH', '`GRV'].map(t => [t[0], 'KC_' + t.slice(1)])) o[a] = c;
  return o;
})();
const kleText = t => { // 去掉圖示和網頁標記
  const ic = /class\s*=\s*['"]([^'"]*)/i.exec(t); let s = String(t).replace(/<[^>]*>/g, ' ').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => ({ uarr: '↑', darr: '↓', larr: '←', rarr: '→', lt: '<', gt: '>', amp: '&', nbsp: ' ', quot: '"' })[e.toLowerCase()] ?? (e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, parseInt(e.slice(/x/i.test(e[1]) ? 2 : 1), /x/i.test(e[1]) ? 16 : 10) || 32)) : ' ')).replace(/\s+/g, ' ').trim();
  if (!s && ic) { const q = ic[1].toLowerCase(), m = /(?:arrow|chevron|caret|angle).*(up|down|left|right)/.exec(q); s = /windows|win-?\d|linux|apple|command/.test(q) ? 'win' : m ? m[1] : ''; } return s;
};
function kleCode(t, pad) {
  const p = t.map(kleText), low = p.map(s => s.toLowerCase()), [a = '', b = ''] = low, ch = s => /^[a-z0-9\-=[\]\\;',./`]$/.test(s);
  const one = s => s === 'fn' ? 'fn' : /^[a-z0-9]$/.test(s) || /^f([1-9]|1\d|2[0-4])$/.test(s) ? 'KC_' + s.toUpperCase() : /^(kc_\w+|mo\(\d\)|tg\(\d\)|osl\(\d\))$/.test(s) && CODE[s.toUpperCase()] ? s.toUpperCase() : KLEW[s] || '';
  if (!low.some(Boolean)) return NO;
  if (pad) { const q = { '/': 'PSLS', '*': 'PAST', '-': 'PMNS', '+': 'PPLS', enter: 'PENT', '.': 'PDOT', del: 'PDOT' }, d = low.find(s => /^\d$/.test(s)), z = low.map(s => q[s]).find(Boolean); if (d || z) return 'KC_P' + (d || z.slice(1)); }
  if (/^[a-z]$/.test(a)) return one(a); // 字母鍵上的其他字是別層的功能
  if (/^\d$/.test(a) && !ch(b)) return one(a);
  if (ch(b) && (a.length < 2 || !one(a))) return one(b); // "!\n1" 或 ";\n,"：下面那個才是這顆鍵
  return one(a) || one(b) || low.map(one).find(Boolean) || (CATS[1][2].find(q => p.includes(q[1])) || [NO])[0];
}
// 主程式：回傳可以直接放進產生器的鍵，和要告訴使用者的事
function kleImport(text) {
  const all = kleKeys(kleRead(text)), rc = /^\d+,\d+$/, info = { turned: 0, tall: 0, knobs: 0, blank: 0 };
  const knob = all.filter(k => k.t[9] === 'e'); info.knobs = new Set(knob.map(k => k.t[0].split(',')[0])).size;
  let ks = all.filter(k => !k.d && k.t[9] !== 'e' && !(rc.test(k.t[0]) && /^\d+,[1-9]\d*$/.test(k.t[3] || ''))); // VIA 的其他排法選項只留第一種
  if (!ks.length) throw new Error('裡面沒有按鍵'); if (ks.length > 200) throw new Error(`有 ${ks.length} 顆鍵，超過 200 顆，請先拆開`);
  const arrow = ks.some(k => k.t.some(t => kleText(t) === '⇩')); if (arrow) ks = ks.map(k => ({ ...k, t: k.t.map(t => kleText(t) === '⇧' ? '↑' : t) }));
  const num = ks.find(k => k.r === 0 && k.t.some(q => KLEW[kleText(q).toLowerCase()] === 'KC_NUM')), out = [], G = new Map(), clean = v => Math.round(v * 1000) / 1000;
  for (const k of ks) {
    const a = k.r * Math.PI / 180, q = ((k.r % 180) + 180) % 180, mx = k.x + k.w / 2, my = k.y + k.h / 2, cx = k.rx + Math.cos(a) * (mx - k.rx) - Math.sin(a) * (my - k.ry), cy = k.ry + Math.sin(a) * (mx - k.rx) + Math.cos(a) * (my - k.ry);
    const flip = Math.abs(q - 90) < .01, w = flip ? k.h : k.w, h = flip ? k.w : k.h, pad = num && k.r === 0 && k.x > num.x - .01 && k.x < num.x + 3.99 && k.y > num.y - .01, code = kleCode(k.t.map(t => rc.test(t) ? '' : t), pad), raw = k.t.map(kleText).find(t => t && !rc.test(t)) || '';
    if (h > 1.01) info.tall++; const e = { cx, cy, w, c: [code], raw }; out.push(e); // 直的鍵：軸在正中央，鍵帽寬度照原本
    if (q > .01 && q < 179.99 && !flip) { info.turned++; const id = q > 90 ? q - 180 : q; e.r = id * Math.PI / 180; const g = clean(id); G.set(g, [...(G.get(g) || []), e]); }
  }
  // 斜的鍵轉正：同一個角度的鍵當成一塊，繞自己的中心轉回來，塊裡面的間距不變。放回去會碰到別的鍵，就移到最近的空位。右邊的塊用鏡射座標算，左右才會對稱
  const still = out.filter(k => !k.r), lo = Math.min(...out.map(k => k.cx - k.w / 2)), hi = Math.max(...out.map(k => k.cx + k.w / 2)), A = (lo + hi) / 2, x0 = still.length ? Math.min(...still.map(k => k.cx - k.w / 2)) : lo, y0 = still.length ? Math.min(...still.map(k => k.cy)) : Math.min(...out.map(k => k.cy));
  const hit = (a, b) => Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 - .001 && Math.abs(a.cy - b.cy) < .999, sr = still.filter(k => k.cx > A).map(k => k.cx + k.w / 2), e1 = sr.length ? Math.max(...sr) : x0 + Math.round((hi - lo) * 4) / 4, blocks = [];
  for (const g of G.values()) { const L = g.filter(k => k.cx < A - .01), R = g.filter(k => k.cx > A + .01), C = g.filter(k => Math.abs(k.cx - A) <= .01); for (const b of [L, R, C]) if (b.length) blocks.push(b); }
  blocks.sort((a, b) => b.length - a.length || Math.abs(a[0].r) - Math.abs(b[0].r) || a[0].cx - b[0].cx); const done = [...still];
  for (const b of blocks) {
    const n = b.length, ox = b.reduce((s, k) => s + k.cx, 0) / n, oy = b.reduce((s, k) => s + k.cy, 0) / n, c = Math.cos(-b[0].r), s = Math.sin(-b[0].r), side = Math.abs(ox - A) <= .01 ? 0 : ox < A ? -1 : 1, m = side > 0 ? -1 : 1;
    for (const k of b) { const dx = k.cx - ox, dy = k.cy - oy; k.cx = ox + dx * c - dy * s; k.cy = oy + dx * s + dy * c; }
    const f = b.reduce((p, k) => k.cy < p.cy - .01 || (Math.abs(k.cy - p.cy) < .01 && m * k.cx < m * p.cx) ? k : p), e0 = side > 0 ? e1 : x0, u = m * (f.cx - m * f.w / 2 - e0), gx = m * (Math.round(u * 4) / 4 - u), gy = Math.round((f.cy - y0) * 4) / 4 - (f.cy - y0), tries = []; // 對齊 0.25u
    for (let i = -16; i <= 16; i++) for (let j = -12; j <= 12; j++) tries.push([gx + m * i / 4, gy + j / 4, i, j]);
    tries.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]) || q[3] - p[3] || p[2] - q[2]);
    const t = tries.find(([dx, dy]) => b.every(k => { const z = { cx: k.cx + dx, cy: k.cy + dy, w: k.w }; return (!side || side * (z.cx - A) >= z.w / 2 - .001) && !done.some(q => hit(z, q)); })) || tries[0];
    for (const k of b) { k.cx += t[0]; k.cy += t[1]; done.push(k); }
  }
  // 分離式：相鄰的鍵連成一群，最大的兩群左右分開 0.7u 以上，而且各有四分之一以上的鍵
  const id = out.map((_, i) => i), root = i => id[i] === i ? i : id[i] = root(id[i]);
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const a = out[i], b = out[j]; if (Math.hypot(Math.max(0, Math.abs(a.cx - b.cx) - (a.w + b.w) / 2), Math.max(0, Math.abs(a.cy - b.cy) - 1)) < .7) id[root(i)] = root(j); }
  const grp = Object.values(out.reduce((o, k, i) => { (o[root(i)] ??= []).push(k); return o; }, {})).sort((a, b) => b.length - a.length), mid = g => g.reduce((s, k) => s + k.cx, 0) / g.length, midy = g => g.reduce((s, k) => s + k.cy, 0) / g.length;
  const split = grp.length > 1 && grp[1].length >= out.length / 4 && Math.abs(mid(grp[0]) - mid(grp[1])) > Math.abs(midy(grp[0]) - midy(grp[1])) * 2;
  if (split) { const [L, R] = mid(grp[0]) < mid(grp[1]) ? grp : [grp[1], grp[0]], far = (k, g) => Math.min(...g.map(q => Math.hypot(k.cx - q.cx, k.cy - q.cy))); for (const g of grp) for (const k of g) k.h = g === L ? 0 : g === R ? 1 : far(k, L) <= far(k, R) ? 0 : 1; }
  // 重複的修飾鍵，右邊那顆用右側版本；Fn 用還沒用到的圖層
  const sorted = [...out].sort((a, b) => a.cx - b.cx), has = c => out.some(k => k.c[0] === c);
  for (const c of ['KC_LSFT', 'KC_LCTL', 'KC_LALT', 'KC_LGUI']) if (!has(c.replace('_L', '_R'))) sorted.filter(k => k.c[0] === c).slice(1).forEach(k => { k.c[0] = c.replace('_L', '_R'); });
  const low = Math.max(...out.map(k => k.cy)); if (!has('KC_SPC')) out.filter(k => k.c[0] === NO && !k.raw && k.w >= 1.99 && k.cy > low - 1.6).forEach(k => { k.c[0] = 'KC_SPC'; });
  const fn = has('MO(1)') ? 'MO(3)' : 'MO(1)'; for (const k of out) if (k.c[0] === 'fn') k.c[0] = fn;
  const minX = Math.min(...out.map(k => k.cx - k.w / 2)), minY = Math.min(...out.map(k => k.cy)); info.blank = out.filter(k => k.c[0] === NO).length;
  return { split, info, keys: out.map(k => ({ x: clean(k.cx - k.w / 2 - minX), y: clean(k.cy - minY), w: clean(k.w), h: split ? k.h : 0, l: lab(k.c[0]), c: [k.c[0]], ...(k.c[0] === NO && k.raw ? { o: k.raw.slice(0, 20) } : {}) })) };
}
