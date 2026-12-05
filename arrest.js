// 경찰에게 붙잡혔을 때: 3.5초 동안 버둥거려 뿌리칠 기회(한 판에 한 번) → 수갑 → 플래시 → 다음 날 신문
import * as THREE from 'three';
import { sound } from './ui.js';

export const ARREST = { struggle: 3.5, presses: 12, cuff: 1.4 };
const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const SERIF = '"Nanum Myeongjo", "AppleMyungjo", "Batang", serif';

export class Arrest {
  /** env: { camera, game, police, repair, say, buzz, onFree(), end(text) } */
  constructor(env) {
    Object.assign(this, env);
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1200; this.canvas.height = 900;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.board = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, fog: false, depthTest: false }));
    this.board.position.set(0, -0.02, -1.45);
    this.board.renderOrder = 998;
    this.board.visible = false;
    this.camera.add(this.board);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, fog: false }));
    this.flash.renderOrder = 1000;
    this.camera.add(this.flash);
    this.reset();
  }
  reset() { this.state = null; this.used = false; this.board.visible = false; this.flash.material.opacity = 0; }
  get active() { return !!this.state && this.state !== 'paper'; }
  get paper() { return this.state === 'paper'; }

  /** 경찰이 붙잡았을 때 (police.setOver('체포', …) 대신) */
  catch(text) {
    if (this.state) return;
    this.text = text;
    sound('bump');
    this.buzz(1, 300);
    for (const c of this.police.cops) c.pause = Math.max(c.pause ?? 0, 6);
    if (this.used) { this.cuff(); return; }
    this.state = 'struggle';
    this.t = 0;
    this.n = 0;
    this.board.visible = true;
  }
  /** 버둥거리기: E·클릭·그립·방아쇠 연타 */
  press() {
    if (this.state !== 'struggle') return;
    this.n++;
    sound('pick');
    this.buzz(0.6, 50);
    if (this.n < ARREST.presses) return;
    this.used = true;
    this.state = null;
    this.board.visible = false;
    sound('good');
    this.onFree();
  }
  cuff() {
    this.state = 'cuff';
    this.t = 0;
    this.board.visible = false;
    for (let i = 0; i < 3; i++) setTimeout(() => sound('snap'), i * 140);   // 철컥철컥
    this.say('철컥 — 수갑이 채워졌다', 'bad');
  }
  tick(dt) {
    if (!this.state) return;
    this.t += dt;
    if (this.state === 'struggle') {
      this.drawStruggle();
      if (this.t >= ARREST.struggle) this.cuff();
    } else if (this.state === 'cuff' && this.t >= ARREST.cuff) {
      this.state = 'paper';
      this.t = 0;
      this.flash.material.opacity = 1;          // 범인 사진 플래시
      sound('snap');
      this.drawPaper();
      this.board.visible = true;
      this.end(this.text);
    }
    if (this.flash.material.opacity > 0) this.flash.material.opacity = Math.max(0, this.flash.material.opacity - dt * 1.6);
  }

  drawStruggle() {
    const c = this.canvas.getContext('2d'), W = 1200, H = 900, k = Math.min(1, this.n / ARREST.presses), left = Math.max(0, ARREST.struggle - this.t);
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(60,8,4,.78)'; c.fillRect(0, 250, W, 400);
    c.textAlign = 'center'; c.fillStyle = '#fff0e0';
    c.font = `bold 96px ${FONT}`; c.fillText('붙잡혔다!', W / 2, 360);
    c.font = `500 46px ${FONT}`; c.fillText('버둥거려라!  [E·클릭 연타 / 그립·방아쇠 연타]', W / 2, 440);
    c.fillStyle = '#3a1410'; c.fillRect(200, 500, 800, 56);
    c.fillStyle = k >= 1 ? '#9dff8a' : '#ffb84d'; c.fillRect(200, 500, 800 * k, 56);
    c.strokeStyle = '#fff0e0'; c.lineWidth = 4; c.strokeRect(200, 500, 800, 56);
    c.fillStyle = '#ffd0c0'; c.font = `bold 40px ${FONT}`; c.fillText(`${left.toFixed(1)}초`, W / 2, 610);
    this.tex.needsUpdate = true;
  }

  drawPaper() {
    const g = this.game, c = this.canvas.getContext('2d'), W = 1200, H = 900;
    const made = g.made ?? 0, sold = g.sold ?? 0, money = g.money ?? 0, sec = Math.round(g.time ?? 0);
    const headline = this.police.shots ? '구룡성채 총격전… 수리점 주인 체포' : money >= 8000 || sold >= 5 ? '구룡성채 ‘총기 왕’ 수리점 주인 검거'
      : sold >= 2 ? '라디오 수리점 뒷방서 총기 밀매… 주인 체포'
      : made >= 1 ? '수리점 지하에서 총기 조립하던 주인 덜미' : '서툰 밀매 시작하자마자… 수리점 주인 체포';
    const trust = this.repair?.trust ?? {}, ids = Object.keys(trust).sort((a, b) => trust[b] - trust[a]);
    const NAMES = { junk: '고물상 주인', food: '음식점 주인', dealer: '마약상', clinic: '불법 의료인', gamble: '도박장 주인' };
    const best = ids[0], worst = ids[ids.length - 1];
    const quote = best && trust[best] >= 60 ? [`“착실한 사람이었는데… 믿을 수가 없어요.”`, `— 이웃 ${NAMES[best]}`] : worst ? [`“밤마다 지하에서 뭘 두드리더라고.”`, `— 이웃 ${NAMES[worst]}`] : ['', ''];
    // 신문지
    c.clearRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.rotate(-0.025); c.translate(-W / 2, -H / 2);
    c.fillStyle = '#e8dfc8'; c.fillRect(30, 20, W - 60, H - 40);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(90,70,40,${Math.random() * 0.05})`; c.fillRect(30 + Math.random() * (W - 60), 20 + Math.random() * (H - 40), 2, 2); }
    c.fillStyle = '#1b1712'; c.textAlign = 'center';
    c.font = `900 92px ${SERIF}`; c.fillText('九龍日報', W / 2, 115);
    c.font = `500 26px ${FONT}`; c.fillText('구룡일보 · 1986년 12월 6일 토요일 · 제 4,812호 · 30센트', W / 2, 155);
    c.fillRect(60, 172, W - 120, 5); c.fillRect(60, 182, W - 120, 2);
    c.font = `900 58px ${FONT}`; wrap(c, headline, W / 2, 255, W - 140, 66);
    // 범인 사진 (키 재는 벽)
    const px = 70, py = 340, pw = 420, ph = 470;
    c.fillStyle = '#b9b2a0'; c.fillRect(px, py, pw, ph);
    c.strokeStyle = '#4a4438'; c.lineWidth = 2; c.font = `500 18px ${FONT}`; c.textAlign = 'left'; c.fillStyle = '#4a4438';
    for (let i = 0; i <= 10; i++) { const y = py + 30 + i * 42; c.beginPath(); c.moveTo(px, y); c.lineTo(px + pw, y); c.stroke(); c.fillText(`${200 - i * 5}`, px + 8, y - 4); }
    c.fillStyle = '#26221c';                                   // 머리·어깨 그림자
    c.beginPath(); c.ellipse(px + pw / 2, py + 175, 70, 86, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(px + 70, py + ph); c.quadraticCurveTo(px + 90, py + 270, px + pw / 2, py + 262); c.quadraticCurveTo(px + pw - 90, py + 270, px + pw - 70, py + ph); c.fill();
    c.fillStyle = '#0f0d0a'; c.fillRect(px + 95, py + 340, pw - 190, 74);
    c.fillStyle = '#f2ead6'; c.textAlign = 'center'; c.font = `bold 26px ${FONT}`; c.fillText('九龍城 警署', px + pw / 2, py + 370);
    c.font = `bold 24px ${FONT}`; c.fillText(`No. 86-${String(1000 + Math.floor(Math.random() * 9000))}`, px + pw / 2, py + 400);
    c.strokeStyle = '#1b1712'; c.lineWidth = 6; c.strokeRect(px, py, pw, ph);
    // 기사
    c.textAlign = 'left'; c.fillStyle = '#1b1712';
    const tx = 530, tw = W - tx - 80;
    c.font = `bold 32px ${FONT}`; c.fillText('경찰 “수리점은 위장이었다”', tx, 375);
    c.font = `500 27px ${FONT}`;
    let y = wrap(c, `${this.text}. 경찰에 따르면 주인은 낮에는 라디오와 선풍기를 고치고, 밤에는 지하 작업실에서 조직의 총기를 조립해 팔아 온 것으로 드러났다.`, tx, 425, tw, 38, 'left');
    c.fillRect(tx, y + 6, tw, 2);
    c.font = `bold 28px ${FONT}`;
    const rows = [['조립한 총', `${made}정`], ['판 총', `${sold}정`], ['번 돈', `HK$ ${money.toLocaleString()}`], ['버틴 시간', `${Math.floor(sec / 60)}분 ${sec % 60}초`]];
    rows.forEach(([a, b], i) => { c.fillText(a, tx, y + 50 + i * 40); c.textAlign = 'right'; c.fillText(b, tx + tw, y + 50 + i * 40); c.textAlign = 'left'; });
    y += 50 + rows.length * 40;
    if (quote[0]) { c.font = `italic 500 26px ${FONT}`; y = wrap(c, quote[0], tx, y + 10, tw, 34, 'left'); c.font = `500 22px ${FONT}`; c.fillText(quote[1], tx, y + 4); }
    c.restore();
    c.fillStyle = 'rgba(20,14,8,.85)'; c.fillRect(0, H - 70, W, 70);
    c.fillStyle = '#ffd79a'; c.textAlign = 'center'; c.font = `bold 38px ${FONT}`;
    c.fillText('[R] 또는 방아쇠 — 수리점으로 돌아가 다시 하기', W / 2, H - 22);
    this.tex.needsUpdate = true;
  }
}

function wrap(c, text, x, y, width, line, align = 'center') {
  c.textAlign = align;
  let row = '';
  for (const ch of text) {
    if (c.measureText(row + ch).width > width && row) { c.fillText(row, x, y); y += line; row = ch.trimStart(); }
    else row += ch;
  }
  if (row) { c.fillText(row, x, y); y += line; }
  return y;
}
