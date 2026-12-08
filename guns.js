// 총 쏘기: 카운터 밑 서랍의 호신용 권총(6발), 들고 있는 판매용 총도 쏠 수 있다(쏘면 못 판다).
// 쏘는 곳: 삼합회와 대치할 때, 급습 때 경찰에게 위협 사격(경찰이 3초 엄폐). 그 밖에서 쏘면 총소리로 의심도 +40
import * as THREE from 'three';
import { sound, won } from './ui.js';

export const GUNPLAY = { pitch: -0.25, longPitch: 0.15, longHold: 0.45, longY: 0.5, tubeHold: { '독아': 0.37 },
  handScale: { '견혈': 0.85, '산주': 0.6, '홍곤': 0.65, '독아': 0.8, sidearm: 0.6 },   // 조립대 크기 → 주인공 손에 맞는 크기
  ammo: 6, refill: 20000, noise: 40, cover: 3, hitRadius: 0.75, range: 22 };
const DRAWER = new THREE.Vector3(0.0, 22.42, -9.0);         // 카운터 안쪽(주인 쪽) 서랍 앞 — 청록 고리가 뜨는 자리 (12/9)


/** VR 손에 총을 바로 쥐게 한다: 총열(-X)이 손 앞, 손잡이(뒤쪽 아래)가 손바닥. obj 는 이미 hand.grip 의 자식 (grip.userData.side = 'L'/'R') */
export function poseInHand(obj) {
  const side = obj.parent?.userData.side === 'L' ? -1 : 1;
  const k = GUNPLAY.handScale[obj.userData.code ?? obj.userData.kind];
  if (k) obj.scale.setScalar(k);
  obj.rotation.set(0, 0, 0); obj.position.set(0, 0, 0);
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert(), box = new THREE.Box3(), b = new THREE.Box3();
  obj.traverse(o => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(b.copy(o.geometry.boundingBox).applyMatrix4(inv.clone().multiply(o.matrixWorld)));
  });
  if (box.isEmpty()) return;
  const len = box.max.x - box.min.x, hgt = box.max.y - box.min.y, long = len * obj.scale.x > 0.6;
  // 손잡이 자리. 긴 총(소총·기관단총)은 가운데를 쥐고 총구를 살짝 들어 개머리판이 팔뚝 아래로 지나가게 한다
  const hold = new THREE.Vector3(box.max.x - (long ? GUNPLAY.longHold : 0.22) * len, box.min.y + (long ? GUNPLAY.longY : 0.25) * hgt, (box.min.z + box.max.z) / 2);
  // 옆으로 튀어나온 탄창(스텐) 때문에 상자 가운데가 몸통에서 벗어나므로, 좌우는 몸통 부품의 가운데로
  const part = name => { let r = null; obj.traverse(o => { if (!r && o.name === name) r = o; }); if (!r) return null; const pb = new THREE.Box3();
    r.traverse(o => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); pb.union(b.copy(o.geometry.boundingBox).applyMatrix4(inv.clone().multiply(o.matrixWorld))); } });
    return pb.isEmpty() ? null : pb; };
  const body = part('몸통'); if (body) hold.z = (body.min.z + body.max.z) / 2;
  const tube = GUNPLAY.tubeHold[obj.userData.code];   // 손잡이 없는 기관단총(스텐): 몸통 관 뒤쪽(방아쇠 뭉치 자리)을 주먹으로 감싼다
  if (tube && body) { hold.x = box.max.x - tube * len; hold.y = (body.min.y + body.max.y) / 2; }
  if (!long) {                                     // 권총·리볼버: 뒤쪽 아래 손잡이 덩어리의 가운데를 주먹 가운데에
    const g = new THREE.Box3(), v = new THREE.Vector3(), cut = box.min.y + 0.45 * hgt, mid = (box.min.x + box.max.x) / 2;
    obj.traverse(o => {
      if (!o.isMesh) return;
      const m = inv.clone().multiply(o.matrixWorld), pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); if (v.y < cut && v.x > mid) g.expandByPoint(v); }
    });
    if (!g.isEmpty()) { const z = hold.z; g.getCenter(hold); hold.z = z; }
  }
  obj.rotation.set(long ? GUNPLAY.longPitch : GUNPLAY.pitch, -Math.PI / 2, 0, 'XYZ');
  const palm = new THREE.Vector3(-0.025 * side, 0.042, 0.034);  // 주먹 구멍 (엄지가 위인 손 HANDS.gunRoll·gunTilt 기준, 12/6 시험 화면으로 맞춤). 오른손은 손바닥이 -X 쪽
  obj.position.copy(palm.sub(hold.multiply(obj.scale).applyEuler(obj.rotation)));
}

