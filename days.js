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

/** Figma 화면 좌표(2156 폭) → 신문 캔버스. 배경 신문 더미가 Figma (77..2066, 51..1522) ↔ 캔버스 (75..1913, 49..1343) */
export const SETTLE_FIT = { x: 75 - 77 * (1838 / 1989), y: 49 - 51 * (1294 / 1471), sx: 1838 / 1989, sy: 1294 / 1471 };
const hasBatchim = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0; };

export class Days {
  /** env: { game, repair, police, vr() } */
  constructor(env) {
    this.env = env;
    this.base = Object.fromEntries(Object.keys(DAYS.harder).map(k => [k, RULES[k]]));
    this.day = 1; this.strikes = 0; this.final = false;
    this.left = Infinity; this.running = false;
    this.fixed = 0;
    this.bg = new Image(); this.bg.src = 'assets/paper/settle_bg.webp';   // 팀 Figma 결산 신문 배경(신문 더미)
  }
  get goal() { return DAYS.goal(this.day); }
  get earned() { return Math.max(0, (this.env.game?.money ?? 0) - this.money0); }
  /** 하루 시작. mode: 'full' 처음부터 · 'next' 다음 날 · 'redo' 같은 날 다시. tutorial = 첫 손님 튜토리얼이 있는 첫날 */
  begin(mode = 'full', tutorial = false) {
    if (mode === 'full') { this.day = 1; this.strikes = 0; }
    if (mode === 'next') this.day++;
    this.final = false; this.ended = false;
    this.left = DAYS.length + (tutorial ? DAYS.firstExtra : 0);
    if (mode === 'next') this.prevEarned = this.earned; else if (mode === 'full') this.prevEarned = 0;
    this.money0 = this.env.game?.money ?? 0;
    this.fixed = 0;
    if (this.env.game) this.env.game.income = {};                  // 결산 신문 收支明細
    this.trust0 = { ...(this.env.repair?.trust ?? {}) };
    const p = this.env.police; this.heat0 = p ? Math.round(Math.min(1, (p.phase * 60 + (p.suspicion ?? 0)) / 180) * 100) : 0;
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
  finish(escaped = false) {
    const g = this.env.game, met = this.earned >= this.goal;
    this.ended = true; this.running = false;
    if (!met && !escaped) { g.warnings++; g.trust = Math.max(0, g.trust - DAYS.missTrust); }   // 급습에서 도망친 날은 목표 벌 없음
    this.final = g.warnings >= RULES.maxWarnings || g.trust <= 0;
    return { met, final: this.final, escaped };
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

  /** 결산 신문 — 팀 Figma 「하루 결산 신문 UI」 (2000 × (1532+130) 캔버스, 체포 신문과 같은 판).
   *  좌표는 Figma 화면(2156 폭)에서 잰 값 → 배경 settle_bg.webp 에 맞춰 늘림(FIT) */
  drawLedger(c, { met, final, escaped }) {
    const g = this.env.game, police = this.env.police, trust = this.env.repair?.trust ?? {};
    const { w: W, h: H, bar } = PAPER_SIZE;
    const KR = '"KowloonPaper", "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    const SEAL = '"Noto Serif TC", "Songti TC", serif', MY = '"Noto Serif KR", "AppleMyungjo", "Nanum Myeongjo", serif';
    const INK = '#141210', GREY = '#3d3a36', RED = '#ff0d00', CYAN = '#28f1f1';
    c.clearRect(0, 0, W, H + bar);
    c.save();
    if (this.bg.complete && this.bg.naturalWidth) c.drawImage(this.bg, 0, 0, W, H);
    else { c.fillStyle = '#ece4d4'; c.fillRect(75, 49, 1838, 1294); }
    const F = SETTLE_FIT; c.translate(F.x, F.y); c.scale(F.sx, F.sy);
    const text = (t, x, y, size, { font = KR, weight = 600, color = INK, align = 'left', max, gap = 0 } = {}) => {
      c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
      if ('letterSpacing' in c) c.letterSpacing = `${gap}px`;
      c.fillText(t, x, y, max);
      if ('letterSpacing' in c) c.letterSpacing = '0px';
      return c.measureText(t).width + gap * t.length;
    };
    const line = (x0, y0, x1, y1, w = 2, color = INK) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
    const tri = (x, y, up, color) => { c.fillStyle = color; c.beginPath(); if (up) { c.moveTo(x, y); c.lineTo(x + 28, y); c.lineTo(x + 14, y - 24); } else { c.moveTo(x, y - 24); c.lineTo(x + 28, y - 24); c.lineTo(x + 14, y); } c.fill(); };
    const num = n => n.toLocaleString('en-US');
    // 오늘 숫자
    const earned = this.earned, sold = g.sold ?? 0, phase = police?.phase ?? 0;
    const ids = Object.keys(trust), avg = o => ids.length ? Math.round(ids.reduce((a, id) => a + (o[id] ?? 0), 0) / ids.length) : 0;
    const tNow = avg(trust), tDiff = tNow - avg(this.trust0 ?? {});
    const heat = () => Math.round(Math.min(1, ((police?.phase ?? 0) * 60 + (police?.suspicion ?? 0)) / 180) * 100);
    const pNow = heat(), pDiff = pNow - (this.heat0 ?? 0);
    const NAME = { junk: '고물상 주인', food: '음식점 아주머니', dealer: '마약상', clinic: '불법 의료인', gamble: '도박장 주인' };
    const moved = ids.map(id => [id, (trust[id] ?? 0) - (this.trust0?.[id] ?? 0)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    const wa = w => w + (hasBatchim(w) ? '과' : '와');
    // 제목: 오늘 있었던 일에 따라 (한자는 index.html Noto Serif TC text= 에 있어야 함)
    const H1 = final ? ['幫會翻臉', '城寨風聲鶴唳', '조직이 등을 돌렸다 ····성채에 찬바람이 분다']
      : escaped ? ['差館圍捕撲空', '修理舖老闆脫險', '경찰 급습 허탕 ····수리점 주인은 성채 속으로 사라졌다']
      : phase >= 2 ? ['差館加派人手', '巡查修理舖', '경찰, 수리점 일대 순찰 강화 ····“총기 흔적 쫓는다”']
      : phase === 1 ? ['便衣探員現身', '城寨小巷', '성채 골목에 사복 경찰 ····수상한 가게를 지켜본다']
      : sold >= 2 ? ['來歷不明槍械', '流入城寨', '출처 모를 총기가 ····성채 뒷골목에 돈다']
      : tDiff > 0 ? ['街坊守望相助', '城寨一片太平', '이웃끼리 서로 돌봐 ····구룡성채는 오늘도 조용']
      : ['城寨一日', '平安無事', '성채의 하루 ····별일 없이 저물다'];
    // 머리
    const d = new Date(1984, 6, 12 + this.day), WD = '日一二三四五六';
    text('九龍晚報 KOWLOON EVENING POST', 265, 388, 32, { font: SEAL, weight: 900 });
    text(`1984年 7月 ${d.getDate()}日 星期${WD[d.getDay()]} · 第${3125 + this.day}號`, 1862, 382, 31, { font: SEAL, weight: 900, align: 'right' });
    line(263, 396, 1878, 396, 2.5); line(263, 401, 1878, 401, 1);
    c.font = `900 30px ${SEAL}`; const tag = `第${this.day}日 結算`, tw = c.measureText(tag).width;
    c.fillStyle = '#97140d'; c.fillRect(263, 430, tw + 34, 40);
    text(tag, 280, 461, 30, { font: SEAL, weight: 900, color: '#fff' });
    text(`${H1[0]} ${H1[1]}`, 262, 574, 96, { font: SEAL, weight: 900, max: 1610 });
    text(H1[2], 268, 622, 31, { font: MY, weight: 700, gap: 5, max: 1600 });
    line(265, 661, 1878, 661, 2);
    // 本日結算 + 세 칸
    const w1 = (c.font = `900 34px ${SEAL}`, c.measureText('本日結算  ').width), w2 = (c.font = `600 22px ${MY}`, c.measureText('오늘의 결산').width);
    const cx0 = 1078 - (w1 + w2) / 2;
    text('本日結算', cx0, 718, 34, { font: SEAL, weight: 900 }); text('오늘의 결산', cx0 + w1, 716, 22, { font: MY, weight: 600 });
    c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(271, 757, 1611, 304); line(808, 757, 808, 1061, 2.5); line(1346, 757, 1346, 1061, 2.5);
    const box = (bx, han, ko, big, small, diff, good, note, noteColor) => {
      const hw = text(han, bx + 33, 826, 37, { font: SEAL, weight: 900 });
      text(ko, bx + 33 + hw + 18, 820, 22, { font: MY, weight: 600 });
      let x = bx + 33;
      if (small === '₩') { x += text('₩', x, 934, 34, { weight: 700 }) + 14; }
      x += text(big, x, 936, 92, { weight: 700 });
      if (small && small !== '₩') text(small, x + 20, 936, 44, { weight: 700 });
      const up = diff >= 0, col = up === good ? CYAN : RED;
      if (diff !== null) { tri(bx + 35, 1002, up, col); text(num(Math.abs(diff)), bx + 76, 1002, 26, { weight: 500, color: good === up ? INK : RED }); }
      if (note) text(note, bx + 30, 1038, 22, { font: MY, weight: 600, color: noteColor ?? GREY, max: 470 });
    };
    const yest = this.prevEarned ?? 0;
    box(271, '今日收入', '번 돈', num(earned), '₩', earned - yest, true,
      met ? `목표 ${won(this.goal)} 달성` : escaped ? `목표 ${won(this.goal)} 미달 · 도주한 날이라 벌 없음` : `목표 ${won(this.goal)} 미달 · 조직 경고 +1`, met || escaped ? GREY : RED);
    box(808, '街坊信任', '이웃 신뢰', `${tNow} /`, '100', tDiff, true,
      moved && moved[1] > 0 ? `${wa(NAME[moved[0]])} 가까워짐` : moved && moved[1] < 0 ? `${wa(NAME[moved[0]])} 멀어짐` : '');
    box(1346, '差館注意', '경찰 의심도', `${pNow} /`, '100', pDiff, false, '');
    if (phase >= 1) {                                        // 경찰 도장
      c.save(); c.translate(1752, 988); c.rotate(-0.21);
      c.strokeStyle = RED; c.lineWidth = 4; c.strokeRect(-102, -32, 204, 64);
      text(phase >= 2 ? '警戒 · 경계' : '留意 · 주의', 0, 13, 34, { font: SEAL, weight: 900, color: RED, align: 'center' });
      c.restore();
    }
    // 왼쪽 기사
    text(H1[0], 275, 1124, 39, { font: SEAL, weight: 900, gap: 4 });
    const body = [
      `${this.day}일째 밤, 7층 골목 수리점은 오늘 ${won(earned).replace(/\s/g, '')}을 벌었다.`,
      tDiff > 0 ? `이웃들의 발길이 잦아지며 신뢰가 ${tDiff} 올랐다.` : tDiff < 0 ? `이웃들의 발길이 뜸해지며 신뢰가 ${-tDiff} 떨어졌다.` : '이웃들은 별말 없이 제 할 일을 했다.',
      escaped ? '경찰이 수리점을 덮쳤지만, 주인은 이미 골목 뒤로 빠져나간 뒤였다.' : phase >= 2 ? '경찰이 수리점 앞을 몇 번이고 서성였다는 이야기가 돈다.' : phase === 1 ? '순찰 경관이 평소보다 자주 계단을 오르내렸다는 이야기가 돈다.'
        : pDiff > 0 ? '골목 어귀에서 낯선 사람이 가게를 기웃거렸다고 한다.' : '오늘 밤 골목은 조용했다.',
    ];
    body.forEach((t, i) => text(t, 268, 1170 + i * 35, 25, { font: MY, weight: 600, color: GREY, gap: 6, max: 960 }));
    text('-本報記者 九龍城報道-', 1215, 1302, 23, { font: SEAL, weight: 900, color: GREY, align: 'right', gap: 3 });
    line(1272, 1105, 1272, 1405, 1.5);
    // 오른쪽 收支明細
    const hw = text('收支明細', 1302, 1122, 37, { font: SEAL, weight: 900, gap: 4 });
    text('수입 내역', 1302 + hw + 18, 1116, 22, { font: MY, weight: 600 });
    line(1310, 1150, 1885, 1150, 2.5);
    const inc = Object.entries(g.income ?? {}).sort((a, b) => b[1].sum - a[1].sum);
    const gotSum = inc.reduce((a, [, r]) => a + r.sum, 0), spent = Math.max(0, gotSum - earned);
    const slots = spent ? 2 : 3;
    let rows = inc.slice(0, slots).map(([k, r]) => [r.n > 1 ? `${k} ×${r.n}` : k, won(r.sum)]);
    if (inc.length > slots) { const rest = inc.slice(slots - 1); rows = rows.slice(0, slots - 1); rows.push([`기타 ${rest.reduce((a, [, r]) => a + r.n, 0)}건`, won(rest.reduce((a, [, r]) => a + r.sum, 0))]); }
    if (spent) rows.push(['쓴 돈 (총알·뇌물 등)', '−' + won(spent)]);
    if (!rows.length) rows.push(['수입 없음', won(0)]);
    rows.forEach(([k, v], i) => {
      const y = 1202 + i * 63;
      text(k, 1312, y, 26, { weight: 400, max: 360 }); text(v.replace(/\s/g, ''), 1876, y, 26, { weight: 400, align: 'right' });
      line(1310, y + 13, 1885, y + 13, 1, '#8d877e');
    });
    text('합계', 1312, 1390, 26, { weight: 700 }); text(won(earned).replace(/\s/g, ''), 1883, 1390, 27, { weight: 700, align: 'right' });
    line(265, 1416, 1880, 1416, 2.5);
    text('城寨消息 · 只供參考', 282, 1450, 23, { font: SEAL, weight: 900, gap: 3 });
    if (!final) text(`내일(${this.day + 1}일차) 목표 ${won(DAYS.goal(this.day + 1))} · 전화가 더 자주 울린다`, 1878, 1450, 22, { font: MY, weight: 600, color: GREY, align: 'right' });
    c.restore();
    // 아래 안내 띠 (신문 밖, 체포 신문과 같은 모양)
    const key = this.env.vr?.() ? '방아쇠' : '[R] 키 또는 클릭';
    c.fillStyle = 'rgba(12,11,10,.92)'; c.fillRect(W * 0.12, H + 12, W * 0.76, bar - 24);
    c.fillStyle = final ? '#ff0d00' : '#28f1f1'; c.fillRect(W * 0.12, H + 12, 14, bar - 24);
    c.fillStyle = '#f1ebdf'; c.textAlign = 'center'; c.font = `700 52px ${KR}`;
    c.fillText(final ? `조직이 등을 돌렸다 · ${this.day}일 버텼다 — ${key} 처음부터` : `${key} — ${this.day + 1}일차 시작`, W / 2, H + bar / 2 + 18, W * 0.72);
  }
}
