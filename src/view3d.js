// ---- 3D 預覽 ----
// 座標：X 向右、Y 向上、Z 朝使用者，單位 mm。定位板正面在 Y = 0，背面的東西在負的 Y
const View3D = (() => {
  // 扁帽：依參考照片量出的比例。底座方形、側面內凹、頂面圓角方形並下凹
  const CAP = { base: 9.02, top: 7.35, rim: 1, h: 5, dish: 0.95, lift: 3.55 };
  const SW3 = { flange: 7.5, flangeH: 0.8, top: 3.1, body: 6.97, depth: 2.2, tip: 5.2, post: 2.4, postTip: 5.5, stem: 3.25, stemTop: 6.4 }; // 凱華 Choc V2 原廠圖
  const CAPC = { black: ['#17171a', .5], white: ['#ecebe7', .52], grey: ['#77797d', .5], cream: ['#dccfb4', .52], navy: ['#1d2b45', .5] }, PLC = { black: ['#1b1b1d', .62], white: ['#e9e8e4', .6], grey: ['#85878a', .6] };
  let R = null, scene, cam, world, mats, cv, floor, raf = 0, dirty = true, look = { az: -.42, el: .78, zoom: 1, px: 0, py: 0 }, goal = null, size = [200, 100], live = false, box0 = null, only = 'all', caps = [], built = null, halves = [], lo = -TALL, hi = 9;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));

  const geo = (pos, idx) => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(pos), 3)); if (idx) g.setIndex(idx); g.computeVertexNormals(); return g; };
  // 由上往下看的一圈：超橢圓，寬鍵在中間拉長
  const ring = (a, n, ext, y, N = 72) => Array.from({ length: N }, (_, i) => { const t = (i + .5) / N * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), f = v => Math.sign(v) * Math.abs(v) ** (2 / n) * a; return [f(c) + Math.sign(c) * ext, y, f(s)]; });
  function loft(parts) { // parts：好幾組圈，組與組之間是硬邊
    const pos = [], idx = [];
    for (const rs of parts) { const o = pos.length / 3, N = rs[0].length; for (const r of rs) for (const p of r) pos.push(...p); for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < N; i++) { const a = o + j * N + i, b = o + j * N + (i + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); } }
    return geo(pos, idx);
  }
  const capG = new Map();
  function capGeo(w) {
    if (capG.has(w)) return capG.get(w);
    const C = CAP, e = (w - 1) * U / 2, q = (a, n, y) => ring(a, n, e, y), side = [], M = 14, top = C.h;
    for (let i = 0; i <= M; i++) { const u = i / M, a = lerp(C.base - .12, C.top + .25, u), k = .42 * u + .58 * (1 - Math.sqrt(1 - u * u * .97)); side.push(q(a, lerp(16, 3.6, sm(u * .9 + .1) ** .8), C.rim + .1 + (top - .3 - C.rim - .1) * k)); }
    const lip = []; for (let i = 0; i <= 5; i++) { const t = i / 5 * Math.PI / 2; lip.push(q(C.top + .25 * Math.cos(t), 3.6, top - .3 + .3 * Math.sin(t))); }
    const dish = []; for (let i = 0; i <= 16; i++) { const k = 1 - i / 16; dish.push(q(C.top * Math.max(k, .001), lerp(2.2, 3.6, k), top - C.dish * (1 - k * k) - .02 * (i > 0))); }
    const g = loft([[q(C.base - 1.2, 14, .9), q(C.base - 1.2, 14, 0)], [q(C.base - 1.2, 14, 0), q(C.base, 16, 0)], [q(C.base, 16, 0), q(C.base, 16, C.rim - .1), q(C.base - .03, 16, C.rim), q(C.base - .12, 16, C.rim + .1)], [...side, ...lip.slice(1)], dish, [q(.001, 2, 3), q(C.base - 1.4, 14, .9)]]);
    capG.set(w, g); return g;
  }
  const frustum = (a, b, y0, y1, n = 10) => loft([[ring(.001, n, 0, y0), ring(a, n, 0, y0)], [ring(a, n, 0, y0), ring(b, n, 0, y1)], [ring(b, n, 0, y1), ring(.001, n, 0, y1)]]);
  const stemG = () => { const S = SW3, a = S.stem, b = a - .5, y0 = S.top, y1 = S.stemTop, q = (r, y) => ring(r, 2, 0, y, 40); return [loft([[q(a, y0), q(a, y1)], [q(a, y1), q(b, y1)], [q(b, y1), q(b, y0 + .2)], [q(b, y0 + .2), q(.001, y0 + .2)]]), cube(-2, 2, y0, y1 - .1, -.65, .65), cube(-.65, .65, y0, y1 - .1, -2, 2)]; };
  const cyl = (r, y0, y1, n = 28, r2 = r) => { const g = new T3.CylinderGeometry(r2, r, y1 - y0, n); g.translate(0, (y0 + y1) / 2, 0); return g; }, cube = (x0, x1, y0, y1, z0, z1) => { const g = new T3.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
  const solid = q => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(q.pos, 3)); g.setAttribute('normal', new T3.BufferAttribute(q.nor, 3)); return g; };
  // 沿路徑掃出圓線
  function tube(path, r, out, N = 10) {
    const p = path.filter((q, i) => !i || Math.hypot(q[0] - path[i - 1][0], q[1] - path[i - 1][1], q[2] - path[i - 1][2]) > .01); if (p.length < 2) return;
    const o = out.pos.length / 3, dir = i => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return d.map(v => v / l); };
    const flat = p.map((q, i) => { const t = dir(i), h = Math.hypot(t[0], t[2]); return h > .02 ? [-t[2] / h, 0, t[0] / h] : null; }); for (let i = 1; i < p.length; i++) flat[i] ||= flat[i - 1]; for (let i = p.length - 2; i >= 0; i--) flat[i] ||= flat[i + 1]; // 直上直下的那一段沿用前一段的方向
    p.forEach((q, i) => { const t = dir(i), s = flat[i] || [1, 0, 0], u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]; for (let k = 0; k < N; k++) { const a = 2 * Math.PI * k / N, c = Math.cos(a), z = Math.sin(a), n = [0, 1, 2].map(j => s[j] * c + u[j] * z); out.pos.push(q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r); out.nor.push(...n); } });
    for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < N; k++) { const a = o + i * N + k, b = o + i * N + (k + 1) % N; out.idx.push(a, b, a + N, b, b + N, a + N); }
    for (const [i, f] of [[0, 1], [p.length - 1, 0]]) for (let k = 1; k < N - 1; k++) out.idx.push(...(f ? [o + i * N, o + i * N + k + 1, o + i * N + k] : [o + i * N, o + i * N + k, o + i * N + k + 1]));
  }
  const fromOut = o => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(o.pos), 3)); g.setAttribute('normal', new T3.BufferAttribute(new Float32Array(o.nor), 3)); g.setIndex(o.idx); return g; };

  const facet = g => { const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }; // 六角螺帽要有稜角
  function init(canvas) {
    cv = canvas; R = new T3.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); R.toneMapping = T3.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFShadowMap; R.shadowMap.autoUpdate = false; /* 燈不會動，模型有變才重畫影子 */ R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    scene = new T3.Scene(); scene.background = new T3.Color('#d9d6d1'); cam = new T3.PerspectiveCamera(26, 2, 10, 4000);
    // 攝影棚：灰色房間加幾片柔光板，只拿來做反射
    const room = new T3.Scene(), wall = (c, x, y, z, w, h, d, k = 1, side = T3.DoubleSide) => { const m = new T3.Mesh(new T3.BoxGeometry(w, h, d), new T3.MeshBasicMaterial({ color: new T3.Color(c).multiplyScalar(k), side })); m.position.set(x, y, z); room.add(m); };
    wall('#8d8a86', 0, 0, 0, 20, 20, 20, .5, T3.BackSide); wall('#ffffff', -1, 9.4, -3, 13, .1, 8, 3.2); wall('#f3f1ff', 0, 5.4, -9.4, 17, 6.5, .1, 3.4); wall('#ffffff', 9.4, 3, 1, .1, 4, 5, 1.6); wall('#ffffff', -9.4, 2.5, 1, .1, 5, 5, 2.4); wall('#ffffff', 0, 2.4, 9.4, 14, 1.6, .1, 1.3); wall('#ffffff', 1, -9.4, 0, 9, .1, 6, 2.6);
    const pm = new T3.PMREMGenerator(R); scene.environment = pm.fromScene(room, .035).texture; scene.environmentIntensity = .62; pm.dispose();
    const key = new T3.DirectionalLight('#fff6ea', 2.1); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .12; key.shadow.radius = 5; scene.add(key, key.target); const under = new T3.DirectionalLight('#eef3ff', 1.1); scene.add(under, under.target); scene.userData = { key, under };
    const std = (color, roughness, metalness = 0, more) => new T3.MeshStandardMaterial({ color, roughness, metalness, ...more });
    mats = { ball: new T3.MeshPhysicalMaterial({ color: '#b5421f', roughness: .16, clearcoat: 1, clearcoatRoughness: .04 }), cer: std('#b98f5f', .55), cap: std('#17171a', .5), plate: std('#1b1b1d', .62, 0, { side: T3.DoubleSide }), sw: std('#222327', .45), swt: std('#34363b', .35), stem: std('#6b3b22', .5), pin: std('#d9b36a', .28, 1), wire: std('#c8683a', .24, 1), tin: std('#c9ccd1', .3, 1), slug: std('#cf4a22', .38, .25), glass: new T3.MeshPhysicalMaterial({ color: '#f1e6da', roughness: .04, transparent: true, opacity: .36, clearcoat: 1, clearcoatRoughness: .03, depthWrite: false }), band: std('#1d1110', .3), pcb: std('#0f6b46', .45), chip: std('#18191b', .5), gold: std('#d8b15c', .3, 1), silver: std('#c4c7cb', .32, 1), knob: std('#b9bcc1', .34, 1), brass: std('#d3a24c', .3, 1), rubber: std('#26272a', .85), white: std('#eceae4', .5), dark: std('#1a1a1a', .5) };
    floor = new T3.Mesh(new T3.PlaneGeometry(4000, 4000), std('#d9d6d1', .95)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.material.envMapIntensity = .9; scene.add(floor);
    bindInput();
  }
  // 一塊板（半邊）的所有零件
  function part(m, shape) {
    const g = new T3.Group(), T = THICK, d = m.d, mesh = (geom, mat, cast = true) => { const q = new T3.Mesh(geom, mat); q.castShadow = cast; q.receiveShadow = true; g.add(q); return q; };
    const many = (geom, mat, at) => { if (!at.length) return null; const q = new T3.InstancedMesh(geom, mat, at.length), M = new T3.Matrix4(), rot = new T3.Matrix4(); at.forEach((p, i) => { M.makeTranslation(p[0], p[1], p[2]); if (p[3]) M.multiply(rot.makeRotationY(p[3])); q.setMatrixAt(i, M); }); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    const K0 = m.cas, big = meshOf(m, shape); g.userData.plate = []; if (K0) caseParts(m, shape, g); const n0 = g.children.length; mesh(solid(big.plate), mats.plate);
    // 鍵帽與矮軸
    const yaw = a => -(a || 0) * Math.PI / 180, by = new Map(); for (const k of m.keys) { if (!by.has(k.w)) by.set(k.w, []); by.get(k.w).push([k.X, CAP.lift, k.Y, yaw(k.a)]); }
    for (const [w, at] of by) caps.push(many(capGeo(w), mats.cap, at));
    const at = m.keys.map(k => [k.X, 0, k.Y, yaw(k.a)]), S3 = SW3;
    many(frustum(S3.flange, S3.flange, 0, S3.flangeH, 18), mats.sw, at); many(frustum(6.9, 6.2, S3.flangeH, S3.top, 14), mats.swt, at); for (const q of stemG()) many(q, mats.stem, at);
    many(frustum(S3.body - .15, S3.body, -S3.depth, 0, 22), mats.sw, at); many(cyl(S3.post - .5, -S3.postTip, -S3.postTip + .8, 24, S3.post), mats.sw, at); many(cyl(S3.post, -S3.postTip + .8, -S3.depth), mats.sw, at);
    const pin = [], mv = m.mir ? -1 : 1, legs = m.mir ? [SW.A2, SW.B2] : [SW.A, SW.B]; const legAt = (k, v) => { const q = turnV(mv * v[0], v[1], k.a ? k.sa : 0); return [k.X + q[0], 0, k.Y + q[1], yaw(k.a && k.sa)]; }; for (const k of m.keys) for (const v of legs) pin.push(legAt(k, v));
    const [bx, bz] = m.mir ? [.4, .15] : [.15, .4], leg = m.mir ? SW.leg2 : SW.leg; many(cube(-bx, bx, -S3.tip, -S3.depth, -bz, bz), mats.pin, pin); // 腳寬 0.8、厚 0.3
    many(cube(-bx, bx, -S3.depth - .3, -S3.depth, -bz, bz), mats.pin, m.keys.map(k => legAt(k, leg))); // 第三支腳沒有接點，畫成剪短後的樣子
    // 主控：元件面朝前貼在板背，從窗口看得到。四顆 M2 螺絲從正面穿過，背面鎖螺帽
    const u = m.mcu, B = 1, turnY = { up: 0, right: -Math.PI / 2, down: Math.PI, left: Math.PI / 2 }[u.usb], pw = Math.min(u.w, u.h), ph = Math.max(u.w, u.h), P = new T3.Group(); P.position.set(u.x + u.w / 2, -T, u.y + u.h / 2); P.rotation.y = turnY; g.add(P);
    const add = (geom, mat) => { const q = new T3.Mesh(geom, mat); q.castShadow = q.receiveShadow = true; P.add(q); }, chip = (x0, x1, y0, y1, h0, h1, mat) => add(cube(x0, x1, h0, h1, -y1, -y0), mat);
    add(cube(-pw / 2, pw / 2, -B, 0, -ph / 2, ph / 2), mats.pcb); chip(-3.75, 3.75, 21.2, 26.8, 0, 2.5, mats.silver); chip(-3.2, 3.2, 26.5, 26.85, .5, 2, mats.dark); chip(-3.5, 3.5, -4, 3.1, 0, .9, mats.chip); chip(-3.9, -.6, -10.3, -7.7, 0, .6, mats.silver); chip(-4.8, -2.7, 4.9, 8, 0, .6, mats.chip); chip(-5.1, -1.8, 11.4, 15.7, 0, 1.6, mats.silver);
    chip(-4.4, -2.5, 12.2, 14.9, 1.6, 2.5, mats.white); chip(1.9, 4, 11.5, 12.8, 0, 1.25, mats.cer); chip(1.7, 4.2, 13.4, 15.9, 0, .75, mats.chip); chip(5, 6.6, 13.4, 15.9, 0, 1.2, mats.chip); chip(1.9, 4, 16.5, 17.8, 0, 1.25, mats.cer); chip(5.2, 6.7, 17.1, 20.6, 0, .95, mats.chip); chip(-6.3, -4.9, 20.3, 21.1, 0, .6, mats.white); chip(5.6, 6.7, 6.8, 7.7, 0, .8, mats.chip);
    for (const [x, y] of [[-6, 9], [-6, 6], [-5.6, 1.5], [-5.6, -.5], [-5.6, -2.5], [5.4, 1.5], [5.4, -.5], [5.4, -2.5], [-2, 5.2], [0, 5.2], [2, 5.2], [-2.2, -6], [0, -6], [2.2, -6], [2.2, -9], [3.8, -9], [0, 9], [2, 9], [5.6, 10.4]]) { chip(x - .5, x + .5, y - .26, y + .26, 0, .5, mats.cer); chip(x - .5, x - .28, y - .27, y + .27, 0, .52, mats.silver); chip(x + .28, x + .5, y - .27, y + .27, 0, .52, mats.silver); }
    for (const x of [-2.54, 0, 2.54]) chip(x - .8, x + .8, -24.9, -23.3, 0, .03, mats.gold);
    for (const x of [-PICO.hx, PICO.hx]) for (const y of [-PICO.hy, PICO.hy]) for (const [geom, mat] of [[cyl(1.9, T, T + 1.3, 28, 1.6), mats.silver], [cyl(.7, T + 1, T + 1.34, 6), mats.dark], [cyl(1, -B - 2, T, 16), mats.silver], [facet(cyl(2.3, -B - PICO.nutH, -B, 6)), mats.silver]]) add(geom.translate(x, 0, y), mat);
    many(cube(-.8, .8, -T - B - .06, -T - B + .02, -.8, .8), mats.gold, u.pads.map(p => [p.x, 0, p.y]));
    // 銅線：下層貼板背，上層疊一層；進入主控範圍時爬到電路板上面
    const lvl = n => T + d / 2 + (n.hi ? d : 0), out = { pos: [], nor: [], idx: [] }, over = (x, y) => Math.hypot(Math.max(u.x - x, x - u.x - u.w, 0), Math.max(u.y - y, y - u.y - u.h, 0));
    const zOf = (n, x, y) => { const q = over(x, y); return q > 5 ? lvl(n) : lerp(T + B + d / 2 + (n.hi ? .25 : 0), lvl(n), sm((q - .6) / 4)); };
    const pinAt = [], padOf = q => u.pads.find(p => Math.hypot(p.x - q[0], p.y - q[1]) < .1), bent = pts => { const p = padOf(pts[pts.length - 1]); if (!p) return pts; const o = upright(pts, d); pinAt.push([p.x, 0, p.y, Math.atan2(o.u[0], o.u[1])]); return o.pts; };
    for (const n of m.nets) { const path = []; n.pts.forEach((q, i) => { const a = n.pts[i - 1]; if (a) { const L = Math.hypot(q[0] - a[0], q[1] - a[1]), near = over(q[0], q[1]) < 8 || over(a[0], a[1]) < 8 || L > 60 ? Math.ceil(L / .7) : 1; for (let s = 1; s < near; s++) path.push([lerp(a[0], q[0], s / near), lerp(a[1], q[1], s / near)]); } path.push([q[0], q[1]]); }); let p3 = path.map(q => [q[0], q[1], zOf(n, q[0], q[1])]); p3 = bent(bent(p3).reverse()); tube(p3.map(q => [q[0], -q[2], q[1]]), d / 2, out); }
    for (const w of m.lw || []) { tube(w.p3.map(q => [q[0], -q[2], q[1]]), d / 2, out); const p = u.pads.find(p => p.pin === w.pin), q = w.p3[w.p3.length - 1]; pinAt.push([p.x, 0, p.y, Math.atan2(q[0] - p.x, q[1] - p.y)]); } if (K0 && K0.link) linkParts(m, g);
    mesh(fromOut(out), mats.wire);
    // 焊點。主控那一端：排針直立，銅線貼著針往上折，焊錫包住兩者
    const net = new Map(m.nets.map(n => [n.id, n])), sol = m.joints.filter(j => !j.mcu).map(j => { const n = net.get(j.net), z = n ? zOf(n, j.x, j.y) : T + d / 2; return [j.x, -z, j.y]; }); many(blob(d), mats.tin, sol);
    many(cube(-.32, .32, -(PICO.tip + .5), -T + 1.2, -.32, .32), mats.pin, pinAt.map(p => p.slice(0, 3))); many(frustum(.36, .8, -T - B - .9, -T - B, 2), mats.tin, pinAt.map(p => p.slice(0, 3)));
    { const a = (.64 + d) / 2 + .11, b = Math.max(.32, d / 2) + .1, c = (d / 2 + .32) / 2, q = (k, z) => ring(1, 2.3, 0, z, 28).map(([x, y, w]) => [x * b * k, y, w * a * k + c]), z0 = T + B + 1.9, z1 = PICO.tip - .7; many(loft([[q(.72, -z1), q(.92, -z1 + .35), q(1, -z1 + .9), q(1.02, -(z0 + z1) / 2), q(1, -z0 - .7), q(.86, -z0 - .2), q(.72, -z0)]]), mats.tin, pinAt); }
    // 二極體
    const lead = { pos: [], nor: [], idx: [] }, body = [], band = [], zd = shape.cradle ? DI.seat + .26 : T + 1;
    for (const q of m.diodes) { const [a, b] = q.pts.slice(-2), v = Math.abs(a[0] - b[0]) < .01, y = v && !m.bank ? b[1] - 3.3 : (a[1] + b[1]) / 2, x = (a[0] + b[0]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], ry = Math.atan2(t[0], t[1]); tube(q.pts.map(w => [w[0], -zd, w[1]]), .26, lead, 7); body.push([x, -zd, y, ry]); band.push([x + t[0] * 1.25, -zd, y + t[1] * 1.25, ry]); }
    // DO-35：透明玻璃管裡面兩截橘紅色的金屬柱，中間夾著晶片，陰極端有黑色帶
    const lay = q => (q.rotateX(Math.PI / 2), q), tubeG = lay(loft([[ring(.001, 2, 0, -1.92, 24), ring(.6, 2, 0, -1.9, 24), ring(.86, 2, 0, -1.72, 24), ring(.92, 2, 0, -1.5, 24), ring(.92, 2, 0, 1.5, 24), ring(.86, 2, 0, 1.72, 24), ring(.6, 2, 0, 1.9, 24), ring(.001, 2, 0, 1.92, 24)]]));
    if (lead.pos.length) mesh(fromOut(lead), mats.tin); many(lay(cyl(.7, -1.66, -.2, 20)), mats.slug, body); many(lay(cyl(.7, .2, 1.66, 20)), mats.slug, body); many(lay(cyl(.3, -.2, .2, 8)), mats.dark, body); many(lay(cyl(.935, -.32, .32, 24)), mats.band, band.map(([x, y, z, r]) => [x - Math.sin(r) * .1, y, z - Math.cos(r) * .1, r])); const gl = many(tubeG, mats.glass, body); if (gl) { gl.castShadow = false; gl.renderOrder = 2; }
    // 旋鈕：EC11 本體在板背，旋鈕帽在正面
    for (const k of m.encs) { const r = knobR(k), K = new T3.Group(); K.position.set(k.X, 0, k.Y); g.add(K); const a = (geom, mat) => { const q = new T3.Mesh(geom, mat); q.castShadow = q.receiveShadow = true; K.add(q); };
      a(cube(-6, 6, -8.2, -LIP, -6, 6), mats.silver); a(cyl(3.5, -LIP, 4, 24), mats.gold); a(cyl(5.5, 0, 2, 6), mats.gold); const kn = []; for (let i = 0; i < 180; i++) kn.push(0); a(knurl(r, 3, 13.5), mats.knob); a(cyl(r - .9, 13.5, 13.9, 48, r - 1.2), mats.knob); a(cube(-.35, .35, 13.86, 13.96, -r + 1.6, -r * .45), mats.dark); }
    { const e = m.joints.filter(j => j.net[0] === 'E' && !j.mcu && m.encs.some(k => Math.hypot(j.x - k.X, j.y - k.Y) < 9)).map(j => [j.x, 0, j.y]); many(cyl(d / 2, -8.9, -T - d / 2, 12), mats.wire, e); many(cube(-.45, .45, -9.6, -7.6, -.2, .2), mats.silver, e.map(p => [p[0] + d / 2 + .3, 0, p[2]])); } // 旋鈕接腳在本體後方，線尾往後彎過去
    g.userData.plate = g.children.slice(n0); return g;
  }
  // 底殼、接口、螺絲、軟墊。底殼用左半的方向計算，右半鏡射
  function caseParts(m, shape, g) {
    const c = m.cas, f = c.flip, X = x => f ? c.W - x : x, G = new T3.Group(), add = (geom, mat, to = G) => { const q = new T3.Mesh(geom, mat); q.castShadow = q.receiveShadow = true; to.add(q); return q; }; g.add(G); g.userData.kase = G;
    add(solid(meshOf(m, shape).kase), mats.plate);
    const at = (x, y, geom, mat) => { const q = add(geom, mat); q.position.set(X(x), 0, y); return q; };
    for (const q of c.screws) { at(q.x, q.y, cyl(1.9, 0, 1.3, 28, 1.7), mats.brass); at(q.x, q.y, cyl(.75, 1.2, 1.34, 6), mats.dark); at(q.x, q.y, cyl(1, -c.bolt, 0, 16), mats.brass); at(q.x, q.y, facet(cyl(2.3, -c.zn - 1.6, -c.zn, 6)), mats.brass); }
    // 側壁上的熱熔銅螺母，鎖腳座用
    if (c.tb) ballParts(m, G); for (const e of mounts(c)) for (const q of e.bolts) { const t = cyl(2.2, 0, 5, 28, 2.2), h = cyl(1.4, 4.9, 5.04, 20); for (const [geom, mat] of [[t, mats.brass], [h, mats.dark]]) { const o = add(geom.rotateX(Math.PI / 2), mat), n = [f ? -q.n[0] : q.n[0], q.n[1]]; o.position.set(X(q.x) - n[0] * 5.02, -c.zs, q.y - n[1] * 5.02); o.rotation.y = Math.atan2(n[0], n[1]); } }
    const dome = r => { const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; p.push(ring(Math.max(.001, r * Math.cos(t)), 2, 0, -c.D - CS.pad * Math.sin(t), 32)); } return loft([p.reverse()]); }; for (const [x, y] of [...c.pads, ...c.flat, ...(c.tb ? podPads(c.tb) : [])]) at(x, y, dome(5), mats.rubber);
  }
  // 鎖住零件的 M3 螺絲頭
  function boltHeads(c, bolts, g) { const f = c.flip; for (const b of bolts) { const n = [f ? -b.n[0] : b.n[0], b.n[1]], o = LUG.gap + LUG.grip, H = new T3.Group(); H.position.set((f ? c.W - b.x : b.x) + n[0] * o, -c.zs, b.y + n[1] * o); H.rotation.y = Math.atan2(n[0], n[1]); g.add(H); for (const [geom, mat] of [[cyl(2.75, 0, 2.2, 32, 2.5), mats.brass], [cyl(1.15, 2.1, 2.24, 6), mats.dark]]) H.add(new T3.Mesh(geom.rotateX(Math.PI / 2), mat)); } }
  // 軌跡球模塊：球、三顆陶瓷珠、感測器板。局部座標原點在球心正下方的 z = 0，+Z 朝外
  function ballParts(m, G) {
    const c = m.cas, { e, R, zc } = c.tb, f = c.flip, X = x => f ? c.W - x : x, add = (geom, mat, to = G) => { const q = new T3.Mesh(geom, mat); q.castShadow = q.receiveShadow = true; to.add(q); return q; }, orb = (r, n) => { const p = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + Math.PI * i / n; p.push(ring(Math.max(.001, r * Math.cos(t)), 2, 0, r * Math.sin(t), n * 2)); } return loft([p.reverse()]); };
    add(solid(meshOf(m).pod), mats.plate); add(orb(R, 40), mats.ball).position.set(X(e.cx), -zc, e.cy); for (const b of beadsOf(c.tb)) add(orb(TB.bead, 12), mats.white).position.set(X(b.p[0]), -b.p[2], b.p[1]); boltHeads(c, e.bolts, G);
    const L = new T3.Group(), n = [f ? -e.n[0] : e.n[0], e.n[1]], y = -(c.D - TB.up - TB.deep); L.position.set(X(e.cx), 0, e.cy); L.rotation.y = Math.atan2(n[0], n[1]); G.add(L);
    add(cube(-10.5, 10.5, y - 1.6, y - .02, -14, 14), mats.pcb, L); add(cube(-4.6, 4.6, y - 4.1, y - 1.6, -8.4, 8.4), mats.chip, L); for (let i = 0; i < 8; i++) add(cyl(.9, y - 1.72, y - 1.6, 16), mats.gold, L).position.set(9, 0, (i - 3.5) * 2.54); for (const k of [-1, 1]) add(cyl(1.9, y - 2.9, y - 1.6, 24), mats.silver, L).position.set(0, 0, k * TB.hole);
  }
  // 航插：鎖在定位板背面的立板上，跟著定位板走。局部座標 +Z 朝外，0 是立板的外側面
  function linkParts(m, g) {
    const c = m.cas, K = c.link, f = c.flip, W = CS.wall, L = new T3.Group(), n = [f ? -K.n[0] : K.n[0], K.n[1]], A = (geom, mat) => { const q = new T3.Mesh(geom.rotateX(Math.PI / 2), mat); q.castShadow = q.receiveShadow = true; L.add(q); return q; }; L.position.set(f ? c.W - K.x : K.x, -c.zc, K.y); L.rotation.y = Math.atan2(n[0], n[1]); g.add(L);
    const m8 = c.kind === 'm8', S = m8 ? { fl: 5.6, ft: 1.4, r: 4, tl: 7.5, hole: 2.9, nut: 5.77, body: 3.9, bl: 6, core: 3, pin: LINKS.m8.pin, pr: 0.5 } : { fl: 8, ft: 2, r: 5.95, tl: 5, hole: 4.7, nut: 8.66, body: 5.9, bl: 5, core: 5.2, pin: LINKS.gx.pin, pr: 0.6 }, top = S.ft + S.tl, th = [], N = Math.round(S.tl / 0.5);
    A(m8 ? facet(cyl(S.fl, 0, S.ft, 6)) : cyl(S.fl, 0, S.ft, 40), mats.silver); for (let i = 0; i <= N; i++) th.push(ring(i % 2 ? S.r : S.r - 0.35, 2, 0, S.ft + i * S.tl / N, 40)); A(loft([th]), mats.silver);
    A(loft([[ring(S.r - 0.35, 2, 0, top, 40), ring(S.hole, 2, 0, top, 40)], [ring(S.hole, 2, 0, top, 40), ring(S.hole, 2, 0, S.ft + 1, 40)], [ring(S.hole, 2, 0, S.ft + 1, 40), ring(.001, 2, 0, S.ft + 1, 40)]]), mats.dark);
    A(facet(cyl(S.nut, -W - 2.8, -W - .15, 6)), mats.silver); A(cyl(S.body, -W - S.bl, 0, 32), mats.silver); A(cyl(S.core, -W - LINKS[c.kind].cup + 3, -W - S.bl, 32), mats.dark);
    for (const [x, z] of [[-.866, .5], [0, -1], [.866, .5]]) { const p = cyl(S.pr, S.ft + 1, top - 1.2, 12), q = cyl(.95, -W - LINKS[c.kind].cup, -W - LINKS[c.kind].cup + 3, 14); for (const t of [p, q]) t.translate(x * S.pin, 0, z * S.pin); A(p, mats.gold); A(q, mats.gold); }
  }
  // 調整腳：跟著角度伸縮，底座永遠平貼桌面
  function legParts(m, deg) {
    const c = m.cas, f = c.flip, g = new T3.Group(); if (!c.ears.length || deg < minTilt(c)) return null; const a = deg * Math.PI / 180, L = legsOf(c, deg);
    for (const [i, G] of meshOf(m).lugs.entries()) { if (!G) continue; const q = new T3.Mesh(solid(G), mats.plate); q.castShadow = q.receiveShadow = true; g.add(q); boltHeads(c, c.ears[i].bolts, g); } // 腳座和兩顆 M3
    c.ears.forEach((e, i) => { const { p, bolt } = L[i], E = new T3.Group(), add = (geom, mat) => { const q = new T3.Mesh(geom, mat); q.castShadow = q.receiveShadow = true; E.add(q); return q; }; E.position.set(f ? c.W - e.x : e.x, 0, e.y); g.add(E); const y0 = -c.D - p + CS.foot, y1 = y0 + bolt, th = [], n = Math.round(bolt); for (let k = 0; k <= n * 2; k++) th.push(ring(k % 2 ? 2.95 : 2.55, 2, 0, y0 + bolt * k / n / 2, 24)); th.reverse(); add(loft([[ring(.001, 2, 0, y1, 24), ring(2.55, 2, 0, y1, 24)], th]), mats.brass);
      const zt = -(c.D - CS.ear); add(facet(cyl(5.77, zt, zt + 5, 6)), mats.brass); add(facet(cyl(5.77, -c.D + .4, -c.D + 5.4, 6)), mats.brass); add(facet(cyl(5.2, y0, y0 + 3, 6)), mats.silver);
      const F = new T3.Group(); F.position.set(0, -c.D - p, 0); F.rotation.z = f ? a : -a; E.add(F); const b = q => { q.castShadow = q.receiveShadow = true; F.add(q); }; b(new T3.Mesh(cyl(9.6, 0, 2.6, 40), mats.rubber)); b(new T3.Mesh(cyl(9, 2.6, 5, 40, 7), mats.dark)); b(new T3.Mesh(cyl(7, 5, CS.foot, 32, 4), mats.dark)); }); return g;
  }
  const blob = d => { const r = Math.max(1.05, d / 2 + .45), p = []; for (let i = 0; i <= 8; i++) { const t = -Math.PI / 2 + Math.PI * i / 8; p.push(ring(Math.max(.001, r * Math.cos(t)), 2, 0, -(d * .5 + .18) * Math.sin(t) * 1, 20)); } return loft([p.reverse()]); };
  const knurl = (r, y0, y1) => { const N = 120, f = (y, k = 1) => Array.from({ length: N }, (_, i) => { const t = 2 * Math.PI * i / N, q = (r - (i % 2 ? .28 : 0)) * k; return [q * Math.cos(t), y, q * Math.sin(t)]; }), g = loft([[f(y0, .01), f(y0)], [f(y0), f(y1 - .5)], [f(y1 - .5), f(y1, 1 - .5 / r)], [f(y1, 1 - .5 / r), f(y1, .01)]]); return g; };

  function show(ms, o) {
    if (!R) { init(o.canvas); if (ms.length > 1) look.az = -.26; } const key = o.key; if (built !== key) {
      if (world) { scene.remove(world); world.traverse(q => { if (q.geometry && ![...capG.values()].includes(q.geometry)) q.geometry.dispose(); }); } world = new T3.Group(); caps = []; halves = []; let x = 0, h = 0; const cs = ms[0].cas, pod = ms.length > 1 && ms.some(m => m.cas && m.cas.tb), gap = (cs && cs.ears.length ? 74 : cs ? 30 : 24) + (pod ? 26 : 0);
      ms.forEach((m, i) => { const g = part(m, o.shape(m)), t = new T3.Group(); t.position.set(x, 0, 0); t.add(g); halves.push({ m, g, t }); x += m.W + (i < ms.length - 1 ? gap : 0); h = Math.max(h, m.H); world.add(t); }); world.position.set(-x / 2, 0, -h / 2); scene.add(world); size = [x + (cs ? 8 : 0), h + (cs ? 14 : 0)]; { const t = ms.length < 2 && cs && cs.tb; if (t) size[Math.abs(t.e.n[0]) > .7 ? 0 : 1] += 60; } built = key; const { key: L, under: K } = scene.userData, s = Math.max(x, h) * .62 + 20; L.position.set(-s * .7, s * 1.5, -s * .55); K.position.set(s * .5, -s * 1.4, s * .4); Object.assign(L.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: s * 4 }); L.shadow.camera.updateProjectionMatrix();
    }
    // 墊高角度與要看的零件：不用重建模型
    only = o.only || 'all'; dimOn = o.dims !== false; dimCv = o.marks || null;
    { const c0 = ms[0].cas, one = o.only || 'all', seeC = c0 && one !== 'nocase', D = seeC ? c0.D + CS.pad : TALL, deg = seeC ? o.tilt || 0 : 0; lo = -D; hi = Math.max(9, ...ms.map(m => seeC && m.cas.tb ? podSize(m.cas).top : 0)); const hi0 = hi; floor.position.y = lo;
      for (const q of halves) { const { m, g, t } = q, c = m.cas, u = g.userData; if (q.leg) { g.remove(q.leg); q.leg.traverse(z => z.geometry && z.geometry.dispose()); q.leg = null; } for (const z of u.plate) z.visible = !(c && one === 'case'); if (u.kase) u.kase.visible = seeC; q.x0 ??= t.position.x; g.position.set(0, 0, 0); t.rotation.z = 0; t.position.set(q.x0, 0, 0);
        const up = seeC && c.ears.length && deg >= minTilt(c); if (!up) continue; if (q.leg = legParts(m, deg)) g.add(q.leg);
        const a = deg * Math.PI / 180 * (c.flip ? -1 : 1), x = c.flip ? m.W - c.pads[0][0] : c.pads[0][0]; g.position.set(-x, D, 0); t.position.set(q.x0 + x, -D, 0); t.rotation.z = a; hi = Math.max(hi, hi0 + Math.sin(Math.abs(a)) * (m.W + 14)); }
    }
    const [cc, cr] = CAPC[o.cap] || CAPC.black, [pc, pr] = PLC[o.plate] || PLC.black; mats.cap.color.set(cc); mats.cap.roughness = cr; mats.plate.color.set(pc); mats.plate.roughness = pr; for (const c of caps) c.visible = !o.bare && !(o.only === 'case' && ms[0].cas); R.shadowMap.needsUpdate = true; draw();
  }
  // 外殼的長寬高：投影到畫面上再畫線和字，轉到哪個角度都看得清楚。box：左半方向的範圍，跟著模型一起轉
  let dimOn = true, dimCv = null;
  const boxOf = (m, one) => { const c = m.cas, R0 = c && one !== 'nocase' ? c.O.map(p => [c.flip ? c.W - p[0] : p[0], p[1]]) : m.form ? m.form.ring : [[0, 0], [m.W, m.H]], x = R0.map(p => p[0]), z = R0.map(p => p[1]); return [[Math.min(...x), Math.max(...x)], [-(c && one !== 'nocase' ? c.D : TALL), 0], [Math.min(...z), Math.max(...z)]]; };
  const sizeOf = (m, one) => boxOf(m, one).map(([a, b]) => b - a);
  function marks(ctx, w, h) {
    ctx.clearRect(0, 0, w, h); if (!dimOn || !halves.length) return; const same = halves.length > 1 && sizeOf(halves[0].m, only).every((v, i) => Math.abs(v - sizeOf(halves[1].m, only)[i]) < .1), V = new T3.Vector3(), F = w < 520 ? 11 : 13; const mid = [0, 0]; const todo = [];
    halves.slice(0, same ? 1 : 2).forEach(({ m, g }) => { const b = boxOf(m, only), at = i => { V.set(b[0][i & 1], b[1][i >> 1 & 1], b[2][i >> 2 & 1]).applyMatrix4(g.matrixWorld); const p = V.toArray(); V.project(cam); return { p, s: [(V.x + 1) / 2 * w, (1 - V.y) / 2 * h] }; }, C = Array.from({ length: 8 }, (_, i) => at(i)), eye = cam.position.toArray();
      const seen = (ax, hi) => { const a = C[hi << ax].p, o = C[(1 - hi) << ax].p; return [0, 1, 2].reduce((s, k) => s + (a[k] - o[k]) * (eye[k] - a[k]), 0) > 0; }, cen = [0, 1].map(k => C.reduce((s, q) => s + q.s[k], 0) / 8);
      const c = m.cas, t = only !== 'nocase' && c && c.tb, pod = !t ? [] : Array.from({ length: 24 }, (_, i) => { const a = i % 12 * Math.PI / 6, r = t.R + 5.5, x = t.e.cx + r * Math.cos(a), z = t.e.cy + r * Math.sin(a); V.set(c.flip ? c.W - x : x, i < 12 ? -c.D : 0, z).applyMatrix4(g.matrixWorld).project(cam); return [(V.x + 1) / 2 * w, (1 - V.y) / 2 * h]; }); // 軌跡球模塊的輪廓，尺寸線要讓開
      [0, 2, 1].forEach(ax => { const [p, q] = [0, 1, 2].filter(v => v !== ax), pick = []; for (const i of [0, 1]) for (const j of [0, 1]) if (seen(p, i) !== seen(q, j)) { const k = i << p | j << q, A = C[k].s, B = C[k | 1 << ax].s; pick.push({ A, B, x: (A[0] + B[0]) / 2, y: (A[1] + B[1]) / 2 }); }
        if (!pick.length) return; const e = pick.reduce((a, b) => (ax ? Math.abs(b.x - w / 2) > Math.abs(a.x - w / 2) : b.y > a.y) ? b : a); todo.push({ ...e, cen, pod: ax === 1 ? [] : pod, t: ['長', '高', '寬'][ax] + ' ' + (b[ax][1] - b[ax][0]).toFixed(1) + ' mm' }); }); });
    ctx.font = `600 ${F}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineCap = 'round'; const put = [];
    for (const { A, B, cen, pod, t } of todo) { const l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 9 || [0, 1].some(k => (A[k] + B[k]) / 2 < -20 || (A[k] + B[k]) / 2 > (k ? h : w) + 20)) continue; const u = [(B[0] - A[0]) / l, (B[1] - A[1]) / l]; let n = [-u[1], u[0]]; if (n[0] * ((A[0] + B[0]) / 2 - cen[0]) + n[1] * ((A[1] + B[1]) / 2 - cen[1]) < 0) n = n.map(v => -v);
      const G = pod.reduce((v, p) => { const k = (p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1]; return k < 0 || k > l ? v : Math.max(v, (p[0] - A[0]) * n[0] + (p[1] - A[1]) * n[1] + 8); }, F * 1.5), a = [A[0] + n[0] * G, A[1] + n[1] * G], b = [B[0] + n[0] * G, B[1] + n[1] * G], tw = ctx.measureText(t).width + 14, th = F + 9; ctx.strokeStyle = ctx.fillStyle = '#22252b'; ctx.lineWidth = 1.3; ctx.beginPath(); for (const [s, e] of [[A, a], [B, b]]) { ctx.moveTo(s[0] + n[0] * 4, s[1] + n[1] * 4); ctx.lineTo(e[0] + n[0] * 4, e[1] + n[1] * 4); } ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      const k = Math.min(6, l / 4); for (const [p, s] of [[a, 1], [b, -1]]) { ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(p[0] + s * u[0] * k + n[0] * k * .38, p[1] + s * u[1] * k + n[1] * k * .38); ctx.lineTo(p[0] + s * u[0] * k - n[0] * k * .38, p[1] + s * u[1] * k - n[1] * k * .38); ctx.fill(); }
      const wide = Math.abs(u[0]) * tw + Math.abs(u[1]) * th + 26 < l, half = Math.abs(n[0]) * tw / 2 + Math.abs(n[1]) * th / 2, o = wide ? Math.max(0, half - G + 5) : half + 5; let c = [(a[0] + b[0]) / 2 + n[0] * o, (a[1] + b[1]) / 2 + n[1] * o]; const fit = c => [clamp(c[0], tw / 2 + 3, w - tw / 2 - 3), clamp(c[1], th / 2 + 3, h - th / 2 - 3)]; c = fit(c); for (const q of put) if (Math.abs(q[0] - c[0]) < (q[2] + tw) / 2 && Math.abs(q[1] - c[1]) < th + 2) c = fit([c[0], q[1] + (c[1] < q[1] ? -1 : 1) * (th + 3)]); put.push([...c, tw]);
      ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.beginPath(); ctx.roundRect(c[0] - tw / 2, c[1] - th / 2, tw, th, 4); ctx.fill(); ctx.fillStyle = '#15171b'; ctx.fillText(t, c[0], c[1] + .5); }
  }
  function overlay(w, h) { if (!dimCv) return; const p = Math.min(2, window.devicePixelRatio || 1); if (dimCv.width !== Math.round(w * p) || dimCv.height !== Math.round(h * p)) { dimCv.width = Math.round(w * p); dimCv.height = Math.round(h * p); } const x = dimCv.getContext('2d'); x.setTransform(p, 0, 0, p, 0, 0); marks(x, w, h); }
  function draw() { dirty = true; if (!raf) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0; if (!R || !cv.clientWidth) return;
    if (goal) { const t = Math.min(1, (performance.now() - goal.t0) / 450), e = sm(t); for (const k in goal.to) { let d = goal.to[k] - goal.from[k]; if (k === 'az') d = Math.atan2(Math.sin(d), Math.cos(d)); look[k] = goal.from[k] + d * e; } if (t < 1) raf = requestAnimationFrame(frame); else goal = null; }
    paint(cv.clientWidth, cv.clientHeight);
  }
  function paint(w, h, pr) {
    if (pr) R.setPixelRatio(pr); { const r = R.getPixelRatio(); if (cv.width !== Math.floor(w * r) || cv.height !== Math.floor(h * r)) R.setSize(w, h, false); } cam.aspect = w / h;
    // 依目前角度把整把鍵盤放進畫面
    const { az, el } = look, dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], back = el < 0, cy = (lo + hi) / 2, up = [-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el)], rt = [Math.cos(az), 0, -Math.sin(az)], tv = Math.tan(cam.fov * Math.PI / 360), th = tv * cam.aspect, mh = dimOn ? 1 - (w < 520 ? 90 : 170) / Math.max(w, 260) : 1, mv = dimOn ? 1 - 60 / Math.max(h, 260) : 1; let D = 0;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; for (const x of [-1, 1]) for (const y of [lo - cy, hi - cy]) for (const z of [-1, 1]) { const p = [x * size[0] / 2, y, z * size[1] / 2], f = dot(p, dir); D = Math.max(D, f + Math.abs(dot(p, rt)) / th / mh, f + Math.abs(dot(p, up)) / tv / mv); }
    D = D * 1.07 / look.zoom; const c = [0, 1, 2].map(i => rt[i] * look.px + up[i] * look.py); c[1] += cy; cam.position.set(c[0] + dir[0] * D, c[1] + dir[1] * D, c[2] + dir[2] * D); cam.up.set(...up); cam.lookAt(c[0], c[1], c[2]); cam.near = Math.max(2, D - 500); cam.far = D + 3000; cam.updateProjectionMatrix();
    scene.environmentRotation.y = az; floor.visible = !back; scene.userData.key.visible = true; R.render(scene, cam); if (!pr) overlay(w, h);
  }
  const VIEWS = { tilt: { az: -.42, el: .78 }, front: { az: 0, el: 1.5 }, back: { az: Math.PI, el: -1.5 }, low: { az: 0, el: .1 } };
  const view = (v, two) => { const to = { ...VIEWS[v], zoom: 1, px: 0, py: 0 }; if (v === 'tilt' && two) to.az = -.26; goal = { to, from: { ...look }, t0: performance.now() }; draw(); }, zoom = f => { goal = null; look.zoom = clamp(look.zoom * f, .6, 9); draw(); };
  function bindInput() {
    const pts = new Map(); let hot = false, last = null;
    cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); hot = true; goal = null; last = null; });
    cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
      const unit = 2 * cam.position.length() * Math.tan(cam.fov * Math.PI / 360) / cv.clientHeight;
      if (pts.size >= 2) { const [a, b] = [...pts.values()], L = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (last) { look.zoom = clamp(look.zoom * L / last.L, .6, 9); look.px -= (c[0] - last.c[0]) * unit; look.py += (c[1] - last.c[1]) * unit; } last = { L, c }; }
      else if (e.buttons & 2 || e.shiftKey) { look.px -= dx * unit; look.py += dy * unit; }
      else { look.az -= dx * .008 * (look.el < -1.2 ? 1 : 1); look.el = clamp(look.el + dy * .008, -1.5, 1.5); } draw(); });
    const off = e => { pts.delete(e.pointerId); last = null; }; cv.addEventListener('pointerup', off); cv.addEventListener('pointercancel', off); cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', () => { hot = false; });
    cv.addEventListener('wheel', e => { if (!hot && !e.ctrlKey) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false }); new ResizeObserver(draw).observe(cv);
  }
  // 存圖：2400 像素寬
  async function shot() { const w = cv.clientWidth, h = cv.clientHeight, p = Math.min(2, window.devicePixelRatio || 1); goal = null; paint(w, h, 2400 / w); const s = document.createElement('canvas'); s.width = cv.width; s.height = cv.height; const x = s.getContext('2d'), k = cv.width / w; x.drawImage(cv, 0, 0); if (dimOn) { const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const y = o.getContext('2d'); y.setTransform(k, 0, 0, k, 0, 0); marks(y, w, h); x.drawImage(o, 0, 0); }
    const b = await new Promise(r => s.toBlob(r, 'image/png')); R.setPixelRatio(p); paint(w, h); return new Uint8Array(await b.arrayBuffer()); }
  return { show, has: k => built === k, view, zoom, shot, look, CAP, sizeOf, get ready() { return !!R; } };
})();
