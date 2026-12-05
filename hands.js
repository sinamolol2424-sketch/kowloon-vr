// 내 손. 뼈 있는 손 assets/hands_rig.glb (Tools/web_hands_ts.py: TurboSquid 해부학 손을 굵게 + 손가락까지 덮는 작업 장갑, 왼손만 들어 있음 → 오른손은 좌우를 뒤집어 만든다).
// 없으면 뼈 없는 assets/hands.glb (Tools/web_hands.py, 주인공 모델의 반쯤 쥔 손).
// 모델 원점 = 손목, 팔뚝은 +Y, 엄지 쪽은 +Z (두 파일 모두 같은 방향·크기).
// 뼈 있는 손은 makeHand(...).userData.pose(쥐기, 엄지, 검지) 로 손가락을 굽힌다 (0 = 쫙 편 손, 1 = 주먹).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const HANDS = {
  scale: 1.7,          // 모델 키 1.15 → 약 1.95 m (다른 사람들처럼 건물 1.2배에 맞춤)
  tilt: -0.5,          // VR: 물건·총을 쥔 손의 팔뚝 각도(라디안). 총은 컨트롤러에 붙어 있어 이 각도에 맞춰져 있다
  idleTilt: 0.35,      // VR 빈손: 팔꿈치가 손보다 아래·뒤로 (12/6: 팔이 화면 위에서 내려오던 것). 쥘수록 tilt 로
  open: 0.5,          // 빈손: 손가락을 살짝 말아 쥔 편안한 손 (12/6: 쭉 펴면 허공을 짚는 것 같음)
  fist: 0.8,           // 물건을 집었을 때
  onTrigger: 0.35,     // 총을 들었을 때 검지(방아쇠에 걸친 채)
  trigger: 0.7,        // 쏠 때 검지
  bend: { prox: 1.35, midd: 1.5, dist: 1.0 },          // 마디별 최대 굽힘(라디안)
  thumbBend: { thumb_meta: 0.35, thumb_prox: 0.6, thumb_dist: 0.7 },
  axis: 'z', sign: 1,  // 손가락 뼈가 굽는 축·방향 (미리보기에서 손바닥 쪽으로 굽는 것을 눈으로 확인)
  thumbAxis: 'z', thumbSign: 1,
  gripFix: [0, 0.045, 0.03],   // 뼈 있는 손: 쥔 주먹 구멍이 원점(총 손잡이 자리)에 오게 손을 올림
  roll: Math.PI / 2,   // 뼈 있는 손을 팔뚝 축으로 돌려 손등이 위(예전 손과 같게). 왼손은 반대 방향 — 쥔 손(물건·총)
  idleRoll: Math.PI / 2,  // 빈손일 때 팔뚝 축 회전: 0 = 엄지가 위(악수), roll = 손등이 위. 12/6 팀: 손등이 보이고 손가락이 앞·아래로 늘어진 손이 자연스러움
  gunRoll: 0.1,        // 총을 쥔 손: 엄지가 위(악수 자세)라 총 손잡이가 주먹 구멍에 세로로 들어간다 (12/6 팀: 총을 이상하게 잡음)
  gunTilt: 0.1,        // 총을 쥔 손의 팔뚝: 거의 수평 (팔꿈치가 손보다 살짝 아래)
  idleWrist: 0.35,     // 빈손: 손목을 손바닥 쪽으로 꺾어 손가락이 아래로 늘어지게(라디안). 쥘수록 0 (총·물건 자세는 그대로)
};
// 모델 → 손 공간: 팔뚝(+Y) → 뒤(+Z, 내 쪽), 엄지(+Z) → 위(+Y), 오른손 손바닥(+X) → 몸 가운데(-X)
const BASIS = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
const FINGERS = ['index', 'midd', 'ring', 'pinky'];

function firstMesh(o) { let m = null; o.traverse(c => { if (!m && c.isMesh) m = c; }); return m; }
function fistOf(root) {
  const mesh = firstMesh(root), pos = mesh.geometry.attributes.position;
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.y < -0.012) box.expandByPoint(v); }
  return box.getCenter(new THREE.Vector3());
}

/** 손 모델을 읽어 { R, L } 원본을 돌려준다. 손목 원점 기준 주먹 가운데(fist)를 함께 잰다 */
export async function loadHands(loader) {
  let g = await loader.loadAsync('assets/hands_rig.glb').catch(() => null);
  const rigged = !!g;
  if (!g) g = await loader.loadAsync('assets/hands.glb');
  const out = {};
  for (const side of ['R', 'L']) {
    const root = g.scene.getObjectByName(`hand_${side}`);
    if (!root) continue;
    root.traverse(o => {
      if (!o.isMesh) return;
      o.material.side = THREE.DoubleSide;          // 잘린 팔꿈치 안쪽이 비어 보이지 않게
      o.frustumCulled = false;
    });
    root.removeFromParent();
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
    out[side] = { mesh: root, fist: fistOf(root), side, rigged, mirror: false };
  }
  if (!out.R && out.L) out.R = { ...out.L, side: 'R', mirror: true };   // 왼손만 있으면 좌우를 뒤집어 오른손으로
  if (!out.L && out.R) out.L = { ...out.R, side: 'L', mirror: true };
  return out;
}

