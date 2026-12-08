// 처음 1분: 오프닝(1984 九龍城寨 소개) · 방에 처음 들어갈 때 공간 이름표 (12/8, 교수님 피드백 "이 공간은 어떤 공간이고 여기서 뭘 할 수 있는지")
import * as THREE from 'three';
import { makePanel, figBox, figText, FIG, figFit } from './ui.js';

/** 오프닝 장면 (한 장씩, 넘기기 가능) */
export const INTRO = {
  sec: 5,
  cards: [
    { kicker: '1984 · HONG KONG', zh: '九龍城寨', title: '법이 닿지 않는 성채', sub: '축구장 네 개만 한 땅에 3만 명이 산다. 경찰도, 영국도, 중국도 손대지 않는 곳.' },
    { kicker: '7F · REPAIR SHOP', zh: '電器修理', title: '당신은 7층 작은 수리점 주인', sub: '낮에는 이웃의 라디오와 선풍기를 고친다.' },
    { kicker: 'NIGHT SHIFT', zh: '秘密委託', title: '밤에는 조직의 총을 조립한다', sub: '카운터 전화가 울리면 일이 시작된다. 들키면 끝이다.' },
    { kicker: 'TRUST', zh: '鄰居', title: '이웃의 신뢰가 도망칠 길이 된다', sub: '경찰이 들이닥칠 때 문을 열어 주는 건 당신이 도와준 사람들이다.' },
  ],
};

/** 공간 이름표: placeName() 이름 → [영어, 한 줄 설명] */
export const PLACES = {
  '7F · 수리점': ['REPAIR SHOP', '당신의 가게. 카운터 전화는 조직과 이어져 있다.'],
  '7F · 골목길': ['ALLEY', '성채를 꿰뚫는 좁은 복도. 경찰은 늘 이 길로 들어온다.'],
  '7F · 고물상': ['JUNK SHOP', '고물상 주인의 가게. 창고 깊숙이 숨을 곳이 있다.'],
  '7F · 음식점': ['NOODLE SHOP', '국수 냄새 가득한 식당. 주방 뒷문은 뒷골목으로 통한다.'],
  '7F · 진료소': ['CLINIC', '면허 없는 의사의 진료소. 지하로 내려가는 길이 있다.'],
  '7F · 주민 집': ['HOME', '여섯 식구가 사는 단칸방. 고쳐 줄 물건이 늘 있다.'],
  '7F · 마약상': ['DEN', '마약상의 은신처. 환기 통로가 밖으로 이어진다.'],
  '7F · 도박장': ['MAHJONG HALL', '마작 소리가 끊이지 않는 도박장. 지하로 빠지는 출구가 있다.'],
  '7F · 뒷골목': ['BACK ALLEY', '빨래와 물탱크 사이의 뒷골목. 사다리로 지붕에 오른다.'],
  '6F · 비밀 작업실': ['SECRET WORKSHOP', '조직의 총을 조립하는 곳. 경찰에게 들키면 끝이다.'],
  '6F · 지하 통로': ['TUNNEL', '건물 사이를 잇는 어두운 통로. 덕트는 수그려야 지난다.'],
  '6F · 진료소 지하실': ['CLINIC BASEMENT', '들것과 약품 상자가 쌓인 지하실.'],
  '6F · 도박장 지하': ['CELLAR', '술통이 쌓인 지하 창고. 성채 밖으로 나가는 출구.'],
  '뒷골목 지붕길': ['ROOFTOP', '성채 지붕 위로 난 길. 비상구로 빠져나갈 수 있다.'],
};

