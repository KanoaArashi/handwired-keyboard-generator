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
  const n = tri.length, P = new Float64Array(n * 9), F = new Float64Array(n * 3), len = new Float64Array(n), w = new Float64Array(n * 3), vid = new Int32Array(n * 3), size = 1 << Math.ceil(Math.log2(n * 6 + 16)), slot = new Int32Array(size).fill(-1), Q = new Int32Array(n * 9), head = [], next = new Int32Array(n * 3); let k = 0;
  for (const t of tri) {
    const o = k * 9; for (let i = 0; i < 3; i++) { const p = conv(t[i]); P[o + i * 3] = p[0]; P[o + i * 3 + 1] = p[1]; P[o + i * 3 + 2] = p[2]; }
    const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-9) continue;
    F[k * 3] = nx; F[k * 3 + 1] = ny; F[k * 3 + 2] = nz; len[k] = l;
    for (let i = 0; i < 3; i++) {
      const a = o + i * 3, b = o + (i + 1) % 3 * 3, c = o + (i + 2) % 3 * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], ex = P[c] - P[a], ey = P[c + 1] - P[a + 1], ez = P[c + 2] - P[a + 2], m = Math.sqrt((dx * dx + dy * dy + dz * dz) * (ex * ex + ey * ey + ez * ez)) || 1, e = k * 3 + i;
      w[e] = Math.acos(Math.max(-1, Math.min(1, (dx * ex + dy * ey + dz * ez) / m))) / l; const X = Q[a] = Math.round(P[a] * 200), Y = Q[a + 1] = Math.round(P[a + 1] * 200), Z = Q[a + 2] = Math.round(P[a + 2] * 200);
      let h = (Math.imul(X, 73856093) ^ Math.imul(Y, 19349663) ^ Math.imul(Z, 83492791)) & (size - 1); for (;;) { const s = slot[h]; if (s < 0) { slot[h] = e; vid[e] = head.length; head.push(e); next[e] = -1; break; } if (Q[s * 3] === X && Q[s * 3 + 1] === Y && Q[s * 3 + 2] === Z) { const v = vid[e] = vid[s]; next[e] = head[v]; head[v] = e; break; } h = (h + 1) & (size - 1); }
    } k++;
  }
  const pos = new Float32Array(k * 9), nor = new Float32Array(k * 9); pos.set(P.subarray(0, k * 9));
  for (let i = 0; i < k; i++) { const ax = F[i * 3], ay = F[i * 3 + 1], az = F[i * 3 + 2], cut = 0.82 * len[i]; for (let j = 0; j < 3; j++) { let x = 0, y = 0, z = 0; for (let e = head[vid[i * 3 + j]]; e >= 0; e = next[e]) { const f = (e / 3) | 0, bx = F[f * 3], by = F[f * 3 + 1], bz = F[f * 3 + 2]; if (bx * ax + by * ay + bz * az > cut * len[f]) { x += bx * w[e]; y += by * w[e]; z += bz * w[e]; } } const l = Math.sqrt(x * x + y * y + z * z) || 1, o = (i * 3 + j) * 3; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l; } }
  return { pos, nor };
}
const rev = t => [t[2], t[1], t[0]];
// 一塊板在 3D 預覽裡最花時間的幾個零件：定位板、底殼、腳座
const MESH = new WeakMap(), meshOf = (m, shape) => {
  if (MESH.has(m)) return MESH.get(m); const c = m.cas, f = c && c.flip, X = x => f ? c.W - x : x, out = { plate: smooth(platePrism(shape), p => [m.W - p[0], -p[2], m.H - p[1]]), kase: null, lugs: [], pod: null };
  if (c) { const s = kaseOf(m, shape), T = l => f ? l.map(rev) : l, at = p => [X(p[0]), -p[2], p[1]]; out.kase = smooth(T(s.tri), at); out.lugs = s.lugs.map((l, i) => l && smooth(T(lugSolid(l.e, c, i, 1).tri), at)); if (c.tb) out.pod = smooth(T(podSolid(c, 1).tri), at); }
  MESH.set(m, out); return out;
};
// 背景執行緒：firm 算穩固度，view 算定位板的形狀和 3D 模型。新的工作來了，舊的就不算完
function backJobs() {
  const last = {}; self.onmessage = e => { const { kind, key, q, up } = e.data; last[kind] = key; const old = () => last[kind] !== key, send = (what, data, move) => { if (!old()) self.postMessage({ what, key, ...data }, move || []); };
    setTimeout(() => { if (old()) return; const ms = makeBoards(q, false, up); if (ms.some(m => m.errors.length)) return send(kind, {}); const S = new Map(), shape = m => { if (!S.has(m)) S.set(m, plateShape(m, q.hw, undefined, q.dw)); return S.get(m); };
      if (kind === 'firm') { const it = firmRun(ms, q, shape), go = () => { if (old()) return; const r = it.next(); if (r.done) { const v = r.value, b = v && v.level ? makeBoards(q, false, v) : null; send('firm', { r: v, ms: b, shapes: b && b.map(shape) }); } else setTimeout(go, 0); }; return go(); }
      if (kind === 'print') { if (up) ms.forEach((m, i) => { if (m.cas) m.cas.firm = up.firm[i]; }); return self.postMessage({ what: 'print', key, files: printPack(ms, q.hw, q.dw, e.data.tilt) }); }
      const list = ms.map(shape); send('shape', { shapes: list, floors: ms.map(m => m.cas ? m.cas.floor : null) });
      setTimeout(() => { if (old()) return; const mesh = ms.map((m, i) => meshOf(m, list[i])), extra = ms.map(m => m.cas ? { screws: m.cas.screws, open: m.cas.open, sideOpen: m.cas.sideOpen } : null), bufs = mesh.flatMap(q => [q.plate, q.kase, q.pod, ...q.lugs]).filter(Boolean).flatMap(g => [g.pos.buffer, g.nor.buffer]); send('mesh', { mesh, extra }, bufs); }, 0); }, 0); };
}
