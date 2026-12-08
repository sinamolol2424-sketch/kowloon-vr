// 복도의 이웃, 삼합회, 그리고 부딪혔을 때의 시비
import * as THREE from 'three';
import { F7 } from './nav.js';
import { Customer } from './customer.js';
import { makePanel, sound, won, CARD, josa } from './ui.js';
import * as D from './dialogue.js';

export const STREET = { people: 3, cooldown: 8, answer: 10, bribe: 10000, fightWin: 0.5, fightSuspicion: 15, fightLoss: 15000, demand: 60000, demandTime: 30, demandPay: 8, demandRefuse: 15, lowTrust: 25,
  copBribe: 30000, haggle: 0.4, haggleCut: 30000, favorMin: 50, favorMax: 80, favorWait: 45, markY: 2.25, eavesdrop: 60, loan: 100000, loanBack: 130000, triadBump: 20000, residentLoan: 20000, loanBelow: 50000, loanDelay: 30000, loanTime: 120 };
const V = (x, z, y = 21.58) => new THREE.Vector3(x, y, z);
const SPOTS = [V(-12, -3.9), V(-8, -4.1), V(-5.2, -3.8), V(1.5, -3.9), V(4.5, -4), V(7.5, -3.8), V(-11, 4), V(-4, 4.1), V(0, 4), V(5, 4.1)];
const NAMES = { junk: '고물상 주인', food: '음식점 주인', dealer: '마약상', clinic: '불법 의료인', gamble: '도박장 주인', resident: '주민' };
const LINES = {
  customer: ['어이, 눈 똑바로 뜨고 다녀!', '뭐야, 지금 시비 거는 거야?', '됐어. 다른 데서 산다.'],
  triad: ['죽고 싶어? 내가 누군지 몰라?'],
  junk: ['아이고, 고물 다 쏟을 뻔했네!'], food: ['국물 흘릴 뻔했잖아! 앞 좀 봐!'], dealer: ['…손대지 마.'],
  clinic: ['또 다치고 싶어서 그래?'], gamble: ['재수 없게… 오늘 패가 말리겠군.'], resident: ['좁은 데서 왜 이렇게 급해요!'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];

export class Street {
  /** env: { scene, nav, game, police, shutter, say, feet, eye, look, handsBusy, models:{id:scene}, triadModel, buzz, trustOf(id), addTrust(id, n) } */
  constructor(env) {
    Object.assign(this, env);
    this.people = [];
    this.buttons = [0, 1, 2].map(() => {
      const b = makePanel(0.62, 0.14, 900);
      b.visible = false;
      this.scene.add(b);
      return b;
    });
    this.reset();
  }

  reset() {
    for (const p of this.neighbors?.() ?? []) this.endFavorCall(p);
    this.clear();
    this.seenWarnings = 0;
    this.seenLow = false;
    this.triadIn = -1;
    this.wait = 0;
    this.spawnIn = 0;
    this.demand = STREET.demand;
    this.triadLater = false;
    this.chatAt = new Map();
    this.nextFavor = STREET.favorMin;
    this.nextEaves = 30;
    this.loanOffered = false;
    this.debt = 0;
    this.debtDue = 0;
    this.clockT = 0;
    this.later = [];
  }
  clear() {
    this.close();
    for (const p of this.people) p.remove();
    this.people = [];
    this.triad?.remove();
    this.mate?.remove(); this.mate = null; this.duel = null;
    this.triad = null;
  }

  // ---------- 이웃 산책 ----------
  spawn() {
    const free = Object.keys(this.models).filter(id => !this.people.some(p => p.id === id) && this.visitor?.()?.id !== id);
    if (!free.length) return;
    const id = pick(free), me = this.feet();
    const at = pick(SPOTS.filter(s => s.distanceTo(me) > 5));
    if (!at) return;
    const p = new Customer(this.models[id], this.scene, [at.clone(), at.clone()], at.clone());
    if (id === 'dealer' || id === 'clinic') p.look.scale.setScalar(1.12);
    Object.assign(p, { id, type: id, name: NAMES[id], state: 'waiting', rest: 1 });
    p.face = at.clone().add(V(0, 1, 0));
    this.people.push(p);
  }
  stroll(p, dt) {
    if (p.state === 'waiting') {
      p.rest -= dt;
      if (p.rest <= 0) {
        const path = this.nav.path(p.group.position, pick(SPOTS.filter(s => s.distanceTo(p.group.position) > 2)));
        if (path && path.length > 1) { p.path = path; p.index = 1; p.state = 'coming'; p.group.position.copy(path[0]); } else p.rest = 2;
      }
    }
    if (p.tick(dt, this.eye()) === 'arrived') { p.rest = 3 + Math.random() * 8; p.face = p.group.position.clone().add(V(Math.random() - 0.5, p.group.position.z < 0 ? -1 : 1, 0)); }
  }

  // ---------- 부딪힘 ----------
  /** 지금 몸이 있는 사람들 */
  bodies() {
    const list = [];
    for (const c of this.game.customers) if (c.state !== 'gone') list.push({ who: c, type: 'customer' });
    if (!this.police.raid) for (const c of this.police.cops) list.push({ who: c.body, type: 'police', cop: c });
    for (const p of this.people) list.push({ who: p, type: 'neighbor' });
    const v = this.visitor?.();
    if (v && v.state !== 'gone') list.push({ who: v, type: 'neighbor' });
    if (this.triad && this.triad.state !== 'gone') list.push({ who: this.triad, type: 'triad' });
    return list;
  }
  /** f 에서 (x, z) 로 걸어가려 할 때 사람에게 막히면 true. 정면으로 걸어가 부딪힌 것이면 시비 */
  blocks(f, x, z) {
    if (f.y < 20) return false;
    for (const b of this.bodies()) {
      const p = b.who.group.position;
      const now = Math.hypot(f.x - p.x, f.z - p.z), next = Math.hypot(x - p.x, z - p.z);
      if (next > 0.46 || next >= now) continue;
      const len = Math.hypot(x - f.x, z - f.z) || 1;
      const front = ((x - f.x) * (p.x - f.x) + (z - f.z) * (p.z - f.z)) / (len * (now || 1));
      if (front > 0.55) this.bump(b);
      return true;
    }
    return false;
  }
  bump(b) {
    if (this.wait > 0 || this.open || this.game.over) return;
    this.wait = STREET.cooldown;
    b.who.stagger = 0.22;
    b.who.hold = 2.5;
    if (b.type !== 'police') this.back = { who: b.who, left: 0.9 };       // 한 걸음 물러나 돌아본다 (VR 에서 얼굴이 너무 가깝지 않게)
    sound('bump');
    this.buzz(0.8, 120);
    if (b.type === 'police') { this.frisk(b); return; }
    if (b.type === 'triad' && this.triadWaiting) return;      // 상납금 이야기 중
    if (b.type === 'customer') {
      b.who.bumps = (b.who.bumps ?? 0) + 1;
      if (b.who.left !== undefined) b.who.left -= 10;
      if (b.who.bumps >= 3 && b.who.state !== 'leaving') {
        this.talk(b.who, LINES.customer[2]);
        b.who.hold = 1.5;
        b.who.leave();
        this.game.fail('손님이 화가 나서 가 버렸다');
        return;
      }
    }
    const line = b.type === 'customer' ? LINES.customer[Math.min(1, b.who.bumps - 1)] : pick(LINES[b.type === 'triad' ? 'triad' : b.who.id]);
    this.ask(b, line, [['사과하기', () => this.sorry(b)], [`돈 주기 ${won(b.type === 'triad' ? STREET.triadBump : STREET.bribe)}`, () => this.pay(b, b.type === 'triad' ? STREET.triadBump : STREET.bribe)], ['맞서기', () => this.fight(b)]], STREET.answer, () => this.ignore(b));
  }
  /** 경찰 검문: 1 협조 (들고 있으면 체포) · 2 둘러대기 (55%) · 3 뇌물 */
  frisk(b) {
    const caught = () => {
      this.talk(b.who, '그 가방 열어 봐.');
      if (this.police.seizeHeld?.()) { this.police.add(20); this.say('검문에서 부품 가방을 빼앗겼다 · 의심도 +20', 'bad'); return; }   // 가방뿐이면 압수 (12/9)
      this.police.setOver('체포', '검문에서 총을 들켰다');
    };
    const fail = why => { if (this.handsBusy() && Math.random() < 0.5) { caught(); return; } this.police.add(15); this.say(why + ' · 의심도 +15', 'bad'); this.talk(b.who, '너, 얼굴 기억해 둔다.'); };
    b.who.hold = 3;
    this.ask(b, '신분증 꺼내 봐. 가방도 열어 보고.', [
      ['협조한다', () => { if (this.handsBusy()) { caught(); return; } this.suspectLater = 2; this.talk(b.who, '별것 없군. 가 봐.'); this.say('검문을 받았다 · 의심도 +5'); this.suspectAmount = 5; }],
      ['둘러댄다', () => { if (Math.random() < 0.55) { this.talk(b.who, '…알았어, 가 봐.'); this.say('둘러대서 넘어갔다', 'good'); } else fail('말이 꼬였다'); }],
      [`뇌물 ${won(STREET.copBribe)}`, () => { if (this.game.money < STREET.copBribe) { fail('돈이 모자라 오히려 의심을 샀다'); return; } this.game.money -= STREET.copBribe; this.talk(b.who, '…못 본 걸로 하지.'); this.say(`경찰에게 ${won(STREET.copBribe)}를 쥐여 줬다`, 'good'); }],
    ], STREET.answer, () => { if (this.handsBusy()) { caught(); return; } this.suspectLater = 1; this.suspectAmount = 10; this.say('검문에 대꾸하지 않았다 · 의심도 +10', 'bad'); });
  }
  sorry(b) {
    if (b.type === 'triad') { this.say('"…이번만 봐준다." · 조직 신뢰도 -5', 'bad'); this.game.addTrust(-5); }
    else this.say('사과하고 넘어갔다');
  }
  pay(b, n) {
    if (this.game.money < n) { this.say('돈이 모자라다', 'bad'); this.ignore(b); return; }
    this.game.money -= n;
    sound('pick');
    this.say(`${won(n)}를 주고 달랬다`, 'good');
  }
  fight(b) {
    const win = Math.random() < (b.type === 'triad' ? 0.3 : STREET.fightWin);
    b.who.stagger = win ? 0.4 : 0;
    sound(win ? 'bump' : 'bad');
    this.buzz(1, 200);
    if (win) { this.say('기세로 눌렀다 · 상대가 물러난다', 'good'); b.who.hold = 2; }
    else {
      const loss = Math.min(this.game.money, STREET.fightLoss);
      this.game.money -= loss;
      this.say(`말싸움에서 밀렸다 · ${won(loss)} 뜯김`, 'bad');
      if (b.type === 'triad') this.game.addTrust(-5);
    }
    this.noise(b.who.group.position, STREET.fightSuspicion);
  }
  ignore(b) {
    this.say('무시하자 큰소리를 친다', 'bad');
    if (b.type === 'triad') this.game.addTrust(-5);
    this.noise(b.who.group.position, 5);
  }
  /** 소란: 의심도가 오르고 가까운 경찰이 쳐다본다 */
  noise(at, n) {
    for (const c of this.police.cops) if (c.pos.distanceTo(at) < 11) { c.heard = at.clone(); c.heardFor = 4; }
    this.police.add(n);
  }

  // ---------- 대화: 말 걸기, 혼잣말, 사건 (유니티 TalkSystem 과 같은 규칙) ----------
  /** 이웃 (산책 중인 사람과 수리 의뢰인) */
  neighbors() {
    const list = this.people.filter(p => p.state !== 'gone');
    const v = this.visitor?.();
    if (v && v.state !== 'gone' && v.id && !(v.state === 'coming' && !v.given)) list.push(v);      // 가게로 걸어오는 의뢰인은 붙잡지 않는다
    return list;
  }
  level(id) { const t = this.trustOf?.(id) ?? 40; return t < 30 ? 0 : t < 60 ? 1 : 2; }
  near(who, r) { const p = who.group.position, f = this.feet(); return Math.abs(p.y - f.y) < 1.5 && Math.hypot(p.x - f.x, p.z - f.z) < r; }
  /** 광선이 가리키는 이웃 (3 m 안) */
  personAt(ray) {
    let best = null, dist = 3.2;
    for (const p of this.neighbors()) {
      const c = p.group.position.clone(); c.y += 1.2;
      const d = c.distanceTo(ray.origin);
      if (d < dist && ray.distanceToPoint(c) < 0.45) { dist = d; best = p; }
    }
    return best;
  }
  /** E: 이웃에게 말 걸기. 신뢰도에 따라 말투가 바뀌고, 높으면 소문을 알려 준다 */
  talkTo(p) {
    if (!p?.id || !D.TALK[p.id] || this.open) return false;
    if (p.wantsFavor) { this.endFavorCall(p); this.favor(p); return true; }   // 부르던 이웃: 말을 걸면 부탁을 듣는다
    const lv = this.level(p.id);
    let text = pick(D.TALK[p.id][lv]);
    if (lv === 2 && Math.random() < 0.6) text += '\n' + (this.triad || (this.game.trust < 30 && Math.random() < 0.5) ? D.TRIAD_RUMOR : D.RUMOR[Math.min(3, this.police.phase)]);
    p.hold = Math.max(p.hold ?? 0, 2.5);
    p.face = this.feet().clone();
    this.talk(p, text, 4.5);
    return true;
  }
  tickTalk(dt) {
    const now = this.clockT += dt;
    for (const l of [...this.later]) if (now >= l.at) { this.later.splice(this.later.indexOf(l), 1); l.fn(); }
    const free = !this.open && !this.speaker;
    // 지나가며 혼잣말 (경찰 단계에 따라)
    if (free) {
      const ph = Math.min(3, this.police.phase);
      const cands = [...this.neighbors().map(p => ({ who: p, id: p.id })), ...this.police.cops.map(c => ({ who: c.body, cop: true }))];
      for (const c of cands) {
        if (!this.near(c.who, 2.8) || (this.chatAt.get(c.who) ?? 0) > now) continue;
        this.chatAt.set(c.who, now + 18 + Math.random() * 12);
        if (Math.random() > 0.45) continue;
        const line = c.cop ? pick(D.COP_CHATTER[ph >= 2 ? 1 : 0]) : ph >= 1 && Math.random() < 0.5 ? pick(D.PHASE_CHATTER[ph]) : pick(D.CHATTER[c.id] ?? ['…']);
        this.talk(c.who, line, 2.8);
        break;
      }
    }
    // 손님: 흥정, 재촉
    for (const c of this.game.customers) {
      if (c.state !== 'waiting') continue;
      if (!c.haggled && !this.open) { c.haggled = true; if (Math.random() < STREET.haggle) this.haggle(c); }
      if (c.left < 12 && !c.impatient && !this.open && !this.speaker) { c.impatient = true; this.talk(c, pick(D.IMPATIENT), 3); }
    }
    // 이웃의 부탁
    // (12/9 팀: 모르는 사이에 거절한 셈이 됨) → 먼저 "!" 로 부르고 알림 한 번, 내가 말을 걸어야 부탁. 무시해도 벌점 없음
    const asking = this.neighbors().find(p => p.wantsFavor);
    if (asking) {
      asking.hold = Math.max(asking.hold ?? 0, 0.5);              // 부르는 동안은 그 자리에서 기다린다
      if (asking.favorMark) { asking.favorMark.position.y = STREET.markY + Math.sin(now * 4) * 0.04; asking.favorMark.visible = this.speaker?.who !== asking; }   // 말풍선이 뜨면 숨김
      if (now > asking.wantsFavor) { this.endFavorCall(asking); if (this.near(asking, 6) && free) this.talk(asking, D.FAVOR_GIVEUP, 2.5); }
    } else if (!this.open && now >= this.nextFavor) {
      const who = this.neighbors().find(p => D.FAVOR[p.id] && this.near(p, 8));
      if (!who) this.nextFavor = now + 10;
      else { this.nextFavor = now + STREET.favorMin + Math.random() * (STREET.favorMax - STREET.favorMin); this.callFavor(who, now); }
    }
    // 엿듣기: 경찰이 이웃에게 수리점을 묻는다
    if (this.police.phase >= 1 && now >= this.nextEaves) {
      this.nextEaves = now + 5;
      for (const cop of this.police.cops) {
        if (!this.near(cop.body, 9)) continue;
        const nb = this.neighbors().find(p => p.group.position.distanceTo(cop.body.group.position) < 3.2);
        if (!nb) continue;
        this.nextEaves = now + STREET.eavesdrop;
        this.overhear(cop.body, nb);
        break;
      }
    }
    this.tickLoan(now);
  }
  haggle(c) {
    const g = this.game;
    c.hold = Math.max(c.hold ?? 0, 1);
    this.ask({ who: c }, `${pick(D.HAGGLE)} (${won(g.salePay() - STREET.haggleCut)})`, [
      ['깎아 준다', () => { c.discount = STREET.haggleCut; this.talk(c, '역시 말이 통하네.'); this.say(`흥정: 이번 판매는 ${won(STREET.haggleCut)} 깎아 준다`); }],
      ['버틴다', () => {
        if (Math.random() < 0.6) this.talk(c, '…알았어, 제값 줄게.');
        else { c.left = Math.max(3, c.left - 20); g.addTrust(-3); this.talk(c, '이런 데 다시 오나 봐라.'); this.say('손님이 언짢아한다 · 조직 신뢰도 -3', 'bad'); }
      }],
      ['쫓아낸다', () => { this.talk(c, '두고 봐!'); c.leave(); g.addTrust(-8); this.say('손님을 쫓아냈다 · 조직 신뢰도 -8', 'bad'); }],
    ], STREET.answer, () => this.talk(c, '…쳇, 제값 줄게.'));
  }
  /** 이웃이 부탁이 있다고 부른다: 머리 위 "!" + 알림 한 번 */
  callFavor(who, now) {
    who.wantsFavor = now + STREET.favorWait;
    who.face = this.feet().clone();
    if (!who.favorMark) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'); g.fillStyle = '#0b0a09'; g.fillRect(24, 4, 80, 120); g.strokeStyle = '#28f1f1'; g.lineWidth = 6; g.strokeRect(27, 7, 74, 114);
      g.fillStyle = '#28f1f1'; g.font = '900 96px "Black Ops One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 64, 70);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      who.favorMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false }));
      who.favorMark.scale.setScalar(0.32); who.favorMark.renderOrder = 10;
    }
    who.group.add(who.favorMark);
    if (!this.speaker) this.talk(who, D.FAVOR_CALL, 2.5);
    this.say(`${josa(D.NAMES[who.id], '이', '가')} 부탁이 있다며 부른다 · 가서 말을 걸어 보세요`, 'good');
  }
  endFavorCall(who) { who.wantsFavor = 0; who.favorMark?.removeFromParent(); }
  favor(who) {
    const [ask, yes, no, thanks] = D.FAVOR[who.id], id = who.id, name = D.NAMES[id];
    who.hold = Math.max(who.hold ?? 0, 3);
    who.face = this.feet().clone();
    this.ask({ who }, ask, [
      [yes, () => {
        if (id === 'resident') { if (this.game.money < STREET.residentLoan) { this.say('돈이 모자라다', 'bad'); return; } this.game.money -= STREET.residentLoan; }
        if (id === 'dealer') this.police.add(10);
        if (id === 'clinic') this.police.add(5);
        const up = id === 'dealer' || id === 'resident' ? 12 : 8;
        this.addTrust?.(id, up);
        this.talk(who, thanks, 3);
        this.say(`${name} 신뢰도 +${up}`, 'good');
      }],
      [no, () => { this.addTrust?.(id, -4); this.talk(who, '…그래, 됐어.'); this.say(`${name} 신뢰도 -4`, 'bad'); }],
    ], STREET.answer, () => this.talk(who, D.FAVOR_GIVEUP, 2.5));   // 답을 안 해도 벌점 없음 (12/9)
  }
  overhear(cop, nb) {
    cop.hold = Math.max(cop.hold ?? 0, 4.5);
    nb.hold = Math.max(nb.hold ?? 0, 4.5);
    nb.face = cop.group.position.clone(); cop.face = nb.group.position.clone();
    if (!this.open) this.talk(cop, D.COP_ASKS, 2.4);
    this.later.push({ at: this.clockT + 2.3, fn: () => {
      if (nb.state === 'gone') return;
      const lv = this.level(nb.id);
      if (!this.open) this.talk(nb, D.NEIGHBOR_ANSWERS[lv], 3);
      const n = lv === 0 ? 10 : lv === 2 ? -5 : 0;
      if (n > 0) this.police.add(n); else if (n < 0) this.police.suspicion = Math.max(0, this.police.suspicion + n);
      this.say(`엿들었다: 경찰이 ${D.NAMES[nb.id]}에게 수리점을 물었다` + (n > 0 ? ' · 의심도 +10' : n < 0 ? ' · 감싸 줬다 (의심도 -5)' : ''), n > 0 ? 'bad' : n < 0 ? 'good' : undefined);
    } });
  }
  /** 도박장 주인: 돈이 궁할 때 빌려주고, 때가 되면 받으러 온다 */
  tickLoan(now) {
    if (this.open) return;
    const g = this.game, gamble = this.neighbors().find(p => p.id === 'gamble');
    if (!this.loanOffered && !this.debt && g.money < STREET.loanBelow && now > 60 && gamble && this.near(gamble, 3)) {
      this.loanOffered = true;
      gamble.hold = Math.max(gamble.hold ?? 0, 3);
      this.ask({ who: gamble }, `돈 궁해 보이네. ${won(STREET.loan)} 빌려줄까? ${STREET.loanTime / 60}분 뒤에 ${won(STREET.loanBack)}으로 갚아.`, [
        ['빌린다', () => { g.money += STREET.loan; this.debt = STREET.loanBack; this.debtDue = now + STREET.loanTime; this.say(`도박장 주인에게 ${won(STREET.loan)}를 빌렸다 · ${STREET.loanTime}초 뒤 ${won(STREET.loanBack)}`, 'good'); }],
        ['됐다', () => this.talk(gamble, '후회할 텐데.')],
      ], STREET.answer, () => {});
      return;
    }
    if (!this.debt || now < this.debtDue) return;
    const def = () => { this.debt = 0; this.addTrust?.('gamble', -25); this.police.add(10); this.say('빚을 떼먹었다 · 도박장 주인이 소문을 냈다 (신뢰도 -25, 의심도 +10)', 'bad'); };
    this.ask({ who: gamble && this.near(gamble, 6) ? gamble : null }, `도박장 주인: "빌린 돈 갚을 때 됐지? ${won(this.debt)}"`, [
      [`갚는다 ${won(this.debt)}`, () => { if (g.money < this.debt) { this.say('돈이 모자라다', 'bad'); def(); return; } g.money -= this.debt; this.debt = 0; this.loanOffered = false; this.addTrust?.('gamble', 5); this.say('빚을 갚았다 · 도박장 주인 신뢰도 +5', 'good'); }],
      [`조금만 미뤄 줘 (+${won(STREET.loanDelay)})`, () => { this.debt += STREET.loanDelay; this.debtDue = this.clockT + 60; this.addTrust?.('gamble', -10); this.say(`빚을 미뤘다 · 60초 뒤 ${won(this.debt)} · 신뢰도 -10`, 'bad'); }],
      ['못 갚는다', def],
    ], 12, def);
  }

  // ---------- 말풍선과 선택지 ----------
  talk(who, text, seconds = 2.5) {
    this.restorePanel();
    this.speaker = { who, left: seconds, text };
  }
  ask(b, text, choices, seconds, timeout) {
    if (b.who) this.talk(b.who, text, seconds); else this.say(text, 'bad');
    this.open = { who: b.who, choices, left: seconds, timeout };
    this.hover = -1;
  }
  choose(i) {
    const o = this.open;
    if (!o || !o.choices[i]) return false;
    this.close();
    if (o.who) o.who.hold = 0.8;
    o.choices[i][1]();
    return true;
  }
  close() {
    this.open = null;
    for (const b of this.buttons) b.visible = false;
    this.restorePanel();
  }
  restorePanel() {
    if (!this.speaker) return;
    const { who } = this.speaker;
    who.panel.visible = this.game.customers.includes(who) && who.state === 'waiting';
    this.speaker = null;
  }
  /** 광선이 가리키는 선택지 번호 */
  hit(ray, pad = 0) {
    if (!this.open) return -1;
    const box = new THREE.Box3(), at = new THREE.Vector3();
    let best = -1, dist = 6;
    this.buttons.forEach((b, i) => {
      if (!b.visible || !ray.intersectBox(box.setFromObject(b).expandByScalar(0.02 + pad), at)) return;
      const d = at.distanceTo(ray.origin);
      if (d < dist) { dist = d; best = i; }
    });
    return best;
  }

  // ---------- 삼합회와 총 대치 ----------
  /** "못 낸다" 또는 대답 안 함: 조직원이 총을 꺼낸다. 5초 안에 겨누고 3초 버티면 물러가고, 쏘면 도망가고, 아무것도 안 하면 얻어맞는다 */
  standoff(t, out) {
    this.triadStep = 'standoff';
    this.duel = { t: 5, aim: 0, out, done: false };
    t.hold = 0;
    t.state = 'waiting';
    this.talk(t, '"그럼 이걸로 얘기하지."', 2);
    sound('snap');
    if (this.triadGun && !t.gun) { t.gun = this.triadGun.clone(); t.gun.visible = true; t.gun.position.set(0.2, 1.3, 0.45); t.gun.rotation.set(0, Math.PI / 2, 0); t.group.add(t.gun); }
    this.say('조직원이 총을 꺼냈다! 총을 꺼내 겨누세요 (카운터 밑 서랍 · Q)', 'bad');
  }
  tickStandoff(dt, t) {
    const d = this.duel;
    if (!d || d.done) return;
    d.t -= dt;
    const chest = t.group.position.clone(); chest.y += 1.3;
    if (this.guns?.aimingAt(chest, 0.55)) d.aim += dt; else d.aim = Math.max(0, d.aim - dt * 0.5);
    t.panel.visible = true;
    t.panel.userData.set([{ text: d.aim > 0 ? `겨누는 중 ${d.aim.toFixed(1)} / 3초` : `"돈 내놔." ${Math.max(0, Math.ceil(d.t))}`, size: 50, bold: true, color: d.aim > 0 ? '#9dff8a' : '#ff7b5c' }], d.aim > 0 ? '#9dff8a' : '#ff7b5c');
    const eye = this.eye();
    t.panel.lookAt(eye.x, t.panel.getWorldPosition(new THREE.Vector3()).y, eye.z);
    if (d.aim >= 3) this.endStandoff(t, 'aim');
    else if (d.t <= 0) this.endStandoff(t, 'beaten');
  }
  /** 대치 중에 총을 쐈다 */
  triadShot() {
    if (this.triadStep !== 'standoff' || !this.duel || this.duel.done) return false;
    this.endStandoff(this.triad, 'shot');
    return true;
  }
  endStandoff(t, how) {
    const d = this.duel, g = this.game;
    d.done = true;
    t.panel.visible = false;
    t.gun?.removeFromParent(); t.gun = null;
    if (how === 'aim') { g.addTrust(-25 + STREET.demandRefuse); this.talk(t, '"…두고 보자."', 2.5); this.say('조직원이 물러갔다 · 조직 신뢰도 -25 · 다음엔 둘이 온다', 'bad'); this.triadPair = true; }
    else if (how === 'shot') { this.talk(t, '"미친놈!"', 2); this.say('조직원이 도망갔다 · 총소리에 의심도 +40', 'bad'); this.triadPair = true; t.speedUp = true; }
    else {
      const loss = Math.min(g.money, Math.round(this.demand * 1.5));
      g.money -= loss;
      this.hurt?.();
      this.say(`얻어맞고 ${won(loss)}를 뺏겼다 · 조직 신뢰도 -15`, 'bad');
    }
    d.out(false);
  }

  // ---------- 삼합회 ----------
  callTriad(after) { if (!this.triad && this.triadIn < 0) this.triadIn = after; }
  tickTriad(dt) {
    const g = this.game;
    if (g.warnings > this.seenWarnings) { this.seenWarnings = g.warnings; this.callTriad(20); }
    if (g.trust > STREET.lowTrust) this.seenLow = false; else if (!this.seenLow) { this.seenLow = true; this.callTriad(15); }
    if (this.triadIn >= 0 && !this.triad) {
      this.triadIn -= dt;
      if (this.triadIn > 0 || g.customers.length || this.feet().y < 20) return;       // 손님이 있거나 지하에 있으면 기다린다
      this.triadIn = -1;
      const path = [V(-12.5, -4), V(-2.76, -4.13), V(-2.76, -5.1)];
      this.triad = new Customer(this.triadModel, this.scene, path, V(-2.76, -8));
      this.triad.look.scale.setScalar(1.06);
      if (this.triadPair) {                         // 지난번에 총으로 내쫓았으면 둘이 온다
        this.mate = new Customer(this.triadModel, this.scene, [V(-12.5, -3.4), V(-2.9, -4.3), V(-3.4, -4.9)], V(-2.76, -8));
        this.mate.look.scale.setScalar(1.1);
      }
      this.triadStep = 'door';
      this.say('삼합회 조직원이 복도에 나타났다', 'bad');
    }
    const t = this.triad;
    if (!t) return;
    if (this.mate) { if (this.mate.tick(dt, this.eye()) === 'gone') this.mate = null; else if (t.state === 'leaving' && this.mate.state !== 'leaving') this.mate.leave(); }
    const e = t.tick(dt, this.eye());
    if (e === 'gone') { this.triad = null; if (this.triadLater) { this.triadLater = false; this.callTriad(60); } return; }
    const walk = (points, face) => { t.path = [t.group.position.clone(), ...points]; t.index = 1; t.state = 'coming'; t.face = face; };
    if (this.triadStep === 'door' && t.state === 'waiting') {
      if (this.shutter.isDown) { if (!this.knocked) { this.knocked = 1.5; this.say('쾅쾅쾅! "문 열어!"', 'bad'); sound('bump'); } this.knocked -= dt; if (this.knocked <= 0) this.shutter.isDown = false; return; }
      if (this.shutter.closed) return;
      this.knocked = 0;
      walk([V(-2.76, -6.5), V(-1.9, -7.4)], V(0.3, -8.4));
      this.triadStep = 'in';
    } else if (this.triadStep === 'in' && t.state === 'waiting') {
      this.shutter.isDown = true;                     // 등 뒤로 셔터를 내린다
      this.triadStep = 'ask';
      this.triadWaiting = true;
      const out = paid => { this.triadWaiting = false; if (!paid) g.addTrust(-STREET.demandRefuse); this.shutter.isDown = false; this.triadStep = 'out'; };
      this.ask({ who: t }, `"${won(this.demand)} 내놔."`, [[`내기 ${won(this.demand)}`, () => {
        if (g.money < this.demand) { this.say('돈이 모자라다 · 조직 신뢰도 -15', 'bad'); out(false); return; }
        g.money -= this.demand;
        this.demand = STREET.demand;                  // 이자는 갚으면 끝
        g.addTrust(STREET.demandPay);
        this.say('"다음부터 잘해." · 조직 신뢰도 +8', 'good');
        out(true);
      }], ['다음에 줄게 (이자 30%)', () => {
        this.demand = Math.round(this.demand * 1.3 / 1000) * 1000;
        g.addTrust(-3);
        this.talk(t, '도망갈 생각은 마.');
        this.say(`"좋아, 기다려 주지. 다음엔 ${won(this.demand)}이다." · 조직 신뢰도 -3`, 'bad');
        this.triadLater = true;
        this.triadWaiting = false; this.shutter.isDown = false; this.triadStep = 'out';
      }], ['못 낸다', () => this.standoff(t, out)]], STREET.demandTime, () => this.standoff(t, out));
    } else if (this.triadStep === 'standoff') this.tickStandoff(dt, t);
    else if (this.triadStep === 'out' && !this.shutter.closed && t.state === 'waiting') {
      t.state = 'leaving';
      t.hold = 0;
      t.path = [t.group.position.clone(), V(-2.76, -6.5), V(-2.76, -4.13), V(-12.5, -4)];
      t.index = 1;
      this.triadStep = 'gone';
    }
  }

  tick(dt) {
    this.wait -= dt;
    if (this.suspectLater > 0) { this.suspectLater -= dt; if (this.suspectLater <= 0) this.police.add(this.suspectAmount ?? 10); }
    if (this.police.raid) { if (this.people.length || this.triad) this.clear(); }
    else {
      this.spawnIn -= dt;
      if (this.people.length < STREET.people && this.spawnIn <= 0) { this.spawnIn = 4; this.spawn(); }
      for (const p of this.people) this.stroll(p, dt);
      this.tickTriad(dt);
      this.tickTalk(dt);
    }
    const eye = this.eye();
    if (this.back) {
      const { who } = this.back, p = who.group.position, d = new THREE.Vector3(p.x - eye.x, 0, p.z - eye.z), len = d.length();
      this.back.left -= dt;
      const to = p.clone().addScaledVector(d.normalize(), 1.1 * dt), [x, z] = this.nav.cell(to);
      if (len < 1.35 && this.nav.open(F7, x, z)) p.copy(to);
      if (this.back.left <= 0 || who.state === 'gone') this.back = null;
    }
    if (this.speaker) {
      const s = this.speaker;
      s.left -= dt;
      if (s.left <= 0 || s.who.state === 'gone') { if (!this.open) this.restorePanel(); }
      else {
        s.who.panel.visible = true;
        const sec = this.open ? Math.ceil(this.open.left) : 0;   // 팀 Figma 「대화 및 선택지」
        s.who.panel.userData.paint(['talk', s.text, sec, !!this.open], (c, W, H) => CARD.talk(c, W, H,
          { label: this.open ? '위험 상황' : (s.who.name ?? '대화'), text: s.text, key: this.open ? (this.isVR?.() === false ? '[1·2·3]' : '[GRIP]') : '', sub: this.open ? `${sec}초` : '' }));
        s.who.panel.lookAt(eye.x, s.who.panel.getWorldPosition(new THREE.Vector3()).y, eye.z);
      }
    }
    const o = this.open;
    if (!o) return;
    o.left -= dt;
    if (o.who) o.who.hold = Math.max(o.who.hold ?? 0, 0.3);
    const far = o.who && o.who.group.position.distanceTo(this.feet()) > 5 && !this.triadWaiting;
    if (o.left <= 0 || far || o.who?.state === 'gone') { this.close(); o.timeout?.(); return; }
    // 말하는 사람이 없으면 (빚 독촉 등) 내 앞 1.4 m 에 띄운다
    const p = o.who ? o.who.group.position : eye.clone().addScaledVector((this.look?.() ?? new THREE.Vector3(0, 0, -1)).setY(0).normalize(), 1.4).setY(this.feet().y),
      to = new THREE.Vector3(eye.x - p.x, 0, eye.z - p.z), d = Math.max(0.01, to.length());
    to.normalize();
    this.buttons.forEach((b, i) => {
      b.visible = i < o.choices.length;
      if (!b.visible) return;
      const size = THREE.MathUtils.clamp(d / 1.6, 0.4, 1.1);
      b.scale.setScalar(size);
      b.position.set(p.x, eye.y - 0.12 - i * 0.16 * size, p.z).addScaledVector(to, Math.min(0.4, d * 0.3));
      b.lookAt(eye.x, b.position.y, eye.z);
      const on = this.hover === i;
      b.userData.paint(['choice', i, o.choices[i][0], on], (c, W, H) => CARD.choice(c, W, H, { n: i + 1, text: o.choices[i][0], on }));   // 팀 Figma 「부딪히면 뜨는 창」
    });
  }
}
