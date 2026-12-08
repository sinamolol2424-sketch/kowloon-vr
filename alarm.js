// 경찰 인근 도달 경고 (팀 Figma 「버추얼콘텐츠디자인 › 경찰 인근 도달」, 12/9)
// 경찰이 가까이 오면 화면 가장자리가 빨갛게 물들고, 위쪽 빨간 띠·오른쪽 위 비스듬한 띠에 문구가 흐르며 몇 번 깜박인다.
// PC·VR 모두 카메라에 붙은 판 하나에 캔버스로 그린다 (VR 은 시야 가장자리만 물들여 멀미가 덜하게).
import * as THREE from 'three';

export const ALARM = {
  near: 7,          // 이 거리(m) 안에 경찰이 오면
  reset: 12,        // 이만큼 멀어져야 같은 경찰로 다시 뜬다
  gap: 20,          // 한 번 뜬 뒤 최소 간격(초)
  time: 3.6,        // 보이는 시간
  blinks: 3,        // 깜박임 횟수
  text: 'POLICE IN VICINITY - 경찰이 인근까지 도달했습니다',
  sub: 'Police officers have entered the building.',
};
const RED = 'rgb(255,13,0)', BAND = 'rgba(232,24,11,0.3)';

export class PoliceAlarm {
  constructor(camera) {
    this.camera = camera;
    const cv = this.canvas = document.createElement('canvas');
    cv.width = 1920; cv.height = 1080;                         // Figma 프레임 크기 그대로
    this.c = cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, fog: false, depthTest: false, depthWrite: false }));
    this.mesh.renderOrder = 995;
    this.mesh.visible = false;
    camera.add(this.mesh);
    this.t = 0; this.left = 0; this.last = -1e9; this.clock = 0;
    this.warned = new WeakSet();
  }
  show() { this.left = ALARM.time; this.t = 0; this.last = this.clock; this.mesh.visible = true; }
  hide() { this.left = 0; this.mesh.visible = false; }
  /** me = 발 위치, cops = police.cops, quiet = 급습·체포·게임 끝 등 띄우지 않을 때, vr = 헤드셋 */
  tick(dt, me, cops, quiet, vr) {
    this.clock += dt;
    if (quiet) { this.hide(); return; }
    for (const cop of cops ?? []) {
      const p = cop.pos, same = Math.abs(p.y - me.y) < 1.5, d = Math.hypot(p.x - me.x, p.z - me.z);
      if (!same || d > ALARM.reset) { this.warned.delete(cop); continue; }
      if (d < ALARM.near && !this.warned.has(cop)) { this.warned.add(cop); if (this.clock - this.last > ALARM.gap) this.show(); }
    }
    if (this.left <= 0) return;
    this.left -= dt; this.t += dt;
    if (this.left <= 0) { this.hide(); return; }
    // 크기: PC 는 화면을 꽉, VR 은 눈앞 0.6 m 에 시야보다 크게 (가장자리만 물듦)
    const dist = vr ? 0.6 : 0.3;
    const h = vr ? 1.5 : 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * dist * 1.02;
    const w = vr ? h * 16 / 9 : h * this.camera.aspect;
    this.mesh.position.set(0, 0, -dist);
    this.mesh.scale.set(w, h, 1);
    const cw = Math.round(THREE.MathUtils.clamp(1080 * w / h, 600, 2600));   // 화면 비율대로 그려 글자가 눌리지 않게
    if (this.canvas.width !== cw) { this.canvas.width = cw; this.tex.dispose(); this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.mesh.material.map = this.tex; }
    // 깜박임: 처음 blinks 번은 켜졌다 꺼졌다, 끝은 서서히 사라짐
    const on = this.t < ALARM.blinks * 0.6 ? (this.t % 0.6 < 0.4 ? 1 : 0.25) : 1;
    this.mesh.material.opacity = on * Math.min(1, this.left / 0.6);
    this.draw(this.t, vr);
  }
  draw(t, vr) {
    const c = this.c, W = this.canvas.width, H = 1080;
    c.clearRect(0, 0, W, H);
    // 가장자리 빨간 빛 (Figma: 안쪽 그림자 250 + 네 변 그라데이션 30%)
    const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(255,13,0,0)'); g.addColorStop(1, 'rgba(255,13,0,0.2)'); c.fillStyle = g; c.fillRect(rx, ry, rw, rh); };
    const e = vr ? 0.28 : 0.18;          // 12/9 팀: 너무 빨감 → 가장자리만 옅게
    edge(0, H * e, 0, 0, 0, 0, W, H * e); edge(0, H * (1 - e), 0, H, 0, H * (1 - e), W, H * e);
    edge(W * e * 0.6, 0, 0, 0, 0, 0, W * e * 0.6, H); edge(W * (1 - e * 0.6), 0, W, 0, W * (1 - e * 0.6), 0, W * e * 0.6, H);
    c.save(); c.shadowColor = RED; c.shadowBlur = 90; c.strokeStyle = 'rgba(255,13,0,0.35)'; c.lineWidth = 40; c.strokeRect(-30, -30, W + 60, H + 60); c.restore();
    // 흐르는 문구
    const marquee = (y, size, speed) => {          // 한 묶음 = 굵은 흰 문구 + 흐린 영어, 왼쪽으로 흐른다
      c.font = `400 ${size}px "Black Ops One", "Black Han Sans", Impact, sans-serif`;
      const a = c.measureText(ALARM.text).width + size * 2, b = c.measureText(ALARM.sub).width + size * 3, lw = a + b;
      for (let x = -((t * speed) % lw); x < W * 1.6; x += lw) {
        c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(ALARM.text, x, y);
        c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText(ALARM.sub, x + a, y);
      }
    };
    const k = Math.max(0.5, Math.min(1, W / 1920));   // 세로로 긴 창에서는 띠·글자를 줄임
    const top = vr ? 230 : 120, bh = 107 * k;             // Figma 는 37 — PC 는 왼쪽 위 방 이름표 아래로, VR 은 시야 안으로 내림
    c.fillStyle = BAND; c.fillRect(0, top, W, bh);
    c.save(); c.beginPath(); c.rect(0, top, W, bh); c.clip(); marquee(top + bh / 2, 42.8 * k, 160 * k); c.restore();
    // 오른쪽 위 비스듬한 띠 (Figma -30°)
    c.save(); c.translate(W - Math.min(W * 0.26, 500), top - 40 * k); c.rotate(Math.PI / 6);
    c.fillStyle = BAND; c.fillRect(-200, 0, 1400, bh);
    c.beginPath(); c.rect(-200, 0, 1400, bh); c.clip(); c.translate(-200, 0); marquee(bh / 2, 42.8 * k, 220 * k); c.restore();
    this.tex.needsUpdate = true;
  }
}
