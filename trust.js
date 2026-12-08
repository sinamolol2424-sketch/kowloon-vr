// 이웃 신뢰도 창 (팀 Figma 「버추얼콘텐츠디자인 › 신뢰도 UI」, 12/9)
// 그냥 떠 있지 않고 누를 때만: PC B 키, VR 오른손 A (급습 중 A 는 경찰 매수). 다시 누르면 닫힘.
// 2줄 × 3칸: 얼굴 동그라미 · 이름 · 점 셋 · 퍼센트. 60 이상(도주 루트 열림) 청록, 20 미만 빨강, 그 밖 흰색.
// 얼굴은 Figma 프레임에서 뽑은 assets/ui/faces.webp (96px 6칸: junk food dealer clinic gamble resident) + 조직 face_org.webp (12/9 팀 Figma '조직' 칸).
import * as THREE from 'three';
import { makePanel, figText, FIG } from './ui.js';

export const TRUST = {
  // Figma 순서: 왼쪽 위→아래, 오른쪽 위→아래. 여섯째 칸(Figma '의뢰인')은 웹에 신뢰도가 없어 조직 신뢰도를 둔다
  slots: [
    { id: 'dealer', name: '마약상' }, { id: 'clinic', name: '불법 의료인' },
    { id: 'food', name: '음식점 아주머니' }, { id: 'junk', name: '고물상' },
    { id: 'gamble', name: '도박장 주인' }, { id: 'org', name: '조직' },
  ],
  faces: ['junk', 'food', 'dealer', 'clinic', 'gamble', 'resident'],
  open: 60, low: 20,
  w: 1536, h: 669,                 // Figma 판 크기 (px)
};

export class TrustPanel {
  /** env: { camera, repair, game, vr() } */
  constructor(env) {
    this.env = env;                      // repair·game 은 나중에 생기므로 그때그때 읽는다
    this.camera = env.camera; this.vr = env.vr;
    this.mesh = makePanel(1, TRUST.h / TRUST.w, TRUST.w);
    this.mesh.material.depthTest = false;
    this.mesh.renderOrder = 999;
    this.mesh.visible = false;
    this.camera.add(this.mesh);
    this.faces = new Image();
    this.faces.onload = () => { this.key = ''; };
    this.faces.src = 'assets/ui/faces.webp';
    this.org = new Image();
    this.org.onload = () => { this.key = ''; };
    this.org.src = 'assets/ui/face_org.webp';
  }
  get open() { return this.mesh.visible; }
  toggle(on = !this.mesh.visible) { this.mesh.visible = on; this.key = ''; }
  close() { if (this.mesh.visible) this.toggle(false); }
  values() {
    const t = this.env.repair?.trust ?? {}, game = this.env.game;
    return TRUST.slots.map(s => Math.round(s.id === 'org' ? game?.trust ?? 0 : t[s.id] ?? 0));
  }
  tick() {
    if (!this.mesh.visible) return;
    const vr = this.vr();
    // 크기: PC 는 화면 폭 80%(세로도 80% 안), VR 은 눈앞 1.3 m 에 1.45 m 폭 (아래 작은 글씨도 1° 넘게)
    const dist = vr ? 1.3 : 1, viewH = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * dist;
    this.mesh.position.set(0, vr ? -0.05 : 0, -dist);
    this.mesh.scale.setScalar(vr ? 1.45 : Math.min(viewH * this.camera.aspect * 0.8, viewH * 0.8 * TRUST.w / TRUST.h));
    const vals = this.values(), key = vals.join(',') + vr + this.faces.complete + this.org.complete;
    if (key === this.key) return;
    this.key = key;
    this.mesh.userData.paint(['trust', key], (c, W, H) => this.draw(c, W, H, vals, vr));
  }
  draw(c, W, H, vals, vr) {
    c.fillStyle = 'rgba(19,19,19,.97)'; c.fillRect(0, 0, W, H);
    figText(c, '신뢰도', W / 2, 93, 50, { bold: true });
    c.strokeStyle = 'rgba(217,217,217,.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(W / 2, 144); c.lineTo(W / 2, 622); c.stroke();
    const col = v => v >= TRUST.open ? FIG.cyan : v < TRUST.low ? FIG.red : FIG.text;
    TRUST.slots.forEach((s, i) => {
      const right = i % 2, row = Math.floor(i / 2), x0 = right ? 783 : 0, cy = 256 + row * 136, v = vals[i], color = col(v);
      // 얼굴 (동그라미)
      const fx = x0 + 100, r = 34.5;
      c.save(); c.beginPath(); c.arc(fx, cy, r, 0, Math.PI * 2); c.fillStyle = '#d9d9d9'; c.fill(); c.clip();
      const fi = TRUST.faces.indexOf(s.id);
      if (fi >= 0 && this.faces.complete && this.faces.naturalWidth) c.drawImage(this.faces, fi * 96, 0, 96, 96, fx - r, cy - r, r * 2, r * 2);
      else if (s.id === 'org' && this.org.complete && this.org.naturalWidth) c.drawImage(this.org, fx - r, cy - r, r * 2, r * 2);
      else if (s.id === 'org') { c.fillStyle = FIG.red; c.fillRect(fx - r, cy - r, r * 2, r * 2); figText(c, '組', fx, cy + 2, 40, { face: 'seal', color: '#fff' }); }
      c.restore();
      figText(c, s.name, x0 + 163, cy + 2, 38.7, { bold: true, align: 'left', color, max: 340 });
      // 점 셋 (작은 것 → 큰 것)
      c.fillStyle = v >= TRUST.open || v < TRUST.low ? color : '#d9d9d9';
      for (const [dx, rr] of [[522, 2], [541.5, 3.5], [565, 5]]) { c.beginPath(); c.arc(x0 + dx, cy, rr, 0, Math.PI * 2); c.fill(); }
      figText(c, `${v}%`, x0 + 606, cy + 2, 38.7, { bold: true, align: 'left', color });
    });
    figText(c, vr ? 'A 나가기' : 'B 나가기', 1424, 623, 26, { align: 'left', color: FIG.dim });
    figText(c, `${TRUST.open}% 이상인 이웃은 급습 때 도와준다`, 192, 623, 26, { align: 'left', color: FIG.dim });
  }
}