export class Guns {
  /** env: { scene, camera, bench, police, game, say, buzz(hand,k,ms), xr(), hands, pcHeld(), feet(), onShot(ray, shooter) } */
  constructor(env) {
    Object.assign(this, env);
    this.ammo = GUNPLAY.ammo;
    this.where = 'drawer';                        // drawer | hip | hand
    this.hand = null;                             // VR 에서 쥔 손 (PC 는 null)
    this.ready = env.bench.whole('산주').then(g => {
      this.obj = g;
      g.userData = { kind: 'sidearm' };
      g.scale.setScalar(0.8);                       // 조립대용으로 키운 모델을 손에 맞는 크기로 (길이 약 39cm, 팀 요청으로 0.6→0.8)
      g.visible = false;
      this.scene.add(g);
      this.light = new THREE.PointLight(0xffc070, 0, 4, 2);
      this.scene.add(this.light);
    });
    // 서랍 표시: 가까이 오면 청록 고리(UI 규칙: 잡을 수 있는 것 = 청록) — VR 에서는 글 안내가 없어 서랍이 안 보였음
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.011, 8, 40), new THREE.MeshBasicMaterial({ color: 0x28f1f1, fog: false, transparent: true, toneMapped: false }));
    this.ring.position.copy(DRAWER); this.ring.rotation.y = Math.PI / 2; this.ring.visible = false;
    this.scene.add(this.ring);
  }
  reset() { this.holster(true); this.where = 'drawer'; this.ammo = GUNPLAY.ammo; }
  get drawn() { return this.where === 'hand'; }
  get owned() { return this.where !== 'drawer'; }
  nearDrawer(p) { return Math.hypot(p.x - DRAWER.x, p.z - DRAWER.z) < 1.5 && Math.abs(p.y - DRAWER.y) < 1.4; }
  hipAt() {
    const c = this.camera.getWorldPosition(new THREE.Vector3()), r = new THREE.Vector3(1, 0, 0).transformDirection(this.camera.matrixWorld).setY(0).normalize();
    return c.addScaledVector(r, 0.2).setY(c.y - 0.8);
  }

  /** PC: Q — 서랍에서 꺼내기 / 허리에서 뽑기 / 허리에 차기 */
  pcToggle(handsFree) {
    if (!this.obj) return;
    if (this.where === 'hand') { this.holster(); return; }
    if (!handsFree) { this.say('손에 든 것을 먼저 내려놓으세요', 'bad'); return; }
    if (this.where === 'drawer') {
      if (!this.nearDrawer(this.feet().setY(this.feet().y + 1))) { this.say('호신용 권총은 카운터 밑 서랍에 있다', 'bad'); return; }
      this.say(`카운터 밑에서 호신용 권총을 꺼냈다 · ${this.ammo}발 · Q 로 허리에 차기`, 'good');
    }
    this.draw(null);
  }
  /** VR: 그립 — 서랍이나 허리 가까이면 쥔다 */
  vrGrab(hand, at) {
    if (!this.obj || this.where === 'hand') return false;
    if (this.where === 'drawer' && at.distanceTo(DRAWER) < 0.75) { this.say(`호신용 권총 · ${this.ammo}발 · 놓으면 허리에 찬다`, 'good'); this.draw(hand); return true; }
    if (this.where === 'hip' && at.distanceTo(this.hipAt()) < 0.38) { this.draw(hand); return true; }
    return false;
  }
  vrRelease(hand) { if (this.hand === hand) { this.holster(); return true; } return false; }
  draw(hand) {
    this.where = 'hand';
    this.hand = hand;
    this.obj.visible = true;
    if (hand) {                                      // 모델은 총열이 -X, 손잡이가 +X → 총열이 손 앞쪽(-Z), 컨트롤러 쥔 각도만큼 GUNPLAY.pitch 숙임
      hand.grip.add(this.obj);
      poseInHand(this.obj);                          // 보관함 총과 같은 쥐는 법 (손잡이가 주먹 안)
    }
    else { this.obj.scale.setScalar(0.8); this.camera.add(this.obj); this.obj.position.set(0.19, -0.27, -0.68); this.obj.rotation.set(0, -Math.PI / 2 + 0.06, 0); }
    sound('pick');
  }
  holster(quiet) {
    if (!this.obj) return;
    if (this.where === 'hand' && !quiet) { sound('pick'); this.say('권총을 허리에 찼다'); }
    if (this.where === 'hand') this.where = 'hip';
    this.hand = null;
    this.scene.add(this.obj);
    this.obj.visible = false;
  }

  /** 지금 겨누는 광선 (PC = 조준점, VR = 총열 방향). 총을 안 들었으면 null */
  aim() {
    const gun = this.heldGun();
    if (!gun) return null;
    if (!this.xr()) {
      const o = this.camera.getWorldPosition(new THREE.Vector3()), d = this.camera.getWorldDirection(new THREE.Vector3());
      return new THREE.Ray(o, d);
    }
    const o = gun.obj.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(-1, 0, 0).transformDirection(gun.obj.matrixWorld);
    return new THREE.Ray(o, d);
  }
  /** 들고 있는 총: { obj, hand, sidearm } */
  heldGun(hand) {
    if (this.drawn && (!hand || this.hand === hand)) return { obj: this.obj, hand: this.hand, sidearm: true };
    if (!this.xr()) { const h = this.pcHeld(); return h?.userData.kind === 'gun' && !hand ? { obj: h, hand: null } : null; }
    for (const h of this.hands) if ((!hand || h === hand) && h.held?.userData.kind === 'gun') return { obj: h.held, hand: h };
    return null;
  }
  aimingAt(point, radius = 0.5) {
    const r = this.aim();
    if (!r) return false;
    const to = point.clone().sub(r.origin);
    return to.dot(r.direction) > 0 && r.distanceToPoint(point) < radius;
  }

  /** 쏘기 (PC 클릭, VR 방아쇠) */
  fire(hand) {
    const gun = this.heldGun(hand);
    if (!gun) return false;
    if (gun.sidearm) {
      if (this.ammo <= 0) { sound('snap'); this.say('찰칵 — 총알이 없다 · 비밀 작업대에서 채우기', 'bad'); return true; }
      this.ammo--;
    } else {
      gun.obj.userData.ammo ??= 6;
      if (gun.obj.userData.ammo <= 0) { sound('snap'); this.say('찰칵 — 빈 총이다', 'bad'); return true; }
      gun.obj.userData.ammo--;
      if (!gun.obj.userData.fired) this.say('쏜 흔적이 남았다 · 이 총은 이제 못 판다', 'bad');
      gun.obj.userData.fired = true;
    }
    sound('shot');
    if (gun.hand) this.buzz(gun.hand, 1, 120);
    const r = this.aim();
    this.light.position.copy(gun.obj.getWorldPosition(new THREE.Vector3()).addScaledVector(r.direction, 0.25));
    this.light.intensity = 6;
    this.kick = 1;
    this.kicked = gun.obj;
    this.onShot(r);
    return true;
  }

  /** 서랍 고리를 보일 때인가 (서랍에 있고 가까이 섰을 때) */
  drawerCue() { return this.where === 'drawer' && this.nearDrawer(this.feet().setY(this.feet().y + 1)); }
  tick(dt) {
    this.ring.visible = this.drawerCue();
    if (this.ring.visible) this.ring.material.opacity = 0.55 + 0.4 * Math.sin(performance.now() / 260);
    if (!this.obj) return;
    if (this.light.intensity > 0) this.light.intensity = Math.max(0, this.light.intensity - dt * 60);
    if (this.kick > 0 && this.kicked) {               // 반동: 총구가 튀었다 돌아온다
      const k = this.kick;
      this.kick = Math.max(0, k - dt * 6);
      this.kicked.rotation.z = -0.35 * Math.sin(k * Math.PI);   // 총열이 -X 라 z 를 빼야 총구가 위로
    }
    // 비밀 작업대 앞에서 권총을 들고 있으면 총알을 채운다
    if (this.drawn && this.ammo < GUNPLAY.ammo && this.bench.near(this.feet().setY(this.feet().y + 1))) {
      if (this.game.money >= GUNPLAY.refill) { this.game.money -= GUNPLAY.refill; this.ammo = GUNPLAY.ammo; sound('snap'); this.say(`총알을 채웠다 · ${won(GUNPLAY.refill)}`, 'good'); }
      else if (!this.broke) { this.broke = true; this.say(`총알 살 돈이 없다 · ${won(GUNPLAY.refill)}`, 'bad'); }
    } else this.broke = false;
  }
}
