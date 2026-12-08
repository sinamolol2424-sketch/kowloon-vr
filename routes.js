// 도주 루트 (Unity KowloonBuildingRoutes 를 map.json 으로 가져온 것): 탈출 지점 5곳, 사다리·비밀 벽(순간 이동), 넘는 창문
import * as THREE from 'three';
import { makePanel } from './ui.js';
import { NAMES } from './repair.js';
import { Nav } from './nav.js';

// 급습 도주로 안내 (12/9 팀: "처음 보면 탈출로를 알기 어렵다" → 다음 단계를 차례로 가리킴)
// 걸어서 못 닿는 탈출 지점은 다가가는 자리를 따로 준다 (지붕길 비상구 = 바깥 계단 위 → 계단을 걸어 내려감)
export const ESCAPE = { approach: { '지붕길 비상구': [[-4.8, 18, -23.55], 7, '바깥 계단 내려가기'] }, hop: 3, replan: 0.8 };

const inBox = (b, p, pad = 0.25, dy = 1.0) => {
  const d = new THREE.Vector3(p.x - b.p[0], 0, p.z - b.p[2]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -THREE.MathUtils.degToRad(b.yaw));
  return Math.abs(p.y - (b.p[1] - b.size[1] / 2)) < dy && Math.abs(d.x) < b.size[0] / 2 + pad && Math.abs(d.z) < b.size[2] / 2 + pad;
};
const foot = b => new THREE.Vector3(b.p[0], b.p[1] - b.size[1] / 2, b.p[2]);

