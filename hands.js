// 내 손: 주인공 모델(세은 「주인공 완성」)의 팔뚝+손.
// 뼈 있는 손 assets/hands_rig.glb (Tools/web_hands_rig.py, Mixamo 뼈대) 를 먼저 쓰고, 없으면 뼈 없는 assets/hands.glb (Tools/web_hands.py).
// 모델 원점 = 손목, 팔뚝은 +Y, 엄지는 +Z (두 파일 모두 같은 방향·크기).
// 뼈 있는 손은 makeHand(...).userData.pose(쥐기 0~1, 엄지 0~1) 로 주먹을 쥐고 편다. 손가락이 붙은 모델이라 네 손가락은 한 줄(index)로 같이 움직인다.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const HANDS = {
  scale: 1.7,          // 모델 키 1.15 → 약 1.95 m (다른 사람들처럼 건물 1.2배에 맞춤)
  tilt: -0.5,          // VR: 팔뚝을 아래로 숙이는 각도(라디안). 컨트롤러를 쥔 손목 각도
  open: -0.35,         // 빈손일 때 손가락을 펴는 정도 (모델의 반쯤 쥔 모양 = 0)
  fist: 0.45,          // 집었을 때 더 쥐는 정도
  squeeze: 0.25,       // 총 쏠 때(방아쇠) 더 쥐는 정도
  bend: [0.9, 1.0, 0.8],   // 손가락 마디별 굽힘(라디안, pose 1 일 때)
  thumbBend: [0.25, 0.45, 0.35],
  axis: 'x',           // 손가락 뼈가 굽는 축 (Mixamo 손가락 뼈의 로컬 축, + = 손바닥 쪽으로 쥠 — 손가락 끝 점이 손바닥에 가까워지는지 재서 정함)
  thumbSign: { L: 1, R: -1 },   // 엄지는 좌우 손이 반대로 굽는다
};
// 모델 → 손 공간: 팔뚝(+Y) → 뒤(+Z, 내 쪽), 엄지(+Z) → 위(+Y), 손바닥(+X) → 몸 가운데(-X)
const BASIS = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));

function firstMesh(o) { let m = null; o.traverse(c => { if (!m && c.isMesh) m = c; }); return m; }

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
    const mesh = firstMesh(root);
    const box = new THREE.Box3(), pos = mesh.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.y < -0.012) box.expandByPoint(v); }
    root.removeFromParent();
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
    out[side] = { mesh: root, fist: box.getCenter(new THREE.Vector3()), side, rigged };
  }
  return out;
}

/**
 * 손 하나를 만든다. 돌려주는 Group 의 원점 = 주먹 가운데, 팔뚝은 +Z(뒤), 엄지는 위.
 * VR 컨트롤러 grip 에 붙이면 컨트롤러를 쥔 손처럼 보이고, 체포 장면에서는 카메라 앞에 둔다.
 * userData.pose(grip, thumb): 뼈 있는 손이면 손가락을 굽힌다 (grip −1 = 활짝 · 0 = 모델 그대로 · 1 = 꽉)
 */
export function makeHand(src, tilt = 0) {
  const holder = new THREE.Group();
  const inner = new THREE.Group();
  const m = src.rigged ? cloneSkinned(src.mesh) : src.mesh.clone();
  m.scale.setScalar(HANDS.scale);
  m.position.copy(src.fist).multiplyScalar(-HANDS.scale);     // 주먹 가운데가 원점에 오게
  inner.add(m);
  inner.quaternion.setFromRotationMatrix(BASIS);
  holder.add(inner);
  holder.rotation.x = tilt;
  const s = src.side;
  const bones = name => [1, 2, 3].map(i => m.getObjectByName(`${s}_${name}${i}`)).filter(Boolean);
  const fingers = bones('index'), thumb = bones('thumb');
  const rest = new Map([...fingers, ...thumb].map(b => [b, b.quaternion.clone()]));
  const q = new THREE.Quaternion(), ax = new THREE.Vector3();
  holder.userData.grip = 0;
  holder.userData.pose = (grip = 0, th = grip) => {
    holder.userData.grip = grip;
    ax.set(0, 0, 0)[HANDS.axis] = 1;
    fingers.forEach((b, i) => b.quaternion.copy(rest.get(b)).multiply(q.setFromAxisAngle(ax, grip * HANDS.bend[i])));
    thumb.forEach((b, i) => b.quaternion.copy(rest.get(b)).multiply(q.setFromAxisAngle(ax, th * HANDS.thumbBend[i] * (HANDS.thumbSign[s] ?? 1))));
  };
  holder.userData.rigged = fingers.length > 0;
  return holder;
}
