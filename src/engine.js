// ---- 計算引擎：頁面和背景執行緒共用同一套程式，結果才會一樣 ----
// q：{ halves: [[按鍵], …], opt: [每塊板的擺法], pair: 左右一起算, wires: 手動走線, look: 外框和鏤空, kase: 底殼, hw, dw }。up：自動補強的程度 { level, aid }
function makeBoards(q, quick, up) {
  const ms = q.pair ? buildPair(q.halves[0], q.halves[1], q.opt[0], q.opt[1], quick) : q.halves.map((k, i) => build(k, q.opt[i], quick));
  if (!quick) ms.forEach((m, i) => { if (!m.errors.length) applyWires(m, q.wires, i); });
  fitForm(ms, { ...q.look, draft: !!quick }); planCase(ms, { ...q.kase, on: q.kase.on && !quick, level: up ? up.level : 0, aid: up ? up.aid : [] }); return ms;
}
// 穩固度的計算步驟。ms 是還沒補強的板子
const firmRun = (ms, q, shape) => firmSteps((level, aid) => { if (!level) return ms; const c = ms.map(m => ({ ...m, cut: [...m.cut] })); planCase(c, { ...q.kase, level, aid }); return c; }, (m, level) => level ? plateShape(m, q.hw, undefined, q.dw) : shape(m));
// 三角面清單轉成頂點和法線；夾角小於 35 度的相鄰面平滑過渡，圓角才不會一格一格。用頂點的夾角加權，三角形切法不同也不會出現條紋
function smooth(tri, conv) {
  const n = tri.length, P = new Float64Array(n * 9), F = new Float64Array(n * 3), len = new Float64Array(n), w = new Float64Array(n * 3), vid = new Int32Array(n * 3), size = 1 << Math.ceil(Math.log2(n * 6 + 16)), slot = new Int32Array(size).fill(-1), Q = new Int32Array(n * 9), head = new Int32Array(n * 3), next = new Int32Array(n * 3); let k = 0, nv = 0;
  const fn = typeof conv === 'function', ox = fn ? 0 : conv.ox, sx = fn ? 0 : conv.sx, oz = fn ? 0 : conv.oz, sz = fn ? 0 : conv.sz;
  for (let ti = 0; ti < n; ti++) {
    const t = tri[ti], o = k * 9;
    if (fn) { for (let i = 0; i < 3; i++) { const p = conv(t[i]); P[o + i * 3] = p[0]; P[o + i * 3 + 1] = p[1]; P[o + i * 3 + 2] = p[2]; } }
    else { for (let i = 0; i < 3; i++) { const p = t[i]; P[o + i * 3] = ox + sx * p[0]; P[o + i * 3 + 1] = -p[2]; P[o + i * 3 + 2] = oz + sz * p[1]; } }
    const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-9) continue;
    F[k * 3] = nx; F[k * 3 + 1] = ny; F[k * 3 + 2] = nz; len[k] = l;
    for (let i = 0; i < 3; i++) {
      const a = o + i * 3, b = o + ((i + 1) % 3) * 3, c = o + ((i + 2) % 3) * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], ex = P[c] - P[a], ey = P[c + 1] - P[a + 1], ez = P[c + 2] - P[a + 2], m = Math.sqrt((dx * dx + dy * dy + dz * dz) * (ex * ex + ey * ey + ez * ez)) || 1, e = k * 3 + i;
      w[e] = Math.acos(Math.max(-1, Math.min(1, (dx * ex + dy * ey + dz * ez) / m))) / l; const X = Q[a] = Math.round(P[a] * 200), Y = Q[a + 1] = Math.round(P[a + 1] * 200), Z = Q[a + 2] = Math.round(P[a + 2] * 200);
      let h = (Math.imul(X, 73856093) ^ Math.imul(Y, 19349663) ^ Math.imul(Z, 83492791)) & (size - 1); for (;;) { const s = slot[h]; if (s < 0) { slot[h] = e; vid[e] = nv; head[nv++] = e; next[e] = -1; break; } if (Q[s * 3] === X && Q[s * 3 + 1] === Y && Q[s * 3 + 2] === Z) { const v = vid[e] = vid[s]; next[e] = head[v]; head[v] = e; break; } h = (h + 1) & (size - 1); }
    } k++;
  }
  const pos = new Float32Array(k * 9), nor = new Float32Array(k * 9); pos.set(P.subarray(0, k * 9));
  for (let i = 0; i < k; i++) { const ax = F[i * 3], ay = F[i * 3 + 1], az = F[i * 3 + 2], cut = 0.82 * len[i]; for (let j = 0; j < 3; j++) { let x = 0, y = 0, z = 0; for (let e = head[vid[i * 3 + j]]; e >= 0; e = next[e]) { const f = (e / 3) | 0, bx = F[f * 3], by = F[f * 3 + 1], bz = F[f * 3 + 2]; if (bx * ax + by * ay + bz * az > cut * len[f]) { x += bx * w[e]; y += by * w[e]; z += bz * w[e]; } } const l = Math.sqrt(x * x + y * y + z * z) || 1, o = (i * 3 + j) * 3; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l; } }
  return { pos, nor };
}
const rev = t => [t[2], t[1], t[0]];
const mirrorMesh = (g, W) => {
  if (!g) return null; const n = g.pos.length, pos = new Float32Array(n), nor = new Float32Array(n), sp = g.pos, sn = g.nor;
  for (let i = 0; i < n; i += 9) {
    pos[i] = W - sp[i]; pos[i + 1] = sp[i + 1]; pos[i + 2] = sp[i + 2];
    pos[i + 3] = W - sp[i + 6]; pos[i + 4] = sp[i + 7]; pos[i + 5] = sp[i + 8];
    pos[i + 6] = W - sp[i + 3]; pos[i + 7] = sp[i + 4]; pos[i + 8] = sp[i + 5];
    nor[i] = -sn[i]; nor[i + 1] = sn[i + 1]; nor[i + 2] = sn[i + 2];
    nor[i + 3] = -sn[i + 6]; nor[i + 4] = sn[i + 7]; nor[i + 5] = sn[i + 8];
    nor[i + 6] = -sn[i + 3]; nor[i + 7] = sn[i + 4]; nor[i + 8] = sn[i + 5];
  }
  return { pos, nor };
};
// 一塊板在 3D 預覽裡最花時間的幾個零件：定位板、底殼、腳座、接口區塊
const MESH = new WeakMap(), meshOf = (m, shape) => {
  if (MESH.has(m)) return MESH.get(m); const c = m.cas;
  // 左右完全對稱時直接鏡射另一半已算好的網格，不必重算三角化與法線
  if (m.mate && MESH.has(m.mate) && (!c ? !m.mate.cas : m.mate.cas && m.mate.cas.O === c.O && m.mate.cas.floor && c.floor && Math.abs(m.mate.cas.floor.open - c.floor.open) < 1e-6)) {
    if (c) kaseOf(m, shape);
    const o = MESH.get(m.mate), out = { plate: mirrorMesh(o.plate, m.W), kase: c ? mirrorMesh(o.kase, c.W) : null, lugs: c ? o.lugs.map(l => mirrorMesh(l, c.W)) : [], block: o.block ? mirrorMesh(o.block, c.W) : null };
    MESH.set(m, out); return out;
  }
  const f = c && c.flip, out = { plate: smooth(platePrism(shape), { ox: m.W, sx: -1, oz: m.H, sz: -1 }), kase: null, lugs: [], block: null };
  if (c) { const s = kaseOf(m, shape), T = l => f ? l.map(rev) : l, at = { ox: f ? c.W : 0, sx: f ? -1 : 1, oz: 0, sz: 1 }; out.kase = smooth(T(s.tri), at); out.lugs = s.lugs.map((l, i) => smooth(T(lugSolid(l.e, c, i, 1).tri), at)); if (c.link) out.block = smooth(T(blockAt(m, 1).tri), at); }
  MESH.set(m, out); return out;
};
// 背景執行緒：firm 算穩固度，view 算定位板的形狀和 3D 模型。新的工作來了，舊的就不算完
function backJobs() {
  const last = {}; let cache = null;
  self.onmessage = e => { const { kind, key, q, up } = e.data; last[kind] = key; const old = () => last[kind] !== key, send = (what, data, move) => { if (!old()) self.postMessage({ what, key, ...data }, move || []); };
    setTimeout(() => { if (old()) return;
      const reuse = kind === 'print' && cache && cache.key === key;
      const ms = reuse ? cache.ms : makeBoards(q, false, up); if (ms.some(m => m.errors.length)) return send(kind, {});
      const S = reuse ? cache.S : new Map(), shape = m => { if (!S.has(m)) S.set(m, plateShape(m, q.hw, undefined, q.dw)); return S.get(m); };
      if (kind === 'firm') { const it = firmRun(ms, q, shape), go = () => { if (old()) return; const r = it.next(); if (r.done) { const v = r.value, b = v && v.level ? makeBoards(q, false, v) : null, sh = b ? b.map(shape) : ms.map(shape), fl = (b || ms).map(m => m.cas ? m.cas.floor : null); send('firm', { r: v, ms: b, shapes: sh, floors: fl }); } else setTimeout(go, 0); }; return go(); }
      if (kind === 'print') { if (up) ms.forEach((m, i) => { if (m.cas) m.cas.firm = up.firm[i]; }); return self.postMessage({ what: 'print', key, files: printPack(ms, q.hw, q.dw, e.data.tilt, ms.map(shape)) }); }
      const list = ms.map(shape); cache = { key, ms, S }; send('shape', { shapes: list, floors: ms.map(m => m.cas ? m.cas.floor : null) });
      setTimeout(() => { if (old()) return; const mesh = ms.map((m, i) => meshOf(m, list[i])), extra = ms.map(m => m.cas ? { screws: m.cas.screws, open: m.cas.open, sideOpen: m.cas.sideOpen } : null), bufs = mesh.flatMap(q => [q.plate, q.kase, q.block, ...q.lugs]).filter(Boolean).flatMap(g => [g.pos.buffer, g.nor.buffer]); send('mesh', { mesh, extra }, bufs); }, 0); }, 0); };
}