export class Routes {
  /** env: { scene, map, police, repair, say, feet, eye, ground(p, reach), travel(to, yaw, text) } */
  constructor(env) {
    Object.assign(this, env);
    this.exits = env.map.exits ?? [];
    this.passages = env.map.passages ?? [];
    this.windows = env.map.windows ?? [];
    // Unity 에서는 몸으로 걸어 들어가는 자리가 웹의 걸을 수 있는 바닥 밖에 있을 수 있다 (바깥 층계참·사다리 발판) → 가장 가까운 바닥으로 옮긴다
    const spots = [];
    const fl = env.map.floor;
    for (let i = 0; i + 2 < fl.length; i += 3) for (const v of [fl[i], fl[i + 1], fl[i + 2], [0, 1, 2].map(k => (fl[i][k] + fl[i + 1][k] + fl[i + 2][k]) / 3)]) spots.push(v);
    const snap = b => {
      const f = foot(b);
      if (env.ground(f, 1.2) !== null) return;
      let best = null, d = 3.5;
      const to = b.to ? new THREE.Vector3(...b.to) : null, away = to ? Math.hypot(f.x - to.x, f.z - to.z) - 0.3 : -1;
      for (const v of spots) {
        const k = Math.hypot(v[0] - f.x, v[2] - f.z);
        if (k < d && Math.abs(v[1] - f.y) < 1.3 && (!to || Math.hypot(v[0] - to.x, v[2] - to.z) > away)) { d = k; best = v; }      // 사다리·비밀 벽은 도착하는 쪽이 아닌 출발하는 쪽 바닥으로
      }
      if (best) { b.p = [best[0], best[1] + b.size[1] / 2, best[2]]; b.yaw = 0; b.size = [Math.max(b.size[0], 1.4), b.size[1], Math.max(b.size[2], 1.4)]; }
    };
    for (const e of this.exits) snap(e.box);
    for (const x of this.passages) { x.box.to = x.to; snap(x.box); }
    this.signs = [];
    const ring = new THREE.MeshBasicMaterial({ color: 0x28f1f1, toneMapped: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (const e of this.exits) {
      const g = new THREE.Group();
      g.position.copy(foot(e.box));
      const r = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 32).rotateX(-Math.PI / 2), ring);
      r.position.y = 0.03;
      g.add(r);
      const s = makePanel(0.7, 0.16, 512);
      s.userData.set([{ text: `탈출 · ${e.name}`, size: 46, bold: true }], '#28f1f1');
      s.position.y = 1.9;
      g.add(s);
      this.signs.push(s);
      e.group = g;
      g.visible = false;                         // 급습 때만 보인다
      this.scene.add(g);
    }
    for (const p of this.passages) {
      const s = makePanel(0.62, 0.14, 512);
      s.userData.set([{ text: p.label, size: 46, bold: true }]);
      s.position.copy(foot(p.box)).y += 1.7;
      this.signs.push(s);
      this.scene.add(s);
    }
    for (const w of this.windows) {
      const s = makePanel(0.5, 0.12, 512);
      s.userData.set([{ text: '창문 넘기', size: 46, bold: true }]);
      s.position.fromArray(w.sill).y += 1.25;
      this.signs.push(s);
      this.scene.add(s);
    }
  }
  /** 루트 주인의 이름 (안내용) */
  owner(id) { return NAMES[id] ?? ''; }
  /** 지금 서 있는 곳에서 쓸 수 있는 것: 사다리·비밀 벽 또는 창문 */
  near(p = this.feet()) {
    for (const x of this.passages) if (inBox(x.box, p)) return { kind: 'passage', item: x, label: x.label };
    for (const w of this.windows) if (inBox(w.box, p, 1.1, 1.7)) return { kind: 'window', item: w, label: '창문 넘기' };
    return null;
  }
  use(n = this.near()) {
    if (!n) return false;
    if (n.kind === 'passage') { this.travel(new THREE.Vector3(...n.item.to), n.item.toYaw, n.item.arrive); return true; }
    const w = n.item, me = this.feet(), a = new THREE.Vector3(...w.a), b = new THREE.Vector3(...w.b);
    const to = me.distanceTo(a) < me.distanceTo(b) ? b : a;
    const from = to === a ? b : a;
    this.travel(to, THREE.MathUtils.radToDeg(Math.atan2(to.x - from.x, to.z - from.z)) + 180, '창문을 넘었다');
    return true;
  }
  /** 급습 중 탈출 지점에 들어섰으면 그 이름 */
  exitAt(p) { const e = this.exits.find(x => inBox(x.box, p, 0.1)); return e ? e.name : null; }
  /** 같은 층에서 가장 가까운 탈출 지점 */
  nearestExit(p) {
    let best = null, d = Infinity;
    for (const e of this.exits) { const f = foot(e.box), k = f.distanceTo(p) + Math.abs(f.y - p.y) * 20; if (k < d) { d = k; best = e; } }
    return best;
  }
  /** 도주로 계획용 연결: 계단·사다리·비밀 벽·창문 (들어가는 자리 a → 나오는 자리 b) */
  hops() {
    if (this._hops) return this._hops;
    const V = a => new THREE.Vector3(...a), h = [];
    for (const st of this.stairs ?? []) { const a = foot(st); h.push({ a, b: V(st.to), label: a.y > 20 ? '계단 내려가기' : '계단 올라가기' }); }
    for (const x of this.passages) h.push({ a: foot(x.box), b: V(x.to), label: x.label });
    for (const w of this.windows) { const a = V(w.a), b = V(w.b); h.push({ a, b, label: '창문 넘기' }, { a: b, b: a, label: '창문 넘기' }); }
    return (this._hops = h);
  }
  /** 지금 자리에서 가장 빨리 닿는 탈출 지점까지의 길 → { at: 지금 갈 자리, label, path: 바닥 점들, exit } */
  plan(from) {
    const nav = this.nav; if (!nav) return null;
    if (Nav.floor(from.y) === 0) {                     // 바깥 계단 아래 골목 층계참: 길찾기 칸이 없으니 탈출 지점으로 곧장
      const e = this.nearestExit(from), p = foot(e.box);
      return { at: p, label: `탈출 · ${e.name}`, path: [from.clone(), p], exit: e, dist: from.distanceTo(p) };
    }
    const hops = this.hops(), goals = this.exits.map(e => {
      const ap = ESCAPE.approach[e.name];
      return ap ? { e, p: new THREE.Vector3(...ap[0]), extra: ap[1], label: ap[2] } : { e, p: foot(e.box), extra: 0, label: `탈출 · ${e.name}` };
    });
    // 나오는 자리(b)마다 flood 는 급습 한 번에 한 번만 (셔터가 바뀌면 다시)
    const key = [...nav.blocked].length;
    if (this._key !== key) { this._key = key; this._fl = new Map(); }
    const fl = b => { if (!this._fl.has(b)) this._fl.set(b, nav.flood(b)); return this._fl.get(b); };
    // 다익스트라: 노드 = 출발, 각 연결의 나오는 자리. 거기서 같은 층의 연결 입구·탈출 지점까지
    const me = nav.flood(from), best = new Map(), queue = [{ d: 0, at: 'me', fl: me, first: null }];
    let win = null;
    while (queue.length) {
      queue.sort((x, y) => x.d - y.d);
      const q = queue.shift();
      if (best.has(q.at)) continue;
      best.set(q.at, q.d);
      if (q.goal) { win = q; break; }
      for (const g of goals) { const r = nav.reach(q.fl, g.p); if (r < Infinity) queue.push({ d: q.d + r + g.extra, at: 'g' + g.e.name, goal: g, first: q.first ?? g }); }
      hops.forEach((h, i) => {
        if (best.has(i)) return;
        const r = nav.reach(q.fl, h.a);
        if (r < Infinity) queue.push({ d: q.d + r + ESCAPE.hop, at: i, fl: fl(h.b), first: q.first ?? h });
      });
    }
    if (!win) return null;
    const first = win.first, to = first.a ?? first.p;
    const path = nav.trace(me, to) ?? [from.clone(), to.clone()];
    const label = first.e ? first.label : `${first.label} · ${win.goal.e.name}`;
    return { at: to, label, path, exit: win.goal.e, dist: win.d };
  }
  tick() {
    const raid = this.police.raid, eye = this.eye();
    for (const e of this.exits) e.group.visible = raid;
    for (const s of this.signs) if (s.visible !== false) { s.lookAt(eye.x, s.getWorldPosition(new THREE.Vector3()).y, eye.z); }
  }
}
