// 처음 하는 사람을 위한 안내: 다음에 갈 곳의 화살표 + 시작할 때 조작판
import * as THREE from 'three';
import { makePanel, CARD } from './ui.js';

const V = a => new THREE.Vector3(...a);
export const GUIDE = { ahead: 3.2, dots: 24, dotGap: 0.6, dotStart: 0.8 };   // 급습 도주로: 화살표는 길 위 3.2 m 앞, 바닥 점 0.6 m 간격
export class Guide {
  /** env: { scene, map, stairs, game, police, repair, bench, feet, eye, held(), vr(), settings } */
  constructor(env) {
    Object.assign(this, env);
    this.arrow = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0x28f1f1, toneMapped: false, transparent: true, opacity: 0.9, depthTest: false });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 4), m);
    cone.rotation.x = Math.PI;
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.05), m);
    stem.position.y = 0.13;
    this.arrow.add(cone, stem);
    this.arrow.renderOrder = cone.renderOrder = stem.renderOrder = 990;
    this.scene.add(this.arrow);
    this.label = makePanel(0.5, 0.11, 512);
    this.label.material.depthTest = false;
    this.label.renderOrder = 991;
    this.scene.add(this.label);
    const shop = this.stairs.filter(s => /S05/.test(s.name));      // 수리점 뒷방 ↔ 비밀 작업실 계단
    const list = shop.length ? shop : this.stairs;
    this.up = list.find(s => s.p[1] < 20);
    this.down = list.find(s => s.p[1] > 20);
    this.board = makePanel(1.5, 1.2, 1024);
    this.board.visible = false;
    this.scene.add(this.board);
    this.closed = false;
    // 급습 도주로: 바닥에 청록 점 (다음 단계까지의 길)
    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 14).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x28f1f1, toneMapped: false, transparent: true, opacity: 0.75, fog: false }), GUIDE.dots);
    this.dots.count = 0; this.dots.frustumCulled = false;
    this.scene.add(this.dots);
    this.plan = null; this.planIn = 0;
  }
  /** 급습 도주로 (0.8초마다 다시 계산): 화살표는 길 위로 GUIDE.ahead m 앞, 다음 단계가 더 가까우면 그 자리 */
  escape(dt) {
    this.planIn -= dt;
    if (this.planIn <= 0 || !this.plan) { this.planIn = 0.8; this.plan = this.routes?.plan(this.feet()) ?? null; }
    const pl = this.plan;
    if (!pl) return null;
    const pts = [this.feet().setY(pl.path[0].y), ...pl.path.slice(1)];
    // 길을 따라 점 찍기
    const m = new THREE.Matrix4(), seg = new THREE.Vector3();
    let n = 0, left = GUIDE.dotStart, ahead = null, walked = 0;
    for (let i = 0; i + 1 < pts.length && n < GUIDE.dots; i++) {
      const a = pts[i], b = pts[i + 1], len = a.distanceTo(b);
      if (!ahead && walked + len >= GUIDE.ahead) ahead = a.clone().lerp(b, (GUIDE.ahead - walked) / len);
      walked += len;
      let t = left;
      for (; t < len && n < GUIDE.dots; t += GUIDE.dotGap) { seg.copy(a).lerp(b, t / len); seg.y += 0.03; this.dots.setMatrixAt(n++, m.makeTranslation(seg.x, seg.y, seg.z)); }
      left = t - len;
    }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
    const at = (ahead ?? pl.at.clone());
    return [at.setY(at.y + 1.3), pl.label];
  }
  showBoard() {
    if (this.closed || !this.settings.guide) return;
    const vr = this.vr();
    const keys = vr ? ['왼쪽 스틱 걷기 · 오른쪽 스틱 돌기', '방아쇠로 바닥을 가리켜 순간이동', '그립 = 집기 · 다시 누르면 놓기', '왼손 X = 설정 · 카운터 장부 = 이웃 신뢰도'] : ['WASD 걷기 · 마우스 둘러보기', 'E 또는 클릭 = 집기 · 다시 누르면 놓기', 'B = 이웃 신뢰도 · 오른쪽 위 = 지금 할 일'];
    this.board.userData.paint(['guide', vr], (c, W, H) => CARD.guide(c, W, H, { title: '구룡성채 수리점', keys,
      steps: ['이웃이 맡긴 물건을 수리 작업대에서 고치세요', '전화가 울리면 수화기를 집으세요', '부품 가방을 지하에서 총으로 조립하세요'], warn: '경찰이 보이면 총과 가방을 숨기세요' }));
    // 바라보는 방향 앞 1.7 m (12/9: 예전엔 늘 서쪽 1.9 m 라 벽에 박히곤 했음). 벽이 더 가까우면 벽 앞 0.3 m 까지 당긴다
    const eye = this.eye(), dir = (this.look?.() ?? new THREE.Vector3(0, 0, -1)).setY(0);
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1);
    dir.normalize();
    let d = 1.7;
    if (this.solid) {
      for (const side of [0, -0.6, 0.6]) {          // 판 가운데·양 끝 쪽으로 쏴서 가장 가까운 벽
        const ray = new THREE.Raycaster(eye, dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), side * 0.45), 0, 2.2);
        const hit = ray.intersectObject(this.solid, true)[0];
        if (hit) d = Math.min(d, hit.distance - 0.3);
      }
    }
    d = Math.max(0.75, d);
    this.board.position.copy(eye).addScaledVector(dir, d).y -= 0.05;
    this.board.scale.setScalar(Math.min(1, d / 1.7) * 0.85 + 0.15);   // 가까이 놓이면 조금 작게
    this.board.lookAt(eye.x, this.board.position.y, eye.z);
    this.board.visible = true;
    this.left = 25;
  }
  hideBoard() { this.closed = true; this.board.visible = false; }

  /** 지금 가야 할 곳: [위치, 글자] */
  target() {
    const g = this.game, up = this.feet().y > 20, held = this.held(), kind = held?.userData.kind, code = held?.userData.code;
    const stairs = (text, below) => below === !up ? null : [V((up ? this.down : this.up).p).setY((up ? 21.6 : 18) + 1.5), text];
    if (g.over || this.bench.active) return null;
    if (this.police.raid) return this.escape(this.dt ?? 0);
    if (kind === 'bag') return up ? stairs('비밀 작업실로', true) : [this.bench.origin.clone().setY(this.bench.origin.y + 0.45), '작업대에 놓기'];
    if (kind === 'gun') {
      const c = g.customers.find(x => x.code === code && x.state === 'waiting');
      if (c) return up ? [c.group.position.clone().setY(c.group.position.y + 1.55), '손님에게 건네기'] : stairs('손님에게', false);
      const v = g.vaultOn(up);
      return [v.panel.position.clone().setY(v.panel.position.y + 0.4), up ? '위층 보관함에 넣기' : '보관함에 넣기'];
    }
    const r = this.repair, v = r.visitor;
    if (kind === 'repair') return !up ? stairs('수리점으로', false) : held.userData.broken ? [r.benchAt.clone().setY(r.benchAt.y + 0.45), '수리 작업대에 놓기'] : v && [v.group.position.clone().setY(23.1), '돌려주기'];
    if (g.call) return up ? [g.phone.position.clone().setY(g.phone.position.y + 0.32), '전화 받기'] : null;
    const c = g.customers.find(x => x.state === 'waiting' && g.stock.includes(x.code));
    if (c) { const v = g.vaultOn(up); return [v.panel.position.clone().setY(v.panel.position.y + 0.4), `'${c.code}' 꺼내기`]; }
    if (r.screws.length) return up ? [r.screws[0].position.clone().setY(r.screws[0].position.y + 0.15), '나사 조이기'] : null;
    if (r.item && up) return [r.item.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.35, 0)), r.item.userData.broken ? '수리할 물건 집기' : '고친 물건 집기'];
    if (v && v.state === 'waiting' && !v.given && up) return [v.group.position.clone().setY(23.1), '물건 받기'];
    const bag = this.loose('bag'), gun = this.loose('gun');
    if (gun && (gun.position.y > 20) === up) return [gun.position.clone().setY(gun.position.y + 0.3), '총 집기'];
    if (bag) return (bag.position.y > 20) === up ? [bag.position.clone().setY(bag.position.y + 0.35), '부품 가방 집기'] : stairs('부품 가방 집기', false);
    return null;
  }
  tick(dt) {
    if (this.board.visible) { this.left -= dt; if (this.left <= 0 || this.police.raid || this.game.over || this.game.customers.length || this.game.pending.length) this.hideBoard(); }
    this.dt = dt;
    if (!this.police.raid) this.plan = null;
    const t = this.settings.guide && !this.covered?.() ? this.target() : null;
    if (!t || !this.police.raid) this.dots.count = 0;   // 신뢰도 창이 열려 있으면 화살표 숨김
    this.arrow.visible = this.label.visible = !!t;
    if (!t) return;
    const eye = this.eye(), bob = Math.sin(performance.now() / 260) * 0.04;
    this.arrow.position.copy(t[0]).y += 0.1 + bob;
    this.arrow.rotation.y += dt * 1.5;
    const d = eye.distanceTo(t[0]), s = THREE.MathUtils.clamp(d / 2.6, 0.7, 2.2);
    this.arrow.scale.setScalar(s);
    this.label.scale.setScalar(s);
    this.label.position.copy(this.arrow.position).y += 0.34 * s;
    this.label.lookAt(eye);
    this.label.userData.set([{ text: t[1], size: 54, bold: true }]);
  }
}