/**
 * 손 하나를 만든다. 돌려주는 Group 의 원점 = 주먹 가운데, 팔뚝은 +Z(뒤), 엄지는 위.
 * VR 컨트롤러 grip 에 붙이면 컨트롤러를 쥔 손처럼 보이고, 체포 장면에서는 카메라 앞에 둔다.
 * userData.pose(grip, thumb = grip, index = grip): 뼈 있는 손이면 손가락을 굽힌다
 */
export function makeHand(src, tilt = 0, idleTilt = tilt) {
  const holder = new THREE.Group();
  const inner = new THREE.Group();
  const m = src.rigged ? cloneSkinned(src.mesh) : src.mesh.clone();
  const sc = new THREE.Vector3(src.mirror ? -HANDS.scale : HANDS.scale, HANDS.scale, HANDS.scale);
  m.scale.copy(sc);
  m.position.copy(src.fist).multiply(sc).negate();          // 주먹 가운데가 원점에 오게
  const rollG = new THREE.Group();
  const rs = src.side === 'R' ? 1 : -1;
  if (src.rigged) rollG.rotation.y = rs * HANDS.roll;
  rollG.add(m);
  inner.add(rollG);
  inner.quaternion.setFromRotationMatrix(BASIS);
  if (src.rigged) inner.position.fromArray(HANDS.gripFix);
  holder.add(inner);
  holder.rotation.x = tilt;
  // 손가락 뼈 (TurboSquid 이름: index_prox … pinky_dist, thumb_meta·prox·dist)
  const joints = [];
  for (const f of FINGERS) for (const j of ['prox', 'midd', 'dist']) {
    const b = m.getObjectByName(`${f}_${j}`);
    if (b) joints.push({ b, rest: b.quaternion.clone(), max: HANDS.bend[j], index: f === 'index' });
  }
  // 손목: 손바닥 뼈(_meta)와 엄지 뿌리(thumb_trapez)를 같이 굽혀 손목을 꺾은 것처럼 (이 모델엔 손목 뼈가 따로 없음)
  const wrists = [...FINGERS.map(f => `${f}_meta`), 'thumb_trapez'].map(n => m.getObjectByName(n)).filter(Boolean).map(b => ({ b, rest: b.quaternion.clone() }));
  const thumbs = Object.keys(HANDS.thumbBend).map(n => m.getObjectByName(n)).filter(Boolean).map(b => ({ b, rest: b.quaternion.clone(), max: HANDS.thumbBend[b.name] }));
  const q = new THREE.Quaternion(), ax = new THREE.Vector3(), tx = new THREE.Vector3();
  holder.userData.grip = 0;
  holder.userData.pose = (grip = 0, th = grip, idx = grip, gun = false) => {
    holder.userData.grip = grip; holder.userData.idx = idx; holder.userData.gun = gun;
    if (src.rigged) {                                // 빈손은 손목을 악수 쪽으로 돌리고, 쥘수록 손등이 위로
      const k = THREE.MathUtils.clamp((grip - HANDS.open) / Math.max(0.01, HANDS.fist - HANDS.open), 0, 1);
      rollG.rotation.y = rs * THREE.MathUtils.lerp(HANDS.idleRoll, HANDS.roll, k);
      holder.rotation.x = THREE.MathUtils.lerp(idleTilt, tilt, k);
      if (gun) { rollG.rotation.y = rs * HANDS.gunRoll; holder.rotation.x = HANDS.gunTilt; }
    }
    ax.set(0, 0, 0)[HANDS.axis] = HANDS.sign;
    const wk = src.rigged && !gun ? 1 - THREE.MathUtils.clamp((grip - HANDS.open) / Math.max(0.01, HANDS.fist - HANDS.open), 0, 1) : 0;
    for (const w of wrists) w.b.quaternion.copy(w.rest).multiply(q.setFromAxisAngle(ax, wk * HANDS.idleWrist));
    tx.set(0, 0, 0)[HANDS.thumbAxis] = HANDS.thumbSign;
    for (const j of joints) j.b.quaternion.copy(j.rest).multiply(q.setFromAxisAngle(ax, (j.index ? idx : grip) * j.max));
    for (const j of thumbs) j.b.quaternion.copy(j.rest).multiply(q.setFromAxisAngle(tx, th * j.max));
  };
  holder.userData.rigged = joints.length > 0;
  if (holder.userData.rigged) holder.userData.pose(HANDS.open);
  return holder;
}
