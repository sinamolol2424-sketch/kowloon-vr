// 하루 단위 진행 (12/9 팀 결정 「하루 목표 + 체포 시 같은 날 다시 + 벌은 남음」)
// - 하루 = 약 6분, 그날 벌어야 할 목표 금액. 시간이 다 되면 결산 신문 → 다음 날(전화가 조금씩 잦아지고 손님이 덜 기다림)
// - 목표 미달: 조직 경고 1회 · 조직 신뢰 -10
// - 급습에서 탈출: 그날은 끝, 다음 날로
// - 체포: 돈·보관함 총 압수, 이웃 신뢰 모두 -20, 조직 경고 1회, 전과 +1 → 같은 날을 경찰 '감시'부터 다시
// - 전과 3범 또는 조직 신뢰를 잃으면 끝 → 처음(1일차)부터
import { RULES } from './game.js';
import { won } from './ui.js';
import { PAPER_SIZE } from './paper.js';

export const DAYS = {
  length: 360,                                   // 하루 (초)
  firstExtra: 120,                               // 1일차는 첫 손님 튜토리얼이 있어 더 길게
  goal: d => 100000 + 80000 * (d - 1),           // 그날 목표 (₩)
  missTrust: 10,                                 // 목표 미달 때 조직 신뢰 감소
  arrestTrust: 20,                               // 체포 때 이웃 신뢰 감소
  strikes: 3,                                    // 전과 이만큼이면 끝
  // 날마다 빡빡해지는 규칙 (1일차 값에서 하루에 이만큼씩, 아래 한도까지)
  harder: { gapMin: [-3, 18], gapMax: [-4, 26], customerWait: [-8, 75] },
  date: d => `1984년 7월 ${12 + d}일`,
};