/** 오프닝: 눈앞을 까맣게 덮고 카드 넷을 차례로. start(끝나면 할 일), skip() = 다음 장 */
export class Intro {
  constructor(camera) {
    this.veil = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0x050403, transparent: true, opacity: 1, side: THREE.BackSide, depthTest: false }));
    this.veil.renderOrder = 1000;
    this.panel = makePanel(1.6, 0.9, 1600);
    this.panel.material.depthTest = false;
    this.panel.renderOrder = 1001;
    this.panel.position.set(0, 0, -1.25);
    this.veil.visible = this.panel.visible = false;
    camera.add(this.veil, this.panel);
    this.active = false;
    this.fit = 1;
  }
  start(done, vr) {
    this.done = done; this.vr = vr; this.i = 0; this.t = 0; this.out = 0; this.active = true;
    this.veil.visible = this.panel.visible = true;
    this.veil.material.opacity = 1;
    this.draw();
  }
  skip() { if (!this.active || this.out) return; if (this.t < 0.35) return; this.next(); }
  next() { this.i++; this.t = 0; if (this.i >= INTRO.cards.length) { this.out = 0.001; this.panel.visible = false; } else this.draw(); }
  draw() {
    const card = INTRO.cards[this.i], n = INTRO.cards.length, key = this.vr ? '[방아쇠] 넘기기' : '[클릭 · E] 넘기기';
    this.panel.userData.paint(['intro', this.i, key], (c, W, H) => {
      c.fillStyle = '#050403'; c.fillRect(0, 0, W, H);
      figBox(c, W * 0.03, H * 0.05, W * 0.94, H * 0.9, { fill: 'rgba(0,0,0,0)', line: null, lw: 4 });
      figText(c, card.zh, W * 0.5, H * 0.3, H * 0.2, { face: 'seal', color: FIG.cyan });
      figText(c, card.kicker, W * 0.5, H * 0.13, H * 0.035, { face: 'en', color: FIG.dim, spacing: 0.3 });
      figText(c, card.title, W * 0.5, H * 0.53, H * 0.085, { bold: true, max: W * 0.85 });
      c.fillStyle = FIG.red; c.fillRect(W * 0.46, H * 0.615, W * 0.08, H * 0.008);
      figFit(c, card.sub, W * 0.5, H * 0.71, H * 0.04, { color: FIG.dim, max: W * 0.82 });
      for (let k = 0; k < n; k++) { c.fillStyle = k === this.i ? FIG.cyan : FIG.track; c.fillRect(W * 0.5 - n * 22 + k * 44, H * 0.84, 34, 6); }
      figText(c, key, W * 0.94, H * 0.9, H * 0.03, { align: 'right', color: FIG.dim });
    });
  }
  tick(dt) {
    if (!this.active) return;
    this.panel.scale.setScalar(this.fit);
    if (this.out) {                                  // 끝: 검은 막이 서서히 걷힌다
      this.out += dt;
      this.veil.material.opacity = Math.max(0, 1 - this.out / 1.2);
      if (this.out >= 1.2) { this.active = false; this.veil.visible = false; this.done?.(); }
      return;
    }
    this.t += dt;
    this.panel.material.opacity = Math.min(1, this.t / 0.5);
    if (this.t > INTRO.sec) this.next();
  }
  /** 다시 시작 등으로 그만둘 때 */
  stop() { this.active = false; this.veil.visible = this.panel.visible = false; }
}

/** 방에 처음 들어가면 위쪽에 3.5초: 영어 · 이름 · 한 줄 설명 */
export class PlaceCard {
  constructor(camera) {
    this.panel = makePanel(0.62, 0.17, 900);
    this.panel.material.depthTest = false;
    this.panel.renderOrder = 995;
    this.panel.position.set(0, 0.3, -1.2);
    this.panel.visible = false;
    camera.add(this.panel);
    this.seen = new Set();
    this.left = 0;
    this.fit = 1;
  }
  /** 이름이 바뀔 때마다 부른다. 처음 가 본 곳이면 보여 준다 */
  enter(name) {
    if (!PLACES[name] || this.seen.has(name)) return;
    this.seen.add(name);
    const [en, line] = PLACES[name];
    this.panel.userData.paint(['place', name], (c, W, H) => {
      figBox(c, 2, 2, W - 4, H - 4, { glow: FIG.cyan, lw: W / 250 });
      c.fillStyle = FIG.cyan; c.fillRect(2, 2, W * 0.012, H - 4);
      figText(c, en, W * 0.06, H * 0.22, H * 0.11, { face: 'en', align: 'left', color: FIG.cyan, spacing: 0.25 });
      figText(c, name, W * 0.06, H * 0.48, H * 0.2, { bold: true, align: 'left', max: W * 0.88 });
      figFit(c, line, W * 0.06, H * 0.77, H * 0.12, { align: 'left', color: FIG.dim, max: W * 0.88 }, { shrink: 0.8, lh: 1.1 });
    });
    this.left = 3.8;
    this.panel.visible = true;
  }
  tick(dt) {
    if (!this.panel.visible) return;
    this.left -= dt;
    this.panel.scale.setScalar(this.fit);
    this.panel.material.opacity = Math.min(1, this.left / 0.6, (3.8 - this.left) / 0.3);
    if (this.left <= 0) this.panel.visible = false;
  }
  hide() { this.panel.visible = false; this.left = 0; }
}
