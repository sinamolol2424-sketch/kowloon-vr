// 비밀 의뢰 한 바퀴: 전화 → 부품 가방 → 조립 → 총기 보관함 → 손님에게 판매
import * as THREE from 'three';
import { GUNS } from './assembly.js';
import { Customer } from './customer.js';
import { makePanel, makeCallPanel, sound, won, CARD, FIG, josa } from './ui.js';
const FIG_AMBER = FIG.amber;

export const RULES = {
  firstCall: 12, gapMin: 30, gapMax: 45, ringTime: 20,
  accept: 3, miss: 5, assemblyPay: 90000, salePay: 120000, saleTrust: 5, failTrust: 20,
  customerDelay: 25, customerWait: 120, maxWarnings: 3,
};
const V = a => new THREE.Vector3(...a);

export class Game {
  /** env: { scene, map, customerModel, phoneModel, say, addBag, feet, isBusy } */
  constructor(env) {
    Object.assign(this, env);
    this.codes = Object.keys(GUNS);
    this.buildPhone();
    this.vaultAt = V(this.map.vault.p);
    this.vaultPanel = makePanel(0.5, 0.62, 900);      // 팀 Figma 총기 보관함 창 (세로)
    this.vaultPanel.position.copy(this.vaultAt).y += 0.35;
    this.scene.add(this.vaultPanel);
    this.vaultFront = V(this.map.bench).sub(this.vaultAt).setY(0).normalize();
    this.vaultPanel.position.addScaledVector(this.vaultFront, 0.85);
    this.vaultPanel.lookAt(this.vaultPanel.position.clone().add(this.vaultFront));
    // 위층 총기 보관함 (작업실 다락 계단 아래): 지하 보관함과 같은 칸. 지하에서 넣고 위층에서 꺼낸다
    const L = this.map.locker ?? { p: [-3.2, 21.6, -15.76], yaw: 0 };
    this.lockerAt = V(L.p);
    const front = new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(L.yaw)), 0, Math.cos(THREE.MathUtils.degToRad(L.yaw)));
    this.upperPanel = makePanel(0.5, 0.62, 900);
    this.upperPanel.position.copy(this.lockerAt).addScaledVector(front, 0.45).y += 2.25;
    this.upperPanel.lookAt(this.upperPanel.position.clone().add(front));
    this.scene.add(this.upperPanel);
    this.vaults = [{ at: this.vaultAt.clone(), panel: this.vaultPanel }, { at: this.lockerAt.clone().addScaledVector(front, 0.3).setY(this.lockerAt.y + 1), panel: this.upperPanel }];
    this.customers = [];
    this.reset();
  }

  /** keep = 자금·조직 신뢰·경고는 남기고 다시 (다음 날·같은 날 다시) */
  reset(keep = false) {
    for (const c of this.customers) c.remove();
    this.customers = [];
    this.money = keep ? this.money : 0;
    this.trust = keep ? this.trust ?? 60 : 60;          // 하루가 바뀌어도 조직 신뢰·경고는 이어진다 (12/9 하루 진행)
    this.warnings = keep ? this.warnings ?? 0 : 0;
    this.sold = 0;
    this.made = 0;
    this.time = 0;
    this.stock = [];
    this.call = null;
    this.nextCall = RULES.firstCall;
    this.pending = [];            // 곧 올 것: { in, what: 'bag' | 'customer', code }
    this.over = null;
    this.pulse = 0;
    this.phonePanel.visible = false;
    this.showVault();
  }

  // ---------- 전화기 (카운터 위) ----------
  buildPhone() {
    const p = this.phone = new THREE.Group();
    const look = this.phoneModel;
    look.rotation.y = Math.PI;                    // 다이얼이 가게 안쪽(주인)을 보게
    look.traverse(o => { if (o.isMesh) { o.material.metalness = 0; o.material.roughness = 0.5; o.material.emissive?.set(0x161412); } });
    this.handset = look.getObjectByName('handset');
    p.add(look);
    if (this.map.phone) {                                  // 유니티 전화기 자리 (카운터를 옮기면 따라감)
      p.position.fromArray(this.map.phone.p);
      p.rotation.y = THREE.MathUtils.degToRad(this.map.phone.yaw) - Math.PI;
    } else p.position.set(-0.4, this.map.bags[1], -7.66);  // 카운터 안쪽
    p.scale.setScalar(1.2);
    this.scene.add(p);
    this.phonePanel = makeCallPanel(0.8);
    this.phonePanel.position.set(0, 0.74, 0);            // 길잡이 화살표(전화기 바로 위)와 겹치지 않게 조금 높이
    p.add(this.phonePanel);
  }

  /** 전화를 받는다 */
  answer() {
    if (!this.call) return;
    const c = this.call;
    this.call = null;
    this.phonePanel.visible = false;
    this.addTrust(RULES.accept);
    if (c.type === 'assembly') {
      this.pending.push({ in: 4, what: 'bag', code: c.code });
      this.say(`조립 의뢰 수락 · 곧 '${c.code}' 부품 가방이 온다`, 'good');
    } else {
      this.pending.push({ in: RULES.customerDelay, what: 'customer', code: c.code });
      this.say(`판매 의뢰 수락 · ${RULES.customerDelay}초 뒤 손님이 온다. '${c.code}'를 준비하세요`, 'good');
    }
    this.planCall();
  }
  planCall() { this.nextCall = THREE.MathUtils.randFloat(RULES.gapMin, RULES.gapMax); }

  ring() {
    const want = code => this.customers.filter(c => c.code === code).length + this.pending.filter(p => p.what === 'customer' && p.code === code).length;
    const guns = [...this.stock, ...this.heldGuns()];
    const free = this.codes.filter(code => guns.filter(g => g === code).length > want(code));
    const buyers = this.customers.filter(c => c.state !== 'leaving').length + this.pending.filter(p => p.what === 'customer').length;
    const bags = this.bagCount() + this.pending.filter(p => p.what === 'bag').length;
    let type = free.length && buyers < 2 && (bags >= 2 || Math.random() < 0.65) ? 'sale' : 'assembly';
    if (type === 'assembly' && bags >= 3) { this.nextCall = 8; return; }
    const pool = type === 'sale' ? free : this.codes;
    this.call = { type, code: pool[Math.floor(Math.random() * pool.length)], left: RULES.ringTime, beat: 0 };
  }

  addTrust(n) {
    this.trust = THREE.MathUtils.clamp(this.trust + n, 0, 100);
    if (this.trust <= 0) this.end('조직의 신뢰를 잃었습니다.');
  }
  fail(text, trust = RULES.failTrust) {
    if (this.over) return;
    this.warnings++;
    sound('bad');
    this.say(`${text} · 경고 ${this.warnings}/${RULES.maxWarnings}`, 'bad');
    this.addTrust(-trust);
    if (this.warnings >= RULES.maxWarnings) this.end('세 번의 실패로 조직의 신뢰를 잃었습니다.');
  }
  end(text, title = '게임 오버', win = false) {
    if (this.over) return;
    this.over = { title, text, win };
    this.call = null;
    this.phonePanel.visible = false;
    sound(win ? 'good' : 'bad');
  }
  /** 급습: 의뢰와 손님을 모두 치운다 */
  onRaid() {
    this.call = null;
    this.phonePanel.visible = false;
    this.pending = [];
    for (const c of this.customers) c.remove();
    this.customers = [];
  }

  assembled(code) {
    this.made++;
    this.money += RULES.assemblyPay;
    this.earn('총 조립', RULES.assemblyPay);
    this.suspect(30);
    this.say(`'${code}' 완성 · ${won(RULES.assemblyPay)} · 총기 보관함에 넣으세요`, 'good');
  }

  // ---------- 총기 보관함 ----------
  /** 가까운 총기 보관함 (지하 또는 위층). 없으면 null */
  vaultNear(p, reach = 2.2) { return this.vaults.find(v => Math.abs(p.y - v.at.y) < 1.6 && Math.hypot(p.x - v.at.x, p.z - v.at.z) < reach) ?? null; }
  nearVault(p) { return !!this.vaultNear(p); }
  /** 이 층의 보관함 */
  vaultOn(up) { return this.vaults[up ? 1 : 0]; }
  store(code) {
    this.stock.push(code);
    sound('snap');
    this.say(`총기 보관함에 '${code}'${josa(code, '을', '를').slice(code.length)} 넣었습니다`);
    this.showVault();
  }
  /** 꺼낼 총: 손님이 찾는 것 먼저 */
  nextGun() {
    const wanted = [...this.customers.map(c => c.code), ...this.pending.filter(p => p.what === 'customer').map(p => p.code)];
    return wanted.find(c => this.stock.includes(c)) ?? this.stock[0] ?? null;
  }
  takeGun() {
    const code = this.nextGun();
    if (!code) return null;
    this.stock.splice(this.stock.indexOf(code), 1);
    sound('pick');
    this.showVault();
    return code;
  }
  showVault() {
    const items = this.codes.filter(c => this.stock.includes(c)).map(c => ({ code: c, title: GUNS[c].title, count: this.stock.filter(s => s === c).length, img: this.gunPics?.[c] }));
    const sel = this.nextGun?.() ?? null;
    const key = ['vault', items.map(i => [i.code, i.count, !!i.img]), sel];
    this.vaultPanel.userData.paint([...key, 0], (c, W, H) => CARD.vault(c, W, H, { title: '총기 보관함', items, sel }));
    this.upperPanel.userData.paint([...key, 1], (c, W, H) => CARD.vault(c, W, H, { title: '총기 보관함 (위층)', items, sel, note: '지하 보관함과 같은 칸' }));
  }
  /** 총 그림 (main.js 가 총 모델을 찍어서 넣어 줌) */
  setGunPics(pics) { this.gunPics = pics; this.showVault(); }

  // ---------- 손님 ----------
  send(code) {
    const used = new Set(this.customers.map(c => c.slot));
    const slot = [0, 1, 2].find(i => !used.has(i)) ?? 0;
    const s = this.map.slots[slot];
    const path = [V([-10.5, 21.6, -4.2]), V([-2.76, 21.6, -4.13]), V([-2.76, 21.6, -6.5]), V(s)];
    const c = new Customer(this.customerModel, this.scene, path, V(this.map.counter));
    c.code = code;
    c.slot = slot;
    c.left = RULES.customerWait;
    this.customers.push(c);
    this.say(`손님이 오고 있다 · 암호 '${code}'`);
  }
  /** 이 위치 가까이서 기다리는 손님 */
  customerNear(p, reach = 1.7) {
    return this.customers.find(c => c.state === 'waiting' && Math.abs(p.y - c.group.position.y - 1.1) < 1.6 && Math.hypot(p.x - c.group.position.x, p.z - c.group.position.z) < reach) ?? null;
  }
  /** 그날 수입 기록 (결산 신문 收支明細). days.begin 이 income 을 비운다 */
  earn(label, n) { const r = (this.income ??= {})[label] ??= { n: 0, sum: 0 }; r.n++; r.sum += n; }
  /** 판매 값 (흥정 전) */
  salePay() { return RULES.salePay; }
  deliver(c, code) {
    if (c.code === code) {
      const pay = RULES.salePay - (c.discount ?? 0);   // 흥정으로 깎아 준 만큼 빼고
      this.money += pay;
      this.earn('총 판매', pay);
      this.suspect(25);
      this.sold++;
      sound('good');
      this.say(`판매 성공 · ${won(pay)}`, 'good');
      this.addTrust(RULES.saleTrust);
    } else this.fail(`암호가 다르다 · 손님은 '${c.code}'를 찾았다`);
    c.leave();
  }

  tick(dt) {
    if (this.over) return;
    this.pulse += dt;
    this.time += dt;
    // 전화
    if (this.call) {
      const c = this.call;
      c.left -= dt;
      c.beat -= dt;
      if (c.beat <= 0) c.beat = 1.6;
      this.handset.position.y = c.beat > 0.8 ? Math.abs(Math.sin(this.pulse * 40)) * 0.012 : 0;
      this.phonePanel.visible = true;
      const eye = this.viewer();
      this.phonePanel.lookAt(eye.x, this.phonePanel.getWorldPosition(new THREE.Vector3()).y, eye.z);
      this.phonePanel.userData.setKey(this.isVR?.() ? '[GRIP]' : '[E]');
      this.phonePanel.userData.setCall(c, RULES.ringTime);
      const bob = 1 + (c.beat > 0.8 ? 0.03 * Math.abs(Math.sin(this.pulse * 12)) : 0);     // 벨이 울릴 때 살짝 들썩
      this.phonePanel.scale.setScalar(bob);
      if (c.left <= 0) {
        this.call = null;
        this.phonePanel.visible = false;
        this.say(`전화를 놓쳤다 · 조직 신뢰도 -${RULES.miss}`, 'bad');
        this.addTrust(-RULES.miss);
        this.planCall();
      }
    } else if (!this.isBusy() && !this.isRaid()) {          // 지하에 있거나 조립하는 동안은 울리지 않는다
      this.nextCall -= dt;
      if (this.nextCall <= 0) this.ring();
    }
    // 곧 올 가방·손님
    for (const p of [...this.pending]) {
      if (p.what === 'customer' && p.in < 0.1 && this.shopClosed()) { p.late = (p.late ?? 0) + dt; if (p.late > 60) { this.pending.splice(this.pending.indexOf(p), 1); this.fail('셔터가 닫혀 손님이 돌아갔다'); } continue; }
      p.in -= dt;
      if (p.in > 0) continue;
      this.pending.splice(this.pending.indexOf(p), 1);
      if (p.what === 'bag') { this.addBag(p.code); this.say(`카운터에 '${p.code}' 부품 가방이 왔다`); } else this.send(p.code);
    }
    // 손님
    for (const c of [...this.customers]) {
      const e = c.tick(dt, this.viewer());
      if (c.hold > 0) continue;
      if (e === 'gone') { this.customers.splice(this.customers.indexOf(c), 1); continue; }
      if (e === 'arrived') { this.say(`손님이 카운터에서 기다린다 · 암호 '${c.code}'`); c.panel.visible = true; }
      if (c.state !== 'waiting') continue;
      c.left -= dt;
      const sec = Math.max(0, Math.ceil(c.left)), mmss = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      c.panel.userData.paint(['mission', c.code, sec], (g, W, H) => CARD.task(g, W, H, { tag: 'MISSION / 판매 의뢰', time: mmss, title: `${c.code} · ${GUNS[c.code].title}`,
        sub: '맞는 총을 건네주세요', k: c.left / (c.wait ?? RULES.customerWait ?? 120), color: FIG_AMBER, urgent: c.left < 25 }));
      if (c.left <= 0) { c.leave(); this.fail('손님이 기다리다 떠났다'); }
    }
  }

  /** 지금 할 일 (손목·화면 안내) */
  todo() {
    if (this.over) return '';
    const run = this.policeTodo();
    if (run) return run;
    if (this.call) return '전화를 받으세요';
    const job = this.assembling() || this.repairTodo();
    if (job) return job;
    const c = this.customers.find(x => x.state !== 'leaving') ?? this.pending.find(p => p.what === 'customer');
    if (c && this.shopClosed() && !c.group) return '셔터를 올려 손님을 받으세요';
    if (c) return this.heldGuns().includes(c.code) ? `손님에게 '${c.code}' 건네기` : this.stock.includes(c.code) ? `보관함에서 '${c.code}' 꺼내기` : `'${c.code}' 총이 필요하다`;
    if (this.heldGuns().length) return '총을 보관함에 넣기';
    if (this.bagCount()) return '부품 가방을 비밀 작업대로';
    return this.nextCall === Infinity ? '이웃이 찾아올 거예요' : '전화를 기다리는 중';
  }
}
