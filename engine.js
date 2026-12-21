/* Timber Peak website engine: the wooden cube that solves itself, its burst, and the toy scenery.
   Needs three.js r160 (global THREE). Everything is built in code, no model files. */
const TP = (() => {
  const T = THREE;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const backOut = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
  const rng = s => () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ---------- one renderer, copied into every canvas on the page ---------- */
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(1);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.setClearColor(0, 0);

  const env = (() => {
    const s = new T.Scene(), add = (g, c, k, x, y, z) => {
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    s.background = new T.Color('#9fb4c8');
    add(new T.PlaneGeometry(14, 8), '#ffffff', 5, 0, 12, 4);
    add(new T.PlaneGeometry(5, 9), '#fff2dc', 4, -11, 5, 6);
    add(new T.PlaneGeometry(4, 9), '#dcefff', 2.5, 12, 3, 2);
    add(new T.PlaneGeometry(40, 40), '#b98a5c', .7, 0, -12, 0);
    const p = new T.PMREMGenerator(gl), t = p.fromScene(s, .03).texture;
    p.dispose();
    return t;
  })();
  gl.setScissorTest(true);
  let W = 0, H = 0;

  /* ---------- wood ---------- */
  const grain = (() => {
    const c = document.createElement('canvas'), n = 512, r = rng(4);
    c.width = c.height = n;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 130; i++) {
      const y = r() * n, w = .6 + r() * 4.5, a = 3 + r() * 9, p = r() * 6.28;
      x.strokeStyle = `rgba(${120 + r() * 40 | 0},${58 + r() * 30 | 0},14,${.05 + r() * .17})`;
      x.lineWidth = w;
      for (const o of [-n, 0, n]) {
        x.beginPath();
        for (let k = 0; k <= n; k += 16) x.lineTo(k, y + o + Math.sin(k / n * 6.283 + p) * a + Math.sin(k / n * 12.566 + p * 2) * a * .35);
        x.stroke();
      }
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return t;
  })();
  const DARK = '#4a1a08', CREAM = '#fff3cf';
  const PALETTES = {
    wood: [['#ffd894', DARK, 3], ['#ffb75e', DARK, 4], ['#f4933f', DARK, 3], ['#a4592b', CREAM, 3], ['#f2303d', CREAM, 2, 1], ['#35cfb4', DARK, 1]],
    frost: [['#c8f7e8', '#0d3f45', 3], ['#5fdccb', '#0d3f45', 3], ['#1f9a9b', '#eafff8', 3], ['#17666f', '#eafff8', 2], ['#ff4f9a', '#fff0f7', 1, 1]]
  };
  const mats = {};
  const paint = (color, plain) => mats[color + !!plain] ||= new T.MeshPhysicalMaterial({
    color, map: plain ? null : grain, roughness: plain ? .32 : .5, clearcoat: .55, clearcoatRoughness: .25, envMapIntensity: .55
  });
  const flat = color => mats['m' + color] ||= new T.MeshStandardMaterial({ color, roughness: .45, envMapIntensity: .5 });
  const gold = new T.MeshStandardMaterial({ color: '#ffc42e', roughness: .24, metalness: .55, emissive: '#c26a00', emissiveIntensity: .32 });

  /* A box with truly round edges: every spare vertex goes into the corners. */
  const boxes = {};
  function roundBox(w, h, d, r = .11, k = 4) {
    const key = [w, h, d, r, k].join();
    if (boxes[key]) return boxes[key];
    const S = 2 * k + 1, g = new T.BoxGeometry(2, 2, 2, S, S, S), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    const half = [w / 2, h / 2, d / 2], long = half.indexOf(Math.max(...half));
    for (let i = 0; i < p.count; i++) {
      const c = [p.getX(i), p.getY(i), p.getZ(i)], f = [n.getX(i), n.getY(i), n.getZ(i)], sg = [], v = V();
      const face = f.findIndex(q => Math.abs(q) > .5);
      c.forEach((q, a) => {
        const id = Math.round((q + 1) / 2 * S), low = id <= k;
        sg[a] = low ? -1 : 1;
        v.setComponent(a, sg[a] * Math.tan((low ? k - id : id - k - 1) / k * Math.PI / 4));
      });
      v.normalize();
      const o = [0, 1, 2].map(a => (half[a] - r) * sg[a] + v.getComponent(a) * r);
      p.setXYZ(i, ...o); n.setXYZ(i, v.x, v.y, v.z);
      const u = face === long ? (long + 1) % 3 : long, t = 3 - face - u;
      uv.setXY(i, o[u] * .42 + w * .3, o[t] * .42 + h * .7 + face * .31);
    }
    g.clearGroups();
    return boxes[key] = g;
  }

  /* Many small shapes joined into one mesh with vertex colours, so a whole island is one draw. */
  class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, m, facet } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      const s = Array.isArray(scale) ? scale : [scale, scale, scale];
      g.applyMatrix4(m || new T.Matrix4().compose(V(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), V(...s)));
      if (facet) g.computeVertexNormals();
      const c = new T.Color(color), k = g.attributes.position.count;
      for (const v of g.attributes.position.array) this.p.push(v);
      for (const v of g.attributes.normal.array) this.n.push(v);
      for (let i = 0; i < k; i++) this.c.push(c.r, c.g, c.b);
      return this;
    }
    geo() {
      const g = new T.BufferGeometry(), f = (a, n) => new T.BufferAttribute(new Float32Array(a), n);
      g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3));
      return g;
    }
    mesh(o = {}) {
      const m = new T.Mesh(this.geo(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .72, envMapIntensity: .45, ...o }));
      m.castShadow = m.receiveShadow = true;
      return m;
    }
  }

  const shape = pts => { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
  const puff = (s, depth, bevel = .014) => new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20 });
  const ARROW = puff(shape([[-.29, -.085], [.02, -.085], [.02, -.24], [.31, 0], [.02, .24], [.02, .085], [-.29, .085]]), .02);
  const DOT = (() => { const s = new T.Shape(); s.absarc(0, 0, .15, 0, Math.PI * 2); return puff(s, .02); })();
  const RING = (() => { const s = new T.Shape(), h = new T.Path(); s.absarc(0, 0, .19, 0, Math.PI * 2); h.absarc(0, 0, .1, 0, Math.PI * 2); s.holes.push(h); return puff(s, .02); })();
  const starShape = (R, r) => shape(Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; }));
  const STAR = puff(starShape(1, .52), .24, .13).center();
  const LINK = new T.TorusGeometry(.15, .052, 10, 22); LINK.scale(.8, 1.35, 1);
  const AX = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];

  /* Arrows on the four sides, a dot where the block leaves and a ring behind: the game's own signs. */
  const signs = {};
  function signGeo(size, ax, s) {
    const key = [...size, ax, s].join();
    if (signs[key]) return signs[key];
    const kit = new Kit(), dir = AX[ax].clone().multiplyScalar(s);
    for (let a = 0; a < 3; a++) for (const q of [1, -1]) {
      const n = AX[a].clone().multiplyScalar(q), x = a === ax ? AX[(a + 1) % 3].clone() : dir.clone(), y = n.clone().cross(x);
      const m = new T.Matrix4().makeBasis(x, y, n).setPosition(n.clone().multiplyScalar(size[a] / 2 - .006));
      kit.add(a === ax ? (q === s ? DOT : RING) : ARROW, '#fff', { m });
    }
    return signs[key] = kit.geo();
  }

  /* ---------- the puzzle itself: always solvable, because it is built by taking it apart ---------- */
  function design(dims, seed, { twin = false, links = 0 } = {}) {
    for (let go = 0; go < 400; go++) {
      const r = rng(seed * 7919 + go * 131), pick = a => a[Math.floor(r() * a.length)], grid = new Map(), blocks = [];
      const id = (c, q) => c + '|' + q.join();
      const inside = q => q.every((v, a) => v >= 0 && v < dims[a]);
      for (let c = 0; c < (twin ? 2 : 1); c++) {
        const cells = [];
        for (let x = 0; x < dims[0]; x++) for (let y = 0; y < dims[1]; y++) for (let z = 0; z < dims[2]; z++) cells.push([x, y, z, r()]);
        cells.sort((a, b) => a[3] - b[3]);
        for (const [x, y, z] of cells) {
          const q = [x, y, z];
          if (grid.has(id(c, q))) continue;
          const axis = Math.floor(r() * 3), k0 = r(), want = k0 < .3 ? 1 : k0 < .75 ? 2 : 3, b = { cube: c, axis, cells: [q] };
          for (const s of [1, -1]) for (let k = 1; b.cells.length < want; k++) {
            const n = q.slice(); n[axis] += s * k;
            if (!inside(n) || grid.has(id(c, n))) break;
            b.cells.push(n);
          }
          b.cells.forEach(n => grid.set(id(c, n), b)); blocks.push(b);
        }
      }
      /* What stands in the way of block b going along axis ax. The two linked cubes may not push into each other. */
      const blocker = (b, ax, s) => {
        if (twin && ax === 1 && s === (b.cube ? 1 : -1)) return b;
        for (const q of b.cells) for (let n = q.slice(); n[ax] += s, inside(n);) { const o = grid.get(id(b.cube, n)); if (o && o !== b) return o; }
        return null;
      };
      const ways = b => (b.cells.length > 1 ? [b.axis] : [0, 1, 2]).flatMap(a => [1, -1].filter(s => !blocker(b, a, s)).map(s => [a, s]));
      const take = b => b.cells.forEach(q => grid.delete(id(b.cube, q)));
      const spots = [[0, dims[2] - 1], [dims[0] - 1, dims[2] - 1], [dims[0] - 1, 0], [0, 0]];
      for (let i = 0; i < links; i++) {
        const [x, z] = spots[i], a = grid.get(id(0, [x, 0, z])), b = grid.get(id(1, [x, dims[1] - 1, z]));
        if (a.link || b.link) continue;
        a.link = b; b.link = a; a.chain = [x, z];
      }
      const left = new Set(blocks), order = [];
      while (left.size) {
        const c = [];
        for (const b of left) {
          const w = ways(b);
          if (!w.length || (b.link && (b.cube || !ways(b.link).length))) continue;
          c.push([b, w]);
        }
        if (!c.length) break;
        const [b, w] = pick(c), pair = b.link ? [b, b.link] : [b];
        for (const o of pair) [o.ax, o.s] = pick(o === b ? w : ways(o));
        pair.forEach(o => { take(o); left.delete(o); });
        order.push(pair);
      }
      if (left.size || order.length < 3 || blocks.filter(b => b.chain).length < links) continue;
      blocks.forEach(b => b.cells.forEach(q => grid.set(id(b.cube, q), b)));
      return { blocks, order, blocker: b => blocker(b, b.ax, b.s), take };
    }
    throw new Error('no puzzle');
  }

  /* ---------- chips, stars, ring and flash ---------- */
  const chipGeo = roundBox(1, 1, 1, .2, 1), glow = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,240,190,.65)'); g.addColorStop(1, 'rgba(255,200,90,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  })();
  class Sparks {
    constructor(parent, geo, mat, n) {
      this.mesh = new T.InstancedMesh(geo, mat, n);
      this.mesh.frustumCulled = false; this.mesh.castShadow = true;
      this.bits = Array.from({ length: n }, () => ({ life: 0, done: true, p: V(), v: V(), r: new T.Euler(), w: V(), size: 0 }));
      this.next = 0; this.dummy = new T.Object3D(); this.dummy.scale.setScalar(0); this.dummy.updateMatrix();
      const white = new T.Color('#fff');
      for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, this.dummy.matrix); this.mesh.setColorAt(i, white); }
      parent.add(this.mesh);
    }
    fire(p, v, size, life, color) {
      const i = this.next++ % this.bits.length, b = this.bits[i], R = Math.random;
      b.p.copy(p); b.v.copy(v); b.size = size; b.life = life; b.done = false;
      b.r.set(R() * 6, R() * 6, R() * 6); b.w.set(R() * 12 - 6, R() * 12 - 6, R() * 12 - 6);
      if (color) { this.mesh.setColorAt(i, new T.Color(color)); this.mesh.instanceColor.needsUpdate = true; }
    }
    update(dt, floor) {
      const d = this.dummy;
      this.bits.forEach((b, i) => {
        if (b.done) return;
        b.life -= dt; b.done = b.life <= 0;
        b.v.y -= 11 * dt; b.v.multiplyScalar(1 - .9 * dt); b.p.addScaledVector(b.v, dt);
        if (floor && b.p.y < floor.y && b.p.y > floor.y - .7 && Math.hypot(b.p.x, b.p.z) < floor.r) { b.p.y = floor.y; b.v.y *= -.42; b.v.x *= .7; b.v.z *= .7; b.w.multiplyScalar(.6); }
        b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
        d.position.copy(b.p); d.rotation.copy(b.r); d.scale.setScalar(b.done ? 0 : b.size * clamp(b.life / .5)); d.updateMatrix();
        this.mesh.setMatrixAt(i, d.matrix); this.mesh.instanceMatrix.needsUpdate = true;
      });
    }
  }

  /* ---------- a cube that solves itself, bursts, and builds the next one ---------- */
  class Show {
    constructor(parent, o = {}) {
      this.o = { dims: [3, 3, 3], seed: 1, palette: 'wood', pace: .62, auto: !calm, twin: false, links: 0, gap: 1.5, spin: .32, tilt: .5, yaw: -.6, bits: 260, floor: null, next: true, ...o };
      this.stage = new T.Group(); this.spin = new T.Group(); this.cube = new T.Group();
      this.stage.add(this.spin); this.spin.add(this.cube); parent.add(this.stage);
      this.yaw = this.o.yaw; this.tilt = this.o.tilt; this.auto = this.o.auto;
      this.shake = 0; this.time = 0; this.seed = this.o.seed; this.on = this.o.on || (() => {});
      this.chips = new Sparks(this.stage, chipGeo, new T.MeshStandardMaterial({ roughness: .45, envMapIntensity: .6 }), this.o.bits);
      this.stars = new Sparks(this.stage, STAR, gold, Math.ceil(this.o.bits / 6));
      this.star = new T.Mesh(STAR, gold); this.star.visible = false; this.stage.add(this.star);
      const add = (m, r) => { m.visible = false; m.renderOrder = r; this.stage.add(m); return m; };
      this.ring = add(new T.Mesh(new T.RingGeometry(.82, 1, 72), new T.MeshBasicMaterial({ color: '#fff6d8', transparent: true, depthWrite: false, side: T.DoubleSide })), 3);
      this.flash = add(new T.Sprite(new T.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending })), 4);
      this.boom = 9;
      this.load(this.seed);
      this.phase(!calm && this.o.auto ? 'build' : 'idle');
    }
    load(seed) {
      this.cube.clear();
      const { dims, twin, links, gap, palette } = this.o, d = design(dims, seed, { twin, links }), r = rng(seed + 5);
      const bag = PALETTES[palette].flatMap(c => Array(c[2]).fill(c));
      this.blocks = d.blocks; this.order = d.order; this.blocker = d.blocker; this.take = d.take; this.meshes = [];
      this.blocks.forEach(b => {
        const n = b.cells.length, size = [0, 1, 2].map(a => Math.max(...b.cells.map(c => c[a])) - Math.min(...b.cells.map(c => c[a])) + 1 - .035);
        const c = b.link ? ['#ffc42e', DARK] : bag[Math.floor(r() * bag.length)];
        b.color = c[0]; b.g = new T.Group();
        const wood = new T.Mesh(roundBox(...size, .12), b.link ? gold : paint(c[0], c[3])), sign = new T.Mesh(signGeo(size, b.ax, b.s), flat(c[1]));
        wood.castShadow = wood.receiveShadow = true; sign.receiveShadow = true; wood.userData.block = b;
        b.g.add(wood, sign); this.meshes.push(wood);
        b.home = V(...[0, 1, 2].map(a => b.cells.reduce((s, q) => s + q[a], 0) / n - (dims[a] - 1) / 2));
        if (twin) b.home.y += (b.cube ? -1 : 1) * (dims[1] + gap) / 2;
        b.dir = AX[b.ax].clone().multiplyScalar(b.s); b.t = 0; b.going = false; b.hit = 0; b.turn = r() - .5;
        this.cube.add(b.g);
        if (b.chain) {
          b.links = new T.Group();
          const N = Math.round(gap / .3) + 1;
          for (let i = 0; i < N; i++) {
            const m = new T.Mesh(LINK, gold);
            m.position.set(b.chain[0] - (dims[0] - 1) / 2, mix(-gap / 2, gap / 2, i / (N - 1)), b.chain[1] - (dims[2] - 1) / 2);
            m.rotation.y = i % 2 ? Math.PI / 2 : 0; m.castShadow = true; b.links.add(m);
          }
          this.cube.add(b.links);
        }
      });
      this.total = this.blocks.length;
      this.count();
    }
    count() { this.left = this.blocks.filter(b => !b.going).length; this.on('count', this.left, this.total); }
    phase(p) { this.now = p; this.clock = 0; this.on(p); }
    /* t goes from 0 (in the cube) to 1 (gone). It has no memory, so scrolling can run it both ways. */
    pose(b, t) {
      const back = t < .16 ? Math.sin(t / .16 * Math.PI) * -.07 : 0, k = clamp((t - .1) / .9), far = k * k * 7.5;
      b.g.position.copy(b.home).addScaledVector(b.dir, back + far);
      if (b.ax !== 1) b.g.position.y += Math.sin(k * Math.PI) * .5;
      if (b.hit > 0) b.g.position.addScaledVector(b.dir, Math.sin(b.hit * 38) * b.hit * .16);
      b.g.rotation.set(b.turn * k * k * 5, b.turn * k * k * 7, k * k * b.turn * 3);
      const s = 1 - smooth(clamp((t - .62) / .38));
      b.g.scale.setScalar(Math.max(s, .0001)); b.g.visible = t < .999;
      if (b.links) b.links.visible = t < .06;
    }
    local(v) { return v.clone().applyQuaternion(this.spin.quaternion); }
    send(b) {
      for (const o of b.link ? [b, b.link] : [b]) {
        if (o.going) continue;
        o.going = true; this.take(o);
        const p = this.local(o.home), d = this.local(o.dir), R = () => Math.random() - .5;
        for (let i = 0; i < 7; i++) this.chips.fire(p.clone().addScaledVector(d, -.3), V(R() * 4, 1 + Math.random() * 3, R() * 4).addScaledVector(d, -1.5), .07 + Math.random() * .1, .7 + Math.random() * .5, o.color);
        if (o.links) o.links.children.forEach(l => { for (let i = 0; i < 3; i++) this.chips.fire(this.local(l.position), V(R() * 7, Math.random() * 5, R() * 7), .16, 1.3, '#ffc42e'); });
      }
      this.count();
    }
    /* A person's tap: free blocks leave, blocked ones knock against the block in their way. */
    tap(b) {
      if (b.going || this.now !== 'play') return false;
      const bad = [b, b.link].filter(Boolean).find(o => this.blocker(o));
      if (bad) { b.hit = .32; const w = this.blocker(bad); w.hit = Math.max(w.hit, .2); this.on('blocked', bad !== b); return false; }
      this.send(b);
      if (!this.left) this.phase('last');
      return true;
    }
    burst() {
      const pal = [...PALETTES[this.o.palette].map(c => c[0]), '#ffd34d', '#ffffff'], n = this.o.bits, R = Math.random, c = this.star.position;
      const out = k => { const a = R() * 6.283, y = R() * 1.7 - .5, q = Math.sqrt(Math.max(0, 1 - y * y * .5)); return V(Math.cos(a) * q, y + .35, Math.sin(a) * q).multiplyScalar(k * (.35 + R() * .75)); };
      for (let i = 0; i < n * .86; i++) this.chips.fire(c, out(12), .12 + R() * .3, 1.5 + R() * 1.7, pal[i % pal.length]);
      for (let i = 0; i < n / 7; i++) this.stars.fire(c, out(10), .14 + R() * .2, 1.7 + R() * 1.5);
      this.boom = 0; this.shake = 1; this.star.visible = false; this.on('burst');
    }
    /* u from 0 (whole) to 1 (empty): the solve as a film strip. */
    scrub(u) {
      const n = this.order.length, at = u * (n + 1.2);
      let left = 0;
      this.order.forEach((pair, i) => pair.forEach(b => { b.t = clamp((at - i) / 2.1); if (b.t < .42) left++; this.pose(b, b.t); }));
      if (left !== this.left) { this.left = left; this.on('count', left, this.total); }
    }
    solve() { this.auto = true; if (this.now === 'play') { this.now = 'solve'; this.clock = 9; this.on('solve'); } }
    set(o) { Object.assign(this.o, o); this.fresh(); }
    fresh() { this.star.visible = false; this.load(++this.seed); this.phase('build'); }
    update(dt) {
      this.time += dt; this.clock += dt;
      const { o } = this, live = this.now;
      if (live === 'build') {
        const n = this.blocks.length, each = .5, all = 1.25;
        this.blocks.forEach((b, i) => { const k = clamp((this.clock - i / n * (all - each)) / each); b.t = 1 - smooth(k); this.pose(b, b.t * .86); if (!k) b.g.visible = false; });
        this.cube.scale.setScalar(1 + (this.clock > all ? Math.sin((this.clock - all) * 16) * .05 * clamp(1 - (this.clock - all) / .5) : 0));
        if (this.clock > all + .6) { this.cube.scale.setScalar(1); this.phase('idle'); }
      } else if (live !== 'scrub') {
        this.blocks.forEach(b => { b.hit = Math.max(0, b.hit - dt); if (b.going) b.t = Math.min(1, b.t + dt / .85); this.pose(b, b.t); });
        if (live === 'idle' && this.clock > .7) { this.now = this.auto ? 'solve' : 'play'; this.clock = 9; this.on(this.now); }
        else if (live === 'solve') {
          if (this.clock > o.pace * mix(.55, 1, this.left / this.total)) {
            const free = this.order.find(p => !p[0].going && p.every(b => !this.blocker(b)));
            if (free) { this.send(free[0]); this.clock = 0; }
            if (!this.left) this.phase('last');
          }
        } else if (live === 'last' && this.clock > .38) { this.phase('star'); this.star.visible = true; this.star.scale.setScalar(.001); }
        else if (live === 'star') {
          const k = this.clock / 1.15;
          this.star.scale.setScalar(Math.max(.001, k < .8 ? backOut(clamp(k / .45)) * 1.05 : mix(1.05, .5, clamp((k - .8) / .2))));
          this.star.rotation.y = k * k * 13; this.star.position.y = Math.sin(clamp(k) * Math.PI) * .35;
          if (k >= 1) { this.burst(); this.phase('after'); }
        } else if (live === 'after' && o.next && this.clock > 2.3) this.fresh();
      }
      this.boom += dt; this.shake = Math.max(0, this.shake - dt * 1.9);
      const b = this.boom;
      this.ring.visible = b < .7; this.flash.visible = b < .5;
      if (this.ring.visible) { this.ring.position.copy(this.star.position); this.ring.scale.setScalar(.5 + (1 - (1 - b / .7) ** 3) * 7); this.ring.material.opacity = .85 * (1 - b / .7); this.ring.rotation.x = -Math.PI / 2 + .35; }
      if (this.flash.visible) { this.flash.position.copy(this.star.position); this.flash.scale.setScalar(4 + b * 22); this.flash.material.opacity = 1 - b / .5; }
      this.chips.update(dt, o.floor); this.stars.update(dt, o.floor);
      if (!calm && !this.held) this.yaw += dt * o.spin;
      this.spin.rotation.set(this.tilt, this.yaw, 0, 'XYZ');
      this.spin.position.y = calm ? 0 : Math.sin(this.time * 1.3) * .08;
    }
  }

  /* One loose block with its signs. */
  function piece(size, ax, s, color, mark = DARK, plain) {
    const g = new T.Group(), w = new T.Mesh(roundBox(...size.map(q => q - .035), .12), paint(color, plain)), m = new T.Mesh(signGeo(size.map(q => q - .035), ax, s), flat(mark));
    w.castShadow = w.receiveShadow = m.receiveShadow = true; g.add(w, m);
    return g;
  }

  /* ---------- toy scenery ---------- */
  /* Profiles run from the bottom up, so the outside faces out. */
  const lathe = (pts, seg = 28) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg);
  const FIR = lathe([[0, -.02], [.9, 0], [1, .06], [.96, .17], [.5, .75], [.1, 1.2], [0, 1.24]], 20), BALL = new T.SphereGeometry(1, 18, 14), ROD = new T.CylinderGeometry(1, 1, 1, 14);
  function fir(kit, x, y, z, s = 1, c = ['#0f8a52', '#17a35f', '#27bd6b'], snow) {
    kit.add(ROD, '#8a4a22', { at: [x, y + .15 * s, z], scale: [.13 * s, .34 * s, .13 * s] });
    c.forEach((q, i) => {
      const k = (1 - i * .23) * .68 * s, h = y + (.26 + i * .46) * s;
      kit.add(FIR, q, { at: [x, h, z], scale: k });
      if (snow) kit.add(FIR, '#f4fbff', { at: [x, h + .34 * k, z], scale: [k * .72, k * .76, k * .72] });
    });
  }
  function mushroom(kit, x, y, z, s = 1) {
    kit.add(ROD, '#fff1d6', { at: [x, y + .13 * s, z], scale: [.08 * s, .28 * s, .08 * s] });
    kit.add(new T.SphereGeometry(1, 20, 12, 0, 6.2832, 0, 1.75), '#f02f3b', { at: [x, y + .22 * s, z], scale: [.25 * s, .22 * s, .25 * s] });
    for (let i = 0; i < 6; i++) { const a = i * 1.05, k = i % 2 ? .5 : .95; kit.add(BALL, '#fff', { at: [x + Math.cos(a) * .24 * s * Math.sin(k), y + (.22 + .21 * Math.cos(k)) * s, z + Math.sin(a) * .24 * s * Math.sin(k)], scale: .042 * s }); }
  }
  function flower(kit, x, y, z, c, s = 1) {
    for (let i = 0; i < 5; i++) kit.add(BALL, c, { at: [x + Math.cos(i * 1.257) * .085 * s, y + .06 * s, z + Math.sin(i * 1.257) * .085 * s], scale: [.066 * s, .045 * s, .066 * s] });
    kit.add(BALL, '#ffb52e', { at: [x, y + .085 * s, z], scale: .046 * s });
  }
  function island(kit, x, y, z, R, { grass = '#74d62d', side = '#48b325', rock = '#b06a3c', deep = '#8d4c2b', drop = 1.1, seed = 1 } = {}) {
    const r = rng(seed), wob = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .045 * Math.sin(a * 3 + seed) + .03 * Math.sin(a * 5 + seed * 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } return g; };
    kit.add(wob(lathe([[1, -.1], [.985, -.06], [.93, -.02], [.8, -.004], [0, 0]], 56)), grass, { at: [x, y, z], scale: R });
    kit.add(wob(lathe([[.8, -.24], [.93, -.225], [.99, -.17], [1, -.1]], 56)), side, { at: [x, y, z], scale: R });
    const body = lathe([[0, -drop], [.16, -drop * .93], [.3, -drop * .72], [.52, -drop * .5], [.7, -drop * .32], [.88, -.2]], 13), p = body.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.round((Math.atan2(p.getZ(i), p.getX(i)) + 6.2832) % 6.2832 * 100), n = rng(a + seed * 31 + Math.round(p.getY(i) * 60))() * .16 + .92; p.setX(i, p.getX(i) * n); p.setZ(i, p.getZ(i) * n); }
    kit.add(body, rock, { at: [x, y, z], scale: R, facet: true });
    for (let i = 0; i < 7; i++) { const a = r() * 6.28; kit.add(new T.DodecahedronGeometry(1, 0), deep, { at: [x + Math.cos(a) * R * .62, y - R * (.36 + r() * .2), z + Math.sin(a) * R * .62], scale: R * (.07 + r() * .07), rot: [r() * 3, r() * 3, 0], facet: true }); }
  }
  function peak(kit, x, y, z, w, h, c = '#7da2f2', snow = '#ffffff', seed = 1) {
    const cone = new T.ConeGeometry(1, 1, 8, 1); cone.translate(0, -.5, 0);
    kit.add(cone, c, { at: [x, y + h, z], scale: [w, h, w * .8], rot: [0, seed, 0], facet: true });
    kit.add(cone, snow, { at: [x, y + h + .02 * h, z], scale: [w * .39, h * .37, w * .32], rot: [0, seed, 0], facet: true });
  }
  function crystal(kit, x, y, z, s, c, lean = 0, turn = 0) {
    const g = new T.CylinderGeometry(.2, .26, 1, 6), t = new T.ConeGeometry(.2, .42, 6); g.translate(0, .5, 0); t.translate(0, 1.21, 0);
    for (const q of [g, t]) kit.add(q, c, { at: [x, y, z], scale: s, rot: [lean, turn, lean * .7], facet: true });
  }
  function cloud(parent, x, y, z, s, seed = 1, color = '#ffffff', glowing = '#bcdcff') {
    const k = new Kit(), r = rng(seed);
    for (let i = 0; i < 7; i++) k.add(BALL, color, { at: [(i - 3) * .52, r() * .25 + (i % 2) * .16, r() * .5 - .25], scale: [.5 + r() * .3, .42 + r() * .26, .5] });
    const m = k.mesh({ roughness: 1, emissive: glowing, emissiveIntensity: .5, envMapIntensity: .3 });
    m.castShadow = false; m.receiveShadow = false; m.position.set(x, y, z); m.scale.setScalar(s); m.userData = { x, y, k: seed };
    parent.add(m); return m;
  }
  const drift = (list, t) => list.forEach(c => { c.position.x = c.userData.x + Math.sin(t * .12 + c.userData.k) * .9; c.position.y = c.userData.y + Math.sin(t * .4 + c.userData.k * 2) * .1; });
  function light(scene, { sun = '#fff1d8', power = 2.6, sky = '#dff1ff', ground = '#b7d77a', fill = 1.5, at = [-5, 9, 7], area = 7, size = 1536 } = {}) {
    scene.environment = env;
    const h = new T.HemisphereLight(sky, ground, fill), d = new T.DirectionalLight(sun, power);
    d.position.set(...at); d.castShadow = true; d.shadow.mapSize.set(size, size); d.shadow.radius = 5; d.shadow.normalBias = .03; d.shadow.bias = -.0004;
    Object.assign(d.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: .5, far: 40 });
    scene.add(h, d, d.target);
    return { h, d };
  }

  /* Night sky: moving aurora curtains and soft stars. */
  function aurora(parent, w, h, x, y, z) {
    const u = { t: { value: 0 }, k: { value: 1 } };
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 q;uniform float t,k;void main(){vec3 c=vec3(0.);float a=0.;
        for(int i=0;i<4;i++){float f=float(i),x=q.x*(1.+f*.13)+f*.37;
          float e=.16+f*.13+.07*sin(x*5.+t*.16+f*1.9)+.035*sin(x*13.-t*.23+f*3.);
          float d=q.y-e,ray=.6+.4*sin(x*74.+sin(x*11.+t*.35+f)*5.);
          float v=smoothstep(0.,.025,d)*exp(-d*(6.5-f*.6))*ray*(.62-f*.08);
          c+=mix(vec3(.16,1.,.68),mix(vec3(.28,.7,1.),vec3(1.,.32,.86),clamp(d*3.4-.35,0.,1.)),clamp(d*3.2,0.,1.))*v;a+=v;}
        a*=smoothstep(0.,.12,q.x)*smoothstep(1.,.88,q.x)*smoothstep(1.,.8,q.y);
        gl_FragColor=vec4(c/max(a,.001)*min(1.,a+.25),clamp(a,0.,.95)*k);}`
    }));
    m.position.set(x, y, z); m.renderOrder = -5; parent.add(m);
    return { mesh: m, at: (t, k = 1) => { u.t.value = t; u.k.value = k; } };
  }
  function starfield(parent, n, w, h, z, seed = 3) {
    const r = rng(seed), g = new T.BufferGeometry(), a = [];
    for (let i = 0; i < n; i++) a.push((r() - .5) * w, (r() - .5) * h, z - r() * 6);
    g.setAttribute('position', new T.Float32BufferAttribute(a, 3));
    const m = new T.Points(g, new T.PointsMaterial({ map: glow, size: .34, transparent: true, depthWrite: false, color: '#fff' }));
    m.renderOrder = -6; parent.add(m); return m;
  }

  /* The game's four powers as small toys. */
  const POWERS = {
    axe() {
      const k = new Kit(), s = new T.Shape(), e = new T.Shape();
      s.moveTo(0, -.3); s.lineTo(.42, -.3); s.quadraticCurveTo(.78, 0, .9, .1); s.quadraticCurveTo(.98, -.5, .8, -.95); s.quadraticCurveTo(.62, -.72, .42, -.68); s.lineTo(0, -.68); s.closePath();
      e.moveTo(.86, .1); e.quadraticCurveTo(1.12, -.42, .78, -.95); e.quadraticCurveTo(.92, -.45, .72, .02); e.closePath();
      k.add(new T.CapsuleGeometry(.13, 2.3, 6, 16), '#c97532', { at: [0, -.1, 0] }).add(new T.CylinderGeometry(.155, .155, .5, 18), '#8b4520', { at: [0, -1.05, 0] });
      k.add(puff(s, .2, .06), '#e8303b', { at: [-.05, 1.25, -.1] }).add(roundBox(.62, .5, .4, .1, 2), '#b81d2a', { at: [-.02, .76, 0] });
      return k.add(puff(e, .1, .05), '#eef4fb', { at: [0, 1.25, -.05] });
    },
    magnet() {
      const k = new Kit(); k.add(new T.TorusGeometry(.62, .25, 18, 36, Math.PI), '#e8303b', { at: [0, .05, 0] });
      for (const x of [-.62, .62]) k.add(new T.CylinderGeometry(.25, .25, .62, 22), '#e8303b', { at: [x, -.25, 0] }).add(new T.CylinderGeometry(.255, .255, .36, 22), '#eef4fb', { at: [x, -.72, 0] });
      return k;
    },
    hint() {
      const k = new Kit(); k.add(lathe([[0, -.6], [.36, -.6], [.42, -.38], [.66, -.05], [.76, .3], [.67, .66], [.38, .93], [0, 1]], 34), '#ffd12e');
      for (let i = 0; i < 3; i++) k.add(new T.TorusGeometry(.33, .075, 10, 26), '#c3ccd8', { at: [0, -.68 - i * .13, 0], rot: [Math.PI / 2, 0, 0] });
      return k.add(BALL, '#7f8a99', { at: [0, -1.02, 0], scale: [.24, .14, .24] });
    },
    key() {
      const k = new Kit(); k.add(new T.TorusGeometry(.42, .15, 16, 34), '#ffbe26', { at: [0, .72, 0] }).add(new T.CylinderGeometry(.13, .13, 1.6, 18), '#ffbe26', { at: [0, -.45, 0] });
      k.add(new T.TorusGeometry(.17, .07, 10, 22), '#e08e10', { at: [0, .24, 0], rot: [Math.PI / 2, 0, 0] });
      return k.add(roundBox(.5, .2, .22, .06, 2), '#ffbe26', { at: [.27, -1.1, 0] }).add(roundBox(.38, .2, .22, .06, 2), '#ffbe26', { at: [.22, -.74, 0] });
    }
  };

  /* ---------- canvases: only the ones on screen are drawn ---------- */
  const views = [], seen = new IntersectionObserver(es => es.forEach(e => { e.target._v.live = e.isIntersecting; }), { rootMargin: '80px' });
  let last = 0, ready = false;
  function view(cv, { scene, cam, tick, frame, max = 1.75 }) {
    const v = { cv, scene, cam, tick, frame, live: true, ctx: cv.getContext('2d'), w: 0, h: 0, t: 0 };
    const size = () => {
      const q = Math.min(devicePixelRatio || 1, max);
      v.cw = cv.clientWidth; v.ch = cv.clientHeight; v.w = cv.width = Math.max(2, Math.round(v.cw * q)); v.h = cv.height = Math.max(2, Math.round(v.ch * q));
      cam.aspect = v.w / v.h; if (frame) frame(v); cam.updateProjectionMatrix(); if (ready) draw(v, 0);
    };
    cv._v = v; views.push(v); new ResizeObserver(size).observe(cv); seen.observe(cv); size();
    return v;
  }
  function draw(v, dt) {
    v.t += dt; if (v.tick) v.tick(dt, v);
    if (v.w > W || v.h > H) { W = Math.max(W, v.w); H = Math.max(H, v.h); gl.setSize(W, H, false); }
    gl.setViewport(0, 0, v.w, v.h); gl.setScissor(0, 0, v.w, v.h);
    gl.render(v.scene, v.cam);
    v.ctx.clearRect(0, 0, v.w, v.h); v.ctx.drawImage(gl.domElement, 0, H - v.h, v.w, v.h, 0, 0, v.w, v.h);
  }
  function loop(n) { const dt = Math.min(.05, (n - last) / 1000 || 0); last = n; for (const v of views) if (v.live && v.w > 2) draw(v, dt); requestAnimationFrame(loop); }
  const start = () => { ready = true; requestAnimationFrame(loop); };
  /* Jump ahead, for checking one moment of the show. */
  const skip = s => { for (const v of views) { for (let i = 0; i < s * 30; i++) { v.t += 1 / 30; if (v.tick) v.tick(1 / 30, v); } draw(v, 0); } };

  /* A small turning toy in its own canvas. */
  function toy(cv, make, { dist = 6.2, y = 0, fov = 28, tick, lights } = {}) {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(fov, 1, .1, 60), g = new T.Group(), item = make(g, scene);
    light(scene, { area: 3.4, size: 512, ...lights }); scene.add(g); cam.position.set(0, y + dist * .22, dist); cam.lookAt(0, y, 0);
    return view(cv, { scene, cam, max: 1.5, tick: (dt, v) => tick ? tick(dt, v, g, item) : g.rotation.set(.05, calm ? .5 : Math.sin(v.t * .9) * .65 + .15, 0) });
  }
  const power = (cv, name) => toy(cv, g => { const m = POWERS[name]().mesh({ roughness: .32, envMapIntensity: .8 }); m.rotation.z = { axe: -.5, key: -.55, magnet: .12, hint: .12 }[name]; g.add(m); }, { dist: 6.6 });

  return { T, V, calm, clamp, mix, smooth, rng, Kit, Show, design, piece, light, view, start, skip, toy, power, island, fir, mushroom, flower, peak, crystal, cloud, drift, aurora, starfield, POWERS, roundBox, paint, flat, gold, backOut, STAR, BALL, ROD, views };
})();
