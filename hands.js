// 내 손: 주인공 모델(세은 「주인공 완성」)의 팔뚝+손 (Tools/web_hands.py → assets/hands.glb)
// 모델 원점 = 손목, 팔뚝은 +Y(위), 엄지는 +Z(앞), 오른손 손바닥은 +X 를 본다 (차렷 자세로 서 있던 모습 그대로).
// 손은 반쯤 쥔 주먹이라 빈손·물건 든 손 모두 이 모양 하나로 쓴다.
import * as THREE from 'three';

export const HANDS = {
  scale: 1.7,          // 모델 키 1.15 → 약 1.95 m (다른 사람들처럼 건물 1.2배에 맞춤)
  tilt: -0.5,          // VR: 팔뚝을 아래로 숙이는 각도(라디안). 컨트롤러를 쥔 손목 각도
};
// 모델 → 손 공간: 팔뚝(+Y) → 뒤(+Z, 내 쪽), 엄지(+Z) → 위(+Y), 손바닥(+X) → 몸 가운데(-X)
const BASIS = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));

/** hands.glb 를 읽어 { R, L } 원본(각각 Group)을 돌려준다. 손목 원점 기준 주먹 가운데(fist)를 함께 잰다 */
export async function loadHands(loader) {
  const g = await loader.loadAsync('assets/hands.glb');
  const out = {};
  for (const side of ['R', 'L']) {
    const mesh = g.scene.getObjectByName(`hand_${side}`);
    if (!mesh) continue;
    mesh.traverse(o => {
      if (!o.isMesh) return;
      o.material.side = THREE.DoubleSide;          // 잘린 팔꿈치 안쪽이 비어 보이지 않게
      o.frustumCulled = false;
    });
    const box = new THREE.Box3(), pos = mesh.geometry?.attributes.position ?? mesh.children[0]?.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.y < -0.012) box.expandByPoint(v); }
    mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0);
    out[side] = { mesh, fist: box.getCenter(new THREE.Vector3()) };
  }
  return out;
}

/**
 * 손 하나를 만든다. 돌려주는 Group 의 원점 = 주먹 가운데, 팔뚝은 +Z(뒤), 엄지는 위.
 * VR 컨트롤러 grip 에 붙이면 컨트롤러를 쥔 손처럼 보이고, 체포 장면에서는 카메라 앞에 둔다.
 */
export function makeHand(src, tilt = 0) {
  const holder = new THREE.Group();
  const inner = new THREE.Group();
  const m = src.mesh.clone();
  m.scale.setScalar(HANDS.scale);
  m.position.copy(src.fist).multiplyScalar(-HANDS.scale);     // 주먹 가운데가 원점에 오게
  inner.add(m);
  inner.quaternion.setFromRotationMatrix(BASIS);
  holder.add(inner);
  holder.rotation.x = tilt;
  return holder;
}
