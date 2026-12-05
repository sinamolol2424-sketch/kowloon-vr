// 경찰에게 붙잡혔을 때: 경찰이 달려들어 손전등을 비추며 멱살을 잡는다 → 3.5초 버둥거려 뿌리칠 기회(한 판에 한 번)
// → 내 두 손이 앞으로 끌려 나오고 수갑이 하나씩 철컥 → 밀쳐짐 → 암전 → 플래시 → 다음 날 신문
import * as THREE from 'three';
import { sound } from './ui.js';
import { makeHand } from './hands.js';

export const CUFF = { scale: 0.06, ring: -0.2, chainLen: 1.37, wrist: 0.07, lock: 1.0, tilt: 0 };   // 수갑 모델 크기(모델 단위 → m), 고리 높이 보정, 사슬 길이, 주먹에서 손목까지(m), 자물쇠 위치, 기울기
export const ARREST = { struggle: 3.5, presses: 12, grab: 0.9, cuff: 3.2, reach: 1.0 };
const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const SERIF = '"Nanum Myeongjo", "AppleMyungjo", "Batang", serif';
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const ease = t => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3);
const SHOUTS = ['“꼼짝 마! 경찰이다!”', '“움직이지 마!”', '“손 들어!”'];

export class Arrest {
  /** env: { scene, camera, game, police, repair, say, buzz, feet(), ground(p), xr(), onFree(), end(text) } */
  constructor(env) {
    Object.assign(this, env);
    // 신문 (가운데 큰 판)
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1200; this.canvas.height = 900;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.board = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, fog: false, depthTest: false }));
    this.board.position.set(0, -0.02, -1.45);
    this.board.renderOrder = 998;
    this.board.visible = false;
    this.camera.add(this.board);
    // 버둥거리기 게이지 (아래쪽 작은 띠 — 경찰 얼굴을 가리지 않게)
    this.barCanvas = document.createElement('canvas');
    this.barCanvas.width = 1024; this.barCanvas.height = 220;
    this.barTex = new THREE.CanvasTexture(this.barCanvas);
    this.barTex.colorSpace = THREE.SRGBColorSpace;
    this.bar = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.133), new THREE.MeshBasicMaterial({ map: this.barTex, transparent: true, toneMapped: false, fog: false, depthTest: false }));
    this.bar.position.set(0, -0.3, -0.95);
    this.bar.renderOrder = 998;
    this.bar.visible = false;
    this.camera.add(this.bar);
    // 화면 덮개: 흰 플래시 / 검은 암전 / 붉은 충격
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, fog: false }));
    this.flash.renderOrder = 1000;
    this.camera.add(this.flash);
    this.buildHands();
    this.buildTorch();
    this.reset();
  }

  /** 내 두 팔·손, 수갑 두 짝, 경찰 장갑 손 (카메라에 붙어 화면 아래에 보인다) */
  buildHands() {
    const fx = this.fx = new THREE.Group();
    fx.visible = false;
    this.camera.add(fx);
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x3a3630, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0x9c6f52, roughness: 0.75 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xd8dce0, metalness: 0.7, roughness: 0.25, emissive: 0x30343a });
    const glove = new THREE.MeshStandardMaterial({ color: 0x1b1814, roughness: 0.6 });
    this.arms = [-1, 1].map(side => {
      const arm = new THREE.Group();
      const sl = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.34, 6, 14), sleeve);
      sl.rotation.x = Math.PI / 2; sl.position.z = 0.27;
      const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.031, 0.08, 6, 12), skin);
      wrist.rotation.x = Math.PI / 2; wrist.position.z = 0.03;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skin);    // 주먹
      hand.scale.set(0.048, 0.036, 0.058); hand.position.set(0, 0, -0.06);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.035, 4, 8), skin);
      thumb.rotation.x = Math.PI / 2; thumb.position.set(-side * 0.038, 0.016, -0.06);
      const model = this.hands?.[side < 0 ? 'L' : 'R'];
      if (model) {                                   // 주인공 모델의 팔뚝·손 (원점 = 주먹 가운데, 팔뚝 +Z)
        const h = makeHand(model);
        h.position.z = -0.06;
        h.userData.pose?.(0.85);                       // 수갑 찬 손은 주먹을 꽉 쥔다
        arm.add(h);
      } else arm.add(sl, wrist, hand, thumb);
      arm.userData.side = side;
      fx.add(arm);
      return arm;
    });
    const kit = this.cuffKit;                       // 수갑 모델 (cuffs.glb: 닫힌 cuff_a · 열린 cuff_b · 사슬 chain), 없으면 고리 도형
    const part = name => {
      const o = kit?.getObjectByName(name);
      if (!o) return null;
      const c = o.clone();
      c.position.set(0, 0, 0);
      c.traverse(m => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = false; } });
      return c;
    };
    this.cuffs = this.arms.map(() => {
      const closed = part('cuff_a'), open = part('cuff_b');
      if (!closed || !open) {
        const c = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.011, 10, 28), metal);
        fx.add(c);
        return c;
      }
      const c = new THREE.Group();
      for (const m of [closed, open]) { m.scale.setScalar(CUFF.scale); c.add(m); }
      closed.position.y = -CUFF.ring * CUFF.scale;  // 고리 가운데가 손목에 오게 (자물쇠 상자는 아래)
      open.visible = false;
      c.userData = { closed, open };
      fx.add(c);
      return c;
    });
    this.chainModel = part('chain');
    if (this.chainModel) fx.add(this.chainModel);
    this.chain = Array.from({ length: 3 }, (_, i) => {
      const l = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0045, 6, 12), metal);
      l.rotation.y = i % 2 ? Math.PI / 2 : 0;
      fx.add(l);
      return l;
    });
    this.glove = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.11), glove);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.03, 0.07), glove);
    fingers.position.set(0, -0.012, -0.08); fingers.rotation.x = 0.5;
    const cuffSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0x4d5a3c, roughness: 0.85 }));
    cuffSleeve.rotation.x = Math.PI / 2; cuffSleeve.position.z = -0.2;   // 소매는 경찰 쪽(앞)으로
    this.glove.add(palm, fingers, cuffSleeve);
    fx.add(this.glove);
    this.fxLight = new THREE.PointLight(0xffe6c4, 0.9, 1.6, 1.5);   // 손전등 빛이 손을 비춘다
    this.fxLight.position.set(0.2, 0.15, -0.3);
    fx.add(this.fxLight);
  }
  /** 경찰 손전등: 몸통·눈부신 빛·스포트라이트 */
  buildTorch() {
    const t = this.torch = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0x15130f, metalness: 0.6, roughness: 0.4 }));
    body.rotation.x = Math.PI / 2;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshBasicMaterial({ color: 0xfff6dd, toneMapped: false }));
    lens.position.z = -0.101; lens.rotation.y = Math.PI;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,250,235,1)'); r.addColorStop(0.18, 'rgba(255,240,200,.85)'); r.addColorStop(0.5, 'rgba(255,220,160,.22)'); r.addColorStop(1, 'rgba(255,210,150,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    this.glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
    this.glare.scale.setScalar(0.6);
    this.glare.position.z = -0.12;
    this.glare.renderOrder = 997;
    this.spot = new THREE.SpotLight(0xfff0d0, 30, 9, 0.45, 0.6, 1.2);
    this.spot.target.position.set(0, 0, -1);
    t.add(body, lens, this.glare, this.spot, this.spot.target);
    t.visible = false;
    this.scene.add(t);
  }

  reset() {
    this.state = null; this.used = false; this.board.visible = false; this.bar.visible = false;
    this.flash.material.opacity = 0; this.flash.material.color.set(0xffffff);
    this.fx.visible = false; this.torch.visible = false;
    if (this.cop) this.cop.body.extra = null;
    if (this.mate) this.mate.body.extra = null;
    this.cop = this.mate = null;
    this.shake = 0;
  }
  get active() { return !!this.state && this.state !== 'paper'; }
  get paper() { return this.state === 'paper'; }

  /** 경찰이 붙잡았을 때 (police.setOver('체포', …) 대신) */
  catch(text) {
    if (this.state) return;
    this.text = text;
    const me = this.feet(), cops = [...this.police.cops].filter(c => Math.abs(c.pos.y - me.y) < 3).sort((a, b) => a.pos.distanceTo(me) - b.pos.distanceTo(me));
    for (const c of this.police.cops) c.pause = Math.max(c.pause ?? 0, 30);
    this.cop = cops[0] ?? null;
    this.mate = cops[1] && cops[1].pos.distanceTo(me) < 14 ? cops[1] : null;
    // 경찰이 설 자리: 내가 보는 쪽 앞 (벽 안이면 조금 더 가깝게)
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    if (fwd.lengthSq() < 0.5) fwd.set(0, 0, -1);
    this.fwd = fwd;
    if (this.cop) {
      this.from = this.cop.pos.clone();
      this.to = null;
      for (const d of [ARREST.reach, 0.8, 0.6]) {
        const p = me.clone().addScaledVector(fwd, d), y = this.ground(p);
        if (y !== null) { this.to = p.setY(y); break; }
      }
      this.to ??= me.clone().addScaledVector(fwd, 0.55);
      this.cop.body.extra = b => this.copPose(b, this.cop === this.mate ? 0 : 1);
      this.cop.cover = 0; this.cop.body.duck = 0;
    }
    if (this.mate) {
      this.mateFrom = this.mate.pos.clone();
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
      const p = me.clone().addScaledVector(fwd, 1.1).addScaledVector(side, 0.9), y = this.ground(p);
      this.mateTo = y !== null ? p.setY(y) : null;
      this.mate.body.extra = b => this.matePose(b);
    }
    sound('whistle');
    setTimeout(() => sound('bump'), 380);
    this.buzz(1, 300);
    this.say(SHOUTS[Math.floor(Math.random() * SHOUTS.length)], 'bad');
    this.state = 'grab';
    this.t = 0; this.n = 0; this.k = 0; this.shake = 0.6;
    this.torch.visible = !!this.cop;
  }
  /** 버둥거리기: E·클릭·그립·방아쇠 연타 */
  press() {
    if (this.state !== 'struggle') return;
    this.n++;
    this.shake = Math.min(1, this.shake + 0.35);
    sound(this.n % 3 ? 'pick' : 'bump');
    this.buzz(0.6, 50);
    if (this.n < ARREST.presses) return;
    this.used = true;
    this.state = null;
    this.bar.visible = false;
    this.torch.visible = false;
    if (this.cop) { this.cop.body.extra = null; this.cop.body.stagger = 0.7; this.cop.pos.addScaledVector(this.fwd, 0.35); }   // 경찰이 뒤로 휘청
    if (this.mate) this.mate.body.extra = null;
    for (const c of this.police.cops) c.pause = 0;
    this.cop = this.mate = null;
    sound('good');
    this.onFree();
  }
  cuff() {
    this.state = 'cuff';
    this.t = 0;
    this.bar.visible = false;
    this.fx.visible = true;
    this.snapped = [false, false];
    this.shoved = false;
    this.say('“두 손 앞으로 내!”', 'bad');
  }

  /** 붙잡는 경찰: 왼손 손전등을 내 얼굴에, 오른손은 멱살(수갑 땐 손목 쪽으로) */
  copPose(b) {
    const k = this.k, cuffing = this.state === 'cuff' ? ease(this.t / 0.6) : 0, wob = this.state === 'struggle' ? Math.sin(this.t * 31) * 6 * this.shake : 0;
    b.bend('UpperArmL', -78 * k, X); b.bend('LowerArmL', -18 * k, X); b.bend('UpperArmL', 18 * k, Z);
    b.bend('UpperArmR', (-88 + 30 * cuffing) * k + wob, X); b.bend('LowerArmR', (-8 - 30 * cuffing) * k, X); b.bend('UpperArmR', -12 * k, Z);
    b.bend('Spine', 6 * k + 14 * cuffing, X);
    b.bend('Head', -4 * k + 10 * cuffing, X);
  }
  /** 옆에서 달려오는 경찰: 곤봉 든 것처럼 팔을 든다 */
  matePose(b) {
    const k = ease(this.t / 1.2);
    b.bend('UpperArmR', -60 * k, X); b.bend('LowerArmR', -70 * k, X);
    b.bend('UpperArmL', -30 * k, X);
  }

  tick(dt) {
    if (!this.state) return;
    this.t += dt;
    const me = this.feet();
    this.shake = Math.max(0, this.shake - dt * 1.6);
    if (this.state === 'grab' || this.state === 'struggle' || this.state === 'cuff') {
      if (this.cop) {
        const c = this.cop;
        if (this.state === 'grab') {
          const a = ease(this.t / ARREST.grab);
          c.pos.lerpVectors(this.from, this.to, a);
          c.moving = a < 0.98;
          c.body.phase += dt * 14;
          this.k = a;
        } else this.k = 1;
        c.look(me, dt * 3);
        c.body.group.rotation.y = Math.atan2(me.x - c.pos.x, me.z - c.pos.z);
        c.animate(dt);
        this.aimTorch(c);
      }
      if (this.mate && this.mateTo) {
        const m = this.mate, a = ease(this.t / 1.2);
        if (this.state === 'grab' || this.t < 1.2) { m.pos.lerpVectors(this.mateFrom, this.mateTo, this.state === 'grab' ? a : 1); m.moving = a < 0.98; m.body.phase += dt * 16; }
        m.body.group.rotation.y = Math.atan2(me.x - m.pos.x, me.z - m.pos.z);
        m.animate(dt);
      }
      for (const c of this.police.cops) if (c !== this.cop && c !== this.mate) c.animate(dt);
    }
    if (this.state === 'grab' && this.t >= ARREST.grab) {
      this.buzz(1, 200);
      sound('thud');
      this.shake = 1;
      if (this.used || !this.cop) this.cuff();
      else { this.state = 'struggle'; this.t = 0; this.bar.visible = true; }
    } else if (this.state === 'struggle') {
      this.drawStruggle();
      if (this.t >= ARREST.struggle) this.cuff();
    } else if (this.state === 'cuff') {
      this.tickCuff(dt);
      if (this.t >= ARREST.cuff) {
        this.state = 'paper';
        this.t = 0;
        this.fx.visible = false;
        this.torch.visible = false;
        this.flash.material.color.set(0xffffff);
        this.flash.material.opacity = 1;          // 범인 사진 플래시
        sound('snap');
        this.drawPaper();
        this.board.visible = true;
        this.end(this.text);
      }
    }
    if (this.state !== 'cuff' && this.flash.material.opacity > 0) this.flash.material.opacity = Math.max(0, this.flash.material.opacity - dt * 1.6);
  }
  /** 손전등을 경찰 왼손에 두고 내 얼굴로 */
  aimTorch(c) {
    const h = c.body.bones.HandL;
    if (!h) return;
    const p = h.getWorldPosition(new THREE.Vector3()), eye = this.camera.getWorldPosition(new THREE.Vector3());
    this.torch.position.copy(p).add(new THREE.Vector3(0, 0.04, 0));
    this.torch.lookAt(eye);
    this.torch.rotateY(Math.PI);                    // 손전등 앞(-Z)이 내 얼굴로
    this.glare.material.opacity = 0.75 + Math.sin(this.t * 9) * 0.08;
  }
  /** 수갑: 0~0.5 두 손이 끌려 나옴 → 1.0 왼쪽 철컥 → 1.6 오른쪽 철컥 → 2.2 밀쳐짐 → 2.7~ 암전 */
  tickCuff() {
    const t = this.t;
    const up = ease(t / 0.5);
    const wrist = side => new THREE.Vector3(side * 0.06, -0.16, -0.43);
    for (const arm of this.arms) {
      const sd = arm.userData.side, w = wrist(sd);
      arm.position.set(w.x + sd * 0.12 * (1 - up), w.y - 0.25 * (1 - up), w.z + 0.05 * (1 - up));
      arm.rotation.set(0.6, -sd * 0.3, sd * 0.15);   // 팔뚝이 화면 아래에서 올라온다
      if (this.shoved) arm.position.y -= Math.min(0.2, (t - 2.2) * 0.5);
    }
    const tremble = Math.sin(t * 40) * 0.003;
    this.arms[0].position.y += tremble; this.arms[1].position.y -= tremble;
    // 수갑 한 짝씩: 경찰 손에 들려 오다가 손목에서 철컥
    const times = [1.0, 1.6];
    this.cuffs.forEach((cuf, i) => {
      const arm = this.arms[i], at = arm.position.clone().add(new THREE.Vector3(0, 0, CUFF.wrist).applyEuler(arm.rotation));
      const k = ease((t - (times[i] - 0.45)) / 0.45);
      const from = new THREE.Vector3(0.18, -0.05, -0.75);
      cuf.position.lerpVectors(from, at, k);
      cuf.rotation.copy(arm.rotation);
      if (cuf.userData.closed) cuf.rotateX(CUFF.tilt);
      cuf.scale.setScalar(this.snapped[i] ? 1 : 1.35 - 0.35 * k);
      cuf.visible = t > times[i] - 0.5;
      if (cuf.userData.closed) { cuf.userData.closed.visible = this.snapped[i]; cuf.userData.open.visible = !this.snapped[i]; }   // 경찰 손에서는 열린 수갑, 철컥 하면 닫힌다
      if (!this.snapped[i] && t >= times[i]) {
        this.snapped[i] = true;
        sound('cuff');
        this.buzz(0.8, 120);
        if (i === 1) this.say('철컥 — 수갑이 채워졌다', 'bad');
      }
    });
    // 수갑 사이 쇠사슬
    const a = this.cuffs[0].position, b = this.cuffs[1].position;
    this.chain.forEach((l, i) => { l.position.lerpVectors(a, b, (i + 1) / 4); l.position.y -= 0.012 * Math.sin((i + 1) / 4 * Math.PI); l.visible = !this.chainModel && this.cuffs[1].visible && this.cuffs[0].visible; });
    if (this.chainModel) {                          // 수갑 모델의 사슬: 두 자물쇠 상자 사이를 잇는다
      const lock = c => new THREE.Vector3(0, -CUFF.lock * CUFF.scale, 0).applyQuaternion(c.quaternion).multiplyScalar(c.scale.x).add(c.position);
      const p = lock(this.cuffs[0]), q = lock(this.cuffs[1]), d = q.clone().sub(p);
      const m = this.chainModel;
      m.visible = this.cuffs[1].visible && this.cuffs[0].visible;
      m.position.copy(p).add(q).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      m.scale.set(CUFF.scale, Math.max(0.2, d.length()) / CUFF.chainLen, CUFF.scale);
    }
    // 경찰 장갑 손: 지금 채우는 수갑을 쥐고 있다
    const cur = t < times[0] ? 0 : 1, cuf = this.cuffs[cur];
    this.glove.visible = t > 0.4 && t < 2.0;
    this.glove.position.copy(cuf.position).add(new THREE.Vector3(0.06, 0.035, -0.05));
    this.glove.rotation.set(-0.35, -0.6, 0.2);
    // 밀쳐짐 → 암전
    if (!this.shoved && t >= 2.2) {
      this.shoved = true;
      sound('thud');
      this.buzz(1, 250);
      this.shake = 1;
      this.say('“가자. 넌 이제 끝이야.”', 'bad');
    }
    if (t > 2.6) { this.flash.material.color.set(0x000000); this.flash.material.opacity = Math.min(1, (t - 2.6) / 0.5); }
  }
  /** PC: 카메라 흔들림·밀쳐질 때 기울기 (VR 에서는 멀미 때문에 하지 않는다) */
  view(camera) {
    if (!this.state || this.state === 'paper' || this.xr()) return;
    const s = this.shake * 0.035;
    camera.rotation.x += (Math.random() - 0.5) * s;
    camera.rotation.y += (Math.random() - 0.5) * s;
    if (this.state === 'cuff') {
      const down = ease((this.t - 0.1) / 0.5) * 0.28 + (this.shoved ? ease((this.t - 2.2) / 0.35) * 0.35 : 0);
      camera.rotation.x -= down;
      if (this.shoved) camera.rotation.z += ease((this.t - 2.2) / 0.35) * 0.22;
    }
  }

  drawStruggle() {
    const c = this.barCanvas.getContext('2d'), W = 1024, H = 220, k = Math.min(1, this.n / ARREST.presses), left = Math.max(0, ARREST.struggle - this.t);
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(40,6,4,.72)'; c.beginPath(); c.roundRect(0, 0, W, H, 26); c.fill();
    c.textAlign = 'center'; c.fillStyle = '#fff0e0';
    c.font = `bold 56px ${FONT}`; c.fillText('버둥거려라!', W / 2, 66);
    c.font = `500 32px ${FONT}`; c.fillStyle = '#ffd0c0';
    c.fillText(this.xr() ? '그립·방아쇠 연타 (에뮬레이터: F·Space)' : 'E 또는 클릭 연타', W / 2, 112);
    c.fillStyle = '#3a1410'; c.fillRect(110, 140, 700, 46);
    c.fillStyle = k >= 1 ? '#9dff8a' : '#ffb84d'; c.fillRect(110, 140, 700 * k, 46);
    c.strokeStyle = '#fff0e0'; c.lineWidth = 4; c.strokeRect(110, 140, 700, 46);
    c.fillStyle = '#fff0e0'; c.font = `bold 40px ${FONT}`; c.textAlign = 'left'; c.fillText(`${left.toFixed(1)}초`, 840, 178);
    this.barTex.needsUpdate = true;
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
