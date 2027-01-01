// ---- 穩固度估算 ----
// 定位板和底面各當成一層薄板，切成 6 mm 的方格，格子的硬度依實心比例打折。兩層之間用支撐柱和螺絲柱相連，所以像三明治一樣比單層硬很多。側壁是底面邊緣的樑，支撐柱只能推不能拉，螺絲上下拉住
const MAT = { E: 1900, nu: 0.35, load: 30, cell: 6, pf: 1.5, pp: 2.5, qf: 1.5, qp: 1, web: 0.3, tor: 0.5, post: 1, ok: 1.6, soft: 2.2 };
// 每一格蓋到多少（0 到 1）。用水平掃描線算，圈的方向不拘，重疊的地方以奇偶判斷，所以加和減要分開算
function cover(rings, x0, y0, h, nx, ny, sub = 5) {
  const a = new Float64Array(nx * ny); if (!rings.length) return a;
  for (let j = 0; j < ny * sub; j++) { const y = y0 + (j + 0.5) * h / sub, X = []; for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[i][1] > y) !== (r[k][1] > y)) X.push(r[i][0] + (y - r[i][1]) * (r[k][0] - r[i][0]) / (r[k][1] - r[i][1])); X.sort((p, q) => p - q);
    for (let i = 0; i + 1 < X.length; i += 2) { const u = Math.max(0, (X[i] - x0) / h), v = Math.min(nx, (X[i + 1] - x0) / h); for (let c = Math.floor(u); c < v; c++) a[((j / sub) | 0) * nx + c] += Math.max(0, Math.min(v, c + 1) - Math.max(u, c)) / sub; } }
  return a;
}
// 方格薄板元素（12 個自由度：四個角的下沉量和兩個方向的斜率）
const PLATE4 = {};
function plate4(h) {
  if (PLATE4.h === h) return PLATE4; const mono = (x, y) => [1, x, y, x * x, x * y, y * y, x ** 3, x * x * y, x * y * y, y ** 3, x ** 3 * y, x * y ** 3], dx = (x, y) => [0, 1, 0, 2 * x, y, 0, 3 * x * x, 2 * x * y, y * y, 0, 3 * x * x * y, y ** 3], dy = (x, y) => [0, 0, 1, 0, x, 2 * y, 0, x * x, 2 * x * y, 3 * y * y, x ** 3, 3 * x * y * y];
  const xx = (x, y) => [0, 0, 0, 2, 0, 0, 6 * x, 2 * y, 0, 0, 6 * x * y, 0], yy = (x, y) => [0, 0, 0, 0, 0, 2, 0, 0, 2 * x, 6 * y, 0, 6 * x * y], xy = (x, y) => [0, 0, 0, 0, 1, 0, 0, 2 * x, 2 * y, 0, 3 * x * x, 3 * y * y];
  const n = 12, A = [], P = [[0, 0], [h, 0], [0, h], [h, h]]; for (const [x, y] of P) A.push(mono(x, y), dx(x, y), dy(x, y)); const M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => +(i === j))]);
  for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i]; for (let j = 0; j < 2 * n; j++) M[i][j] /= d; for (let k = 0; k < n; k++) if (k !== i && M[k][i]) { const f = M[k][i]; for (let j = 0; j < 2 * n; j++) M[k][j] -= f * M[i][j]; } }
  const inv = M.map(r => r.slice(n)), at = f => (x, y) => { const r = f(x, y), o = new Float64Array(n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o[j] += r[i] * inv[i][j]; return o; }, N = at(mono), Nx = at(dx), Ny = at(dy), Bx = at(xx), By = at(yy), Bz = at(xy), K = new Float64Array(n * n), g = Math.sqrt(0.6), G = [[-g, 5 / 9], [0, 8 / 9], [g, 5 / 9]], v = MAT.nu;
  for (const [a, wa] of G) for (const [b, wb] of G) { const x = h / 2 * (1 + a), y = h / 2 * (1 + b), w = wa * wb * h * h / 4, X = Bx(x, y), Y = By(x, y), Z = Bz(x, y); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) K[i * n + j] += w * (X[i] * X[j] + Y[i] * Y[j] + v * (X[i] * Y[j] + Y[i] * X[j]) + 2 * (1 - v) * Z[i] * Z[j]); }
  // 同一格在板面方向的拉伸與剪切（8 個自由度：四個角的左右、前後位移）
  const L = (x, y) => [(1 - x / h) * (1 - y / h), x / h * (1 - y / h), (1 - x / h) * y / h, x * y / h / h], Lx = (x, y) => [-(1 - y / h) / h, (1 - y / h) / h, -y / h / h, y / h / h], Ly = (x, y) => [-(1 - x / h) / h, -x / h / h, (1 - x / h) / h, x / h / h], M8 = new Float64Array(64);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const g2 = Math.sqrt(1 / 3), x = h / 2 * (1 + a * g2), y = h / 2 * (1 + b * g2), w = h * h / 4, P = Lx(x, y), Q = Ly(x, y), ex = [], ey = [], ez = []; for (let i = 0; i < 4; i++) { ex.push(P[i], 0); ey.push(0, Q[i]); ez.push(Q[i], P[i]); } for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) M8[i * 8 + j] += w * (ex[i] * ex[j] + ey[i] * ey[j] + v * (ex[i] * ey[j] + ey[i] * ex[j]) + (1 - v) / 2 * ez[i] * ez[j]); }
  return Object.assign(PLATE4, { h, K, N, Nx, Ny, Bx, By, Bz, L, Lx, Ly, M8 });
}
function strength(m, s) {
  const c = m.cas, fl = c.flip, W = m.W, h = MAT.cell, X = P => P.map(r => r.map(p => [fl ? W - p[0] : p[0], p[1]])), O = c.O, xs = O.map(p => p[0]), ys = O.map(p => p[1]), x0 = Math.min(...xs) - 0.5, y0 = Math.min(...ys) - 0.5, nx = Math.ceil((Math.max(...xs) + 0.5 - x0) / h), ny = Math.ceil((Math.max(...ys) + 0.5 - y0) / h), el = plate4(h), Q = 10;
  const f1 = cover([O], x0, y0, h, nx, ny), f2 = cover(c.floor.holes, x0, y0, h, nx, ny), ring = s.ring || frameRing(W, m.H, 3, 0), p1 = cover(X([ring]), x0, y0, h, nx, ny), sq = q => q.r ? circRing(q.x, q.y, q.r, 16) : q.a ? sqRing(q.x + q.w / 2, q.y + q.h / 2, q.w, q.h, q.a) : rectRing(q.x, q.y, q.w, q.h), p2 = cover(X(s.holes.map(sq)), x0, y0, h, nx, ny), p3 = cover(X([...s.soft, ...s.pico.slot]), x0, y0, h, nx, ny);
  // 節點沿著短邊編號，矩陣的帶寬才小。每個節點每一層 5 個自由度：左右、前後、下沉、兩個方向的斜率
  const tall = ny > nx, S = (tall ? nx : ny) + 1, nn = (nx + 1) * (ny + 1), id = (i, j) => tall ? j * S + i : i * S + j, n = nn * Q, B = Q * (S + 2), K = new Float64Array(n * B), add = (i, j, v) => { if (j <= i) K[i * B + j - i + B - 1] += v; };
  const E1 = MAT.E / (1 - MAT.nu ** 2), four = (i, j, lay) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => id(i + a, j + b) * Q + lay * 5), bend = (i, j, l) => four(i, j, l).flatMap(k => [k + 2, k + 3, k + 4]), flat = (i, j, l) => four(i, j, l).flatMap(k => [k, k + 1]), put = (D, M, f) => { const z = D.length; for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) add(D[a], D[b], M[a * z + b] * f); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; for (const [l, v, t, p, q] of [[0, f1[k] - f2[k], c.th, MAT.pf, MAT.qf], [1, p1[k] - p2[k] - p3[k], THICK, MAT.pp, MAT.qp]]) { const a = Math.max(0, v); put(bend(i, j, l), el.K, E1 * t ** 3 / 12 * (a ** p + 1e-5)); put(flat(i, j, l), el.M8, E1 * t * (a ** q + 1e-5)); } }
  for (let i = 0; i < n; i++) K[i * B + B - 1] += i % 5 < 3 ? 1e-5 : 1e-3;
  const cellAt = (x, y) => { const i = Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / h))), j = Math.max(0, Math.min(ny - 1, Math.floor((y - y0) / h))); return [i, j, x - x0 - i * h, y - y0 - j * h]; }, link = (v, k) => { for (const [a, p] of v) for (const [b, q] of v) add(a, b, p * q * k); };
  // 側壁：高度方向分幾條，每條的伸長 = 底面的伸長 - 離底面多高 × 底面的彎曲
  const T = track(O), z0 = c.F + c.th / 2, st = 3, strip = [[c.D - 1.5, 3, 1], [1.7, 3.4, 1], [(c.D + 0.4) / 2, c.D - 6.4, MAT.web]]; for (let t = st / 2; t < T.L; t += st) { if (c.link && wrap(t - c.link.s, T.L) < c.link.w + 1) continue; const p = T.pt(t), [i, j, x, y] = cellAt(p.x - p.n[0] * 1.5, p.y - p.n[1] * 1.5), [u, v] = p.u, a = el.Bx(x, y), b = el.By(x, y), z = el.Bz(x, y), D = bend(i, j, 0), R = flat(i, j, 0), P = el.Lx(x, y), Y = el.Ly(x, y); link(D.map((d, l) => [d, 2 * (u * v * (b[l] - a[l]) + (u * u - v * v) * z[l])]), MAT.E / 2.7 * c.D * CS.wall ** 3 / 3 * MAT.tor * st); for (const [zc, th, k] of strip) link([...D.map((d, l) => [d, -(zc - z0) * (u * u * a[l] + v * v * b[l] + 2 * u * v * z[l])]), ...R.map((d, l) => { const e = l >> 1, g = u * P[e] + v * Y[e]; return [d, (l & 1 ? v : u) * g]; })], MAT.E * CS.wall * th * k * st); }
  // 某一點的位移要乘哪些自由度。arm：從這一點再往外伸出去的距離
  const at = (x, y, lay, w = 1, ax = 0, ay = 0) => { const [i, j, u, v] = cellAt(x, y), N = el.N(u, v), A = el.Nx(u, v), C = el.Ny(u, v), D = bend(i, j, lay); return D.map((d, k) => [d, w * (N[k] + ax * A[k] + ay * C[k])]); };
  // 柱子：上下兩頭之間的錯動和相對轉動
  const pts = q => { const r = q.ring; if (q.r) return [q.x, q.y, 2 * q.r * 0.9, 2 * q.r * 0.9]; if (!r) return [q.x + q.w / 2, q.y + q.h / 2, q.w, q.h]; const a = r.map(p => p[0]), b = r.map(p => p[1]); return [mean(a), mean(b), Math.max(...a) - Math.min(...a), Math.max(...b) - Math.min(...b)]; }, H = c.F - THICK, zm = (c.F + THICK) / 2, col = (x, y, w, b) => { const [i, j, u, v] = cellAt(x, y), L = el.L(u, v), fs = [el.Nx(u, v), el.Ny(u, v)]; for (const k of [0, 1]) { const I = (k ? w * b ** 3 : b * w ** 3) / 12 * MAT.post, G = MAT.E / 2.7 * w * b * 0.83 * MAT.post, ks = 1 / (H ** 3 / (12 * MAT.E * I) + H / G), s1 = [], s2 = []; for (const [l, sg, z] of [[1, 1, THICK / 2], [0, -1, z0]]) { const D = bend(i, j, l), R = flat(i, j, l); L.forEach((q, e) => s1.push([R[e * 2 + k], sg * q])); D.forEach((d, e) => { s1.push([d, -sg * (zm - z) * fs[k][e]]); s2.push([d, sg * fs[k][e]]); }); } link(s1, ks); link(s2, MAT.E * I / H); } };
  const posts = s.posts.map(q => { const [x, y, w, b] = pts(q); return { x: fl ? W - x : x, y, w, b, screw: !!q.r }; }); for (const q of posts) { col(q.x, q.y, q.w, q.b); if (q.screw) link([...at(q.x, q.y, 1), ...at(q.x, q.y, 0, -1)], MAT.E * q.w * q.b / H); }
  // 帶狀矩陣分解（記錄每列第一個非零位置，內圈四路展開）
  const firstNZ = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const ri = i * B + B - 1 - i, lo = Math.max(0, i - B + 1);
    let f = lo; while (f < i && K[ri + f] === 0) f++; firstNZ[i] = f;
    for (let j = f; j <= i; j++) {
      const rj = j * B + B - 1 - j, l0 = Math.max(f, firstNZ[j]);
      let v0 = K[ri + j], v1 = 0, v2 = 0, v3 = 0, k = l0, lim = j - 3;
      for (; k < lim; k += 4) { v0 -= K[ri + k] * K[rj + k]; v1 -= K[ri + k + 1] * K[rj + k + 1]; v2 -= K[ri + k + 2] * K[rj + k + 2]; v3 -= K[ri + k + 3] * K[rj + k + 3]; }
      let v = v0 + v1 + v2 + v3;
      for (; k < j; k++) v -= K[ri + k] * K[rj + k];
      if (j < i) K[ri + j] = v / K[rj + j]; else K[ri + i] = Math.sqrt(Math.max(v, 1e-12));
    }
  }
  const keys = [...m.keys, ...m.encs].map(k => [fl ? W - k.X : k.X, k.Y]), sup = [...c.pads.map(p => ({ k: 'pad', v: at(p[0], p[1], 0) })), ...c.flat.map(p => ({ k: 'flat', v: at(p[0], p[1], 0) })), ...c.ears.map(e => ({ k: 'ear', v: [-3, -2, -1, 0, 1, 2, 3].flatMap(k => { const p = T.pt(e.s + k * (e.b + 4) / 3), x = p.x - p.n[0] * 3, y = p.y - p.n[1] * 3; return at(x, y, 0, 1 / 7, e.x - x, e.y - y); }) }))];
  const con = posts.filter(p => !p.screw).map(p => ({ k: 'post', v: [...at(p.x, p.y, 1), ...at(p.x, p.y, 0, -1)] })), kv = keys.map(k => ({ k: 'key', v: [[8, 0], [-8, 0], [0, 8], [0, -8]].flatMap(d => at(k[0] + d[0], k[1] + d[1], 1, 0.25)) })), V = [...sup, ...con, ...kv], ns = sup.length, nc = con.length, Mv = V.length;
  // G = V^T K^-1 V = (L^-1 V)^T (L^-1 V)：只需要前向代換，每 8 個向量一批減少讀取 K 的次數
  const Y = new Array(Mv), yFirst = new Int32Array(Mv);
  for (let m0 = 0; m0 < Mv; m0 += 8) {
    const cnt = Math.min(8, Mv - m0); let start = n;
    for (let u = 0; u < cnt; u++) { const b = Y[m0 + u] = new Float64Array(n); let f = n; for (const [idx, q] of V[m0 + u].v) { b[idx] += q; if (idx < f) f = idx; } yFirst[m0 + u] = f; if (f < start) start = f; }
    if (cnt === 8) {
      const b0 = Y[m0], b1 = Y[m0 + 1], b2 = Y[m0 + 2], b3 = Y[m0 + 3], b4 = Y[m0 + 4], b5 = Y[m0 + 5], b6 = Y[m0 + 6], b7 = Y[m0 + 7];
      for (let i = start; i < n; i++) {
        const r = i * B + B - 1 - i, lo = Math.max(start, firstNZ[i]), invD = 1 / K[r + i];
        let t0 = b0[i], t1 = b1[i], t2 = b2[i], t3 = b3[i], t4 = b4[i], t5 = b5[i], t6 = b6[i], t7 = b7[i];
        for (let k = lo; k < i; k++) { const kv = K[r + k]; t0 -= kv * b0[k]; t1 -= kv * b1[k]; t2 -= kv * b2[k]; t3 -= kv * b3[k]; t4 -= kv * b4[k]; t5 -= kv * b5[k]; t6 -= kv * b6[k]; t7 -= kv * b7[k]; }
        b0[i] = t0 * invD; b1[i] = t1 * invD; b2[i] = t2 * invD; b3[i] = t3 * invD; b4[i] = t4 * invD; b5[i] = t5 * invD; b6[i] = t6 * invD; b7[i] = t7 * invD;
      }
    } else {
      for (let u = 0; u < cnt; u++) { const b = Y[m0 + u], f = yFirst[m0 + u]; for (let i = f; i < n; i++) { const r = i * B + B - 1 - i, lo = Math.max(f, firstNZ[i]); let t = b[i]; for (let k = lo; k < i; k++) t -= K[r + k] * b[k]; b[i] = t / K[r + i]; } }
    }
  }
  const G = Array.from({ length: Mv }, () => new Float64Array(Mv));
  for (let a = 0; a < Mv; a++) {
    const ya = Y[a], fa = yFirst[a];
    for (let b = a; b < Mv; b++) {
      const yb = Y[b], lo = fa > yFirst[b] ? fa : yFirst[b]; let s0 = 0, s1 = 0, s2 = 0, s3 = 0, k = lo, lim = n - 3;
      for (; k < lim; k += 4) { s0 += ya[k] * yb[k]; s1 += ya[k + 1] * yb[k + 1]; s2 += ya[k + 2] * yb[k + 2]; s3 += ya[k + 3] * yb[k + 3]; }
      let s = s0 + s1 + s2 + s3; for (; k < n; k++) s += ya[k] * yb[k];
      G[a][b] = G[b][a] = s;
    }
  }
  for (let i = 0; i < ns + nc; i++) G[i][i] += i < ns ? 1e-5 : 1e-4;
  // 按下第 q 個（V 的編號）時，柱子哪些壓著、哪些離開，反覆算到不變
  const maxN = ns + nc, A = new Float64Array(maxN * (maxN + 1)), lam = new Float64Array(maxN), inOn = new Uint8Array(maxN);
  const press = (q, F, S0) => {
    let on = [...S0, ...con.map((_, i) => ns + i)], w = 0;
    for (let it = 0; it < 12; it++) {
      const N = on.length, stride = N + 1; inOn.fill(0);
      for (let i = 0; i < N; i++) { const ai = on[i], row = G[ai], off = i * stride; inOn[ai] = 1; for (let j = 0; j < N; j++) A[off + j] = row[on[j]]; A[off + N] = row[q] * F; }
      for (let i = 0; i < N; i++) { const oi = i * stride, piv = A[oi + i]; for (let k = i + 1; k < N; k++) { const ok = k * stride, f = A[ok + i] / piv; if (f) for (let j = i + 1; j <= N; j++) A[ok + j] -= f * A[oi + j]; } }
      for (let i = N - 1; i >= 0; i--) { const oi = i * stride; let t = A[oi + N]; for (let j = i + 1; j < N; j++) t -= A[oi + j] * lam[j]; lam[i] = t / A[oi + i]; }
      const next = []; for (let i = 0; i < N; i++) if (on[i] < ns || lam[i] > 0) next.push(on[i]);
      const off = []; for (let i = 0; i < nc; i++) { const a = ns + i; if (inOn[a]) continue; const row = G[a]; let res = row[q] * F; for (let j = 0; j < N; j++) res -= row[on[j]] * lam[j]; if (res > 1e-3) off.push(a); }
      const gq = G[q]; w = gq[q] * F; for (let j = 0; j < N; j++) w -= gq[on[j]] * lam[j];
      if (next.length === N && !off.length) break; on = [...next, ...off];
    }
    return w;
  };
  const run = S0 => { const w = kv.map((_, i) => press(ns + nc + i, MAT.load, S0)); return { w, mm: Math.max(...w), key: w.indexOf(Math.max(...w)) }; }, ix = k => sup.map((q, i) => i).filter(i => k.includes(sup[i].k));
  const out = { flat: run(ix(['pad', 'flat'])) }; if (c.ears.length) { out.feet = run(ix(['pad', 'ear'])); const e = ix(['ear']); out.twist = Math.max(...e.map(i => Math.abs(press(i, 10, ix(['pad', 'ear']).filter(k => k !== i))))); } return Object.assign(out, { n, B });
}
// 重量估計（N）和重心，用來算按板邊的鍵會不會翹起來
function tipping(m, s, keys, sup) {
  const c = m.cas, P = turn(hull(sup)), box = c.O.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]).map(v => v / c.O.length), kc = [mean(keys.map(k => k[0])), mean(keys.map(k => k[1]))], plastic = (s.cm3 + area2(turn(c.O)) / 2 * c.th * (1 - c.floor.open) / 1000 + track(c.O).L * c.D * CS.wall * 0.75 / 1000) * 1.24, own = keys.length * 4.5, g = [0, 1].map(i => (box[i] * plastic + kc[i] * own) / (plastic + own)), N = (plastic + own) * 0.0098;
  return keys.map(k => { let f = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = p => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l, out = -d(k); if (out > 0.5) f = Math.min(f, Math.max(0, d(g)) * N / out); } return f; });
}
// 算每一塊板夠不夠穩。結果寫在 m.cas.firm：mm 最軟的鍵按 3 公斤下沉多少，soft 太軟的鍵，tip 用力按會翹起來的鍵
const FIRM = { tip: 4 };
function firmOf(m, s) {
  const c = m.cas, r = strength(m, s), all = [...m.keys, ...m.encs], keys = all.map(k => [c.flip ? m.W - k.X : k.X, k.Y]), t1 = tipping(m, s, keys, [...c.pads, ...c.flat]), t2 = c.ears.length ? tipping(m, s, keys, [...c.pads, ...c.ears.map(e => [e.x, e.y])]) : t1, w = all.map((_, i) => Math.max(r.flat.w[i], r.feet ? r.feet.w[i] : 0)), mm = Math.max(...w);
  return { mm, key: all[w.indexOf(mm)].id, aid: keys.filter((_, i) => w[i] > MAT.ok), soft: all.filter((_, i) => w[i] > MAT.ok).map(k => k.id), tip: all.filter((_, i) => Math.min(t1[i], t2[i]) < FIRM.tip).map(k => k.id), w, flat: r.flat.mm, feet: r.feet ? r.feet.mm : 0 };
}
// 另一半的按鍵剛好是鏡射時，底殼也是鏡射，結果直接換成另一半的按鍵
function firmTwin(a, b, f) { if (a.cas.flip === b.cas.flip) return null; const pos = m => new Map([...m.keys, ...m.encs].map(k => [[Math.round((m.cas.flip ? m.W - k.X : k.X) * 5), Math.round(k.Y * 5)].join(), k.id])), A = pos(a), B = pos(b); if (A.size !== B.size || [...A.keys()].some(k => !B.has(k))) return null; const to = new Map([...A].map(([k, id]) => [id, B.get(k)])), id = q => to.get(q); return { ...f, key: id(f.key), soft: f.soft.map(id), tip: f.tip.map(id) }; }
// 太軟就補強一級再算，最多三級：先在軟的鍵旁邊加支撐柱、中間加腳墊，再把底面加厚，最後支撐柱全部加密。每一步 yield 一次，網頁才不會卡住
// plan(level, aid) 給出那一級的板子，shape(m, level) 給出它的形狀
function* firmSteps(plan, shape) {
  let best = null, aid = []; for (let step = 0; step < 6; step++) { const level = Math.min(step, 3), ms = plan(level, aid), firm = []; for (const m of ms) { if (!m.cas) return null; const twin = firm.length && firmTwin(ms[0], m, firm[0]); if (twin) { firm.push(twin); continue; } const s = shape(m, level); yield; firm.push(firmOf(m, s)); yield; } const bad = firm.reduce((n, f) => n + f.soft.length, 0), mm = Math.max(...firm.map(f => f.mm)); if (!best || bad < best.bad || (bad === best.bad && mm < best.mm - 0.1)) best = { level, aid, firm, bad, mm }; if (!bad) break; aid = [...aid, ...firm.flatMap(f => f.aid)].slice(0, 24); }
  return best;
}