export class Days {
  /** env: { game, repair, police, vr() } */
  constructor(env) {
    this.env = env;
    this.base = Object.fromEntries(Object.keys(DAYS.harder).map(k => [k, RULES[k]]));
    this.day = 1; this.strikes = 0; this.final = false;
    this.left = Infinity; this.running = false;
    this.fixed = 0;
  }
  get goal() { return DAYS.goal(this.day); }
  get earned() { return Math.max(0, (this.env.game?.money ?? 0) - this.money0); }
  /** 하루 시작. mode: 'full' 처음부터 · 'next' 다음 날 · 'redo' 같은 날 다시. tutorial = 첫 손님 튜토리얼이 있는 첫날 */
  begin(mode = 'full', tutorial = false) {
    if (mode === 'full') { this.day = 1; this.strikes = 0; }
    if (mode === 'next') this.day++;
    this.final = false; this.ended = false;
    this.left = DAYS.length + (tutorial ? DAYS.firstExtra : 0);
    this.money0 = this.env.game?.money ?? 0;
    this.fixed = 0;
    for (const [k, [step, lim]] of Object.entries(DAYS.harder)) {
      const v = this.base[k] + step * (this.day - 1);
      RULES[k] = step < 0 ? Math.max(lim, v) : Math.min(lim, v);
    }
    this.running = true;
  }
  stop() { this.running = false; }
  /** 남은 시간이 다 됐으면 true (급습 중이면 급습이 끝날 때까지 기다림) */
  tick(dt) {
    if (!this.running || this.ended) return false;
    this.left = Math.max(0, this.left - dt);
    return this.left <= 0 && !this.env.police?.raid;
  }
  clock() { const s = Math.ceil(this.left); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  /** 상태판 한 줄 */
  line() { return `${this.day}일차 · ${won(this.earned)} / ${won(this.goal)} · ${this.clock()}${this.strikes ? ` · 전과 ${this.strikes}범` : ''}`; }

  /** 하루 끝: 목표 확인·벌, 결산 신문에 쓸 값 */
  finish() {
    const g = this.env.game, met = this.earned >= this.goal;
    this.ended = true; this.running = false;
    if (!met) { g.warnings++; g.trust = Math.max(0, g.trust - DAYS.missTrust); }
    this.final = g.warnings >= RULES.maxWarnings || g.trust <= 0;
    return { met, final: this.final };
  }
  /** 체포 순간: 전과·조직 경고. 벌(돈·보관함·이웃 신뢰)은 다시 시작할 때 */
  onArrest() {
    const g = this.env.game;
    this.running = false;
    this.strikes++;
    g.warnings++;
    this.final = this.strikes >= DAYS.strikes || g.warnings >= RULES.maxWarnings || g.trust <= 0;
  }
  /** 같은 날 다시 할 때의 벌 */
  punish() {
    const g = this.env.game, t = this.env.repair?.trust ?? {};
    g.money = 0; g.stock = [];
    for (const id of Object.keys(t)) t[id] = Math.max(0, t[id] - DAYS.arrestTrust);
  }
  /** 체포 신문 아래 띠 */
  arrestLine() {
    const key = this.env.vr?.() ? '방아쇠' : '[R]';
    if (this.final) return `전과 ${this.strikes}범 · ${this.day}일 버텼다 — ${key} 처음부터`;
    return `보석으로 풀려남 · 전과 ${this.strikes}범 — ${key} ${this.day}일차 다시 (돈·총 압수, 이웃 신뢰 -${DAYS.arrestTrust})`;
  }
  /** 다시 시작할 때 화면 아래 알림 */
  startText(mode) {
    if (mode === 'redo') return `보석으로 풀려났다 · ${this.day}일차를 다시 시작합니다 (전과 ${this.strikes}범) · 경찰이 지켜보고 있다`;
    return `${this.day}일차 · 오늘 목표 ${won(this.goal)} 벌기`;
  }

  /** 결산 신문 (2000 × (1532+130) 캔버스, 체포 신문과 같은 판) */
  drawLedger(c, { met, final }) {
    const g = this.env.game, police = this.env.police, trust = this.env.repair?.trust ?? {};
    const { w: W, h: H, bar } = PAPER_SIZE;
    const KR = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', HEAD = `"Black Han Sans", ${KR}`, SEAL = '"Noto Serif TC", "Songti TC", serif';
    const INK = '#191612';
    c.clearRect(0, 0, W, H + bar);
    // 종이 (살짝 기울어진 신문)
    c.save();
    c.translate(W / 2, H / 2); c.rotate(-0.025); c.translate(-W / 2, -H / 2);
    c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 40; c.shadowOffsetY = 16;
    c.fillStyle = '#ece4d4'; c.fillRect(150, 110, W - 300, H - 180);
    c.shadowColor = 'transparent';
    // 얼룩·바랜 가장자리
    const grd = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(120,95,60,.28)');
    c.fillStyle = grd; c.fillRect(150, 110, W - 300, H - 180);
    const L = 230, R = W - 230;
    const text = (t, x, y, size, { font = KR, weight = 600, color = INK, align = 'left', max } = {}) => {
      c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
      c.fillText(t, x, y, max);
    };
    const rule = (y, w = 3) => { c.fillStyle = INK; c.fillRect(L, y, R - L, w); };
    // 머리
    text('九龍晚報', L, 250, 92, { font: SEAL, weight: 900 });
    text('KOWLOON EVENING POST', L + 420, 240, 34, { weight: 700 });
    text(`${DAYS.date(this.day)} · 제${3126 + this.day}호`, R, 240, 32, { align: 'right', weight: 600 });
    rule(275, 6); rule(288, 2);
    // 큰 제목: 경찰 단계·판매에 따라
    const sold = g.sold ?? 0, phase = police?.phase ?? 0;
    const head = final ? ['성채 뒷골목 총기상, ', '조직의 눈 밖에 나다']
      : phase >= 2 ? ['경찰, 성채 수리점 일대', '순찰 강화… "총기 흔적 쫓는다"']
      : phase === 1 ? ['성채 골목에 사복 경찰', '"수상한 가게 지켜보는 중"']
      : sold >= 2 ? ['성채 뒷골목에', '출처 모를 총기 돈다']
      : ['성채의 하루,', '별일 없이 저물다'];
    text(head[0], L, 400, 84, { font: HEAD, weight: 400 });
    text(head[1], L, 500, 84, { font: HEAD, weight: 400 });
    // 왼쪽: 기사
    const best = Object.entries(trust).sort((a, b) => b[1] - a[1])[0];
    const NAME = { junk: '고물상 주인', food: '음식점 아주머니', dealer: '마약상', clinic: '불법 의료인', gamble: '도박장 주인' };
    const QUOTE = { junk: '그 수리점 양반, 손재주 하나는 성채 제일이지.', food: '고장 난 거 맡기면 그날 바로 고쳐 줘. 고마운 사람이야.',
      dealer: '조용한 사람이 좋아. 쓸데없는 걸 안 묻거든.', clinic: '우리 기계도 몇 번 살려 줬지요.', gamble: '돈 냄새 나는 사람이야. 나쁘지 않아.' };
    const body = [
      `${DAYS.date(this.day)}, 구룡성채 골목은 오늘도 붐볐다.`,
      phase >= 1 ? '경찰은 최근 성채 안에서 불법 총기가 돈다는' : '골목 상인들은 저마다 하루 장사를 마쳤다.',
      phase >= 1 ? '제보를 받고 수리점들을 살피고 있다고 밝혔다.' : '라디오 수리점에도 손님이 끊이지 않았다.',
      best && best[1] >= 40 ? `${NAME[best[0]]}은 “${QUOTE[best[0]]}”` : '한 주민은 “요즘 골목이 뒤숭숭하다”고 말했다.',
      best && best[1] >= 40 ? '라고 말했다.' : '',
    ].filter(Boolean);
    body.forEach((t, i) => text(t, L, 610 + i * 52, 34, { weight: 500, max: 900 }));
    // 오른쪽: 오늘의 장부
    const bx = 1180, by = 560, bw = R - bx, bh = 770;
    c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(bx, by, bw, bh);
    text('오늘의 장부', bx + bw / 2, by + 70, 46, { font: HEAD, weight: 400, align: 'center' });
    c.fillRect(bx + 40, by + 95, bw - 80, 2);
    const avg = Object.values(trust).length ? Math.round(Object.values(trust).reduce((a, b) => a + b, 0) / Object.values(trust).length) : 0;
    const rows = [['번 돈', won(this.earned)], ['조립한 총', `${g.made ?? 0}정`], ['판 총', `${sold}정`], ['고친 물건', `${this.fixed}건`],
      ['조직 신뢰', `${g.trust} · 경고 ${g.warnings}/${RULES.maxWarnings}`], ['이웃 신뢰(평균)', `${avg}%`], ['경찰', police?.name ?? '평시']];
    rows.forEach(([k, v], i) => { const y = by + 160 + i * 62; text(k, bx + 50, y, 34, { weight: 500 }); text(v, bx + bw - 50, y, 36, { weight: 700, align: 'right' }); });
    // 목표 도장
    const sy = by + bh - 90;
    text(`목표 ${won(this.goal)}`, bx + 50, sy + 12, 34, { weight: 600 });
    c.save(); c.translate(bx + bw - 150, sy); c.rotate(-0.18);
    c.strokeStyle = met ? '#1d6b6b' : '#c8281e'; c.fillStyle = c.strokeStyle; c.lineWidth = 7;
    c.strokeRect(-115, -50, 230, 100);
    c.font = `400 60px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(met ? '달성' : '미달', 0, 4);
    c.restore();
    // 왼쪽 아래: 수리점 광고 (빈 칸 채움)
    const ax = L, ay = 930, aw = 880, ah = 230;
    c.lineWidth = 3; c.strokeRect(ax, ay, aw, ah); c.strokeRect(ax + 10, ay + 10, aw - 20, ah - 20);
    text('電器修理', ax + 40, ay + 110, 72, { font: SEAL, weight: 900 });
    text('라디오 · 선풍기 · 전화기 · 텔레비전', ax + 380, ay + 92, 30, { weight: 700 });
    text('무엇이든 그날 고쳐 드립니다', ax + 380, ay + 140, 30, { weight: 500 });
    text('구룡성채 7층 수리점', ax + 380, ay + 188, 26, { weight: 500, color: '#4a4339' });
    if (!met) text(`조직 경고 +1 · 조직 신뢰 -${DAYS.missTrust}`, L, 1240, 34, { weight: 700, color: '#a3241b' });
    // 내일 예고
    if (!final) text(`내일(${this.day + 1}일차) 목표 ${won(DAYS.goal(this.day + 1))} · 전화가 더 자주 울린다`, L, 1300, 32, { weight: 600, color: '#4a4339' });
    c.restore();
    // 아래 안내 띠 (신문 밖, 체포 신문과 같은 모양)
    const key = this.env.vr?.() ? '방아쇠' : '[R] 키 또는 클릭';
    c.fillStyle = 'rgba(12,11,10,.92)'; c.fillRect(W * 0.12, H + 12, W * 0.76, bar - 24);
    c.fillStyle = final ? '#ff0d00' : '#28f1f1'; c.fillRect(W * 0.12, H + 12, 14, bar - 24);
    c.fillStyle = '#f1ebdf'; c.textAlign = 'center'; c.font = `700 52px ${KR}`;
    c.fillText(final ? `조직이 등을 돌렸다 · ${this.day}일 버텼다 — ${key} 처음부터` : `${key} — ${this.day + 1}일차 시작`, W / 2, H + bar / 2 + 18, W * 0.72);
  }
}
