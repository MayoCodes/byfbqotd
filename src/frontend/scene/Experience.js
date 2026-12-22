import * as THREE from 'three';
import { gsap } from 'gsap';
import { Assets } from './Assets.js';
import { Frost } from './Frost.js';
import { SATWorld } from './SATWorld.js';
import { clamp } from './gesture.js';
import { normalizeScore, validScore } from '../score.js';
import { ScrollPacer, holdSeconds, wheelPixels } from './ScrollPacer.js';

const lengths = [0, 3.8, 4, 3.8, 4, 1];
const tones = ['loader', 'light', 'light', 'light', 'dark', 'light'];
const gradientFragment = `varying vec2 vUv; uniform float white;
vec3 color(float n){
vec3 c=vec3(212.,246.,235.)/255.;
c=mix(c,vec3(179.,222.,209.)/255.,smoothstep(.15855,.26169,n));
c=mix(c,vec3(145.,199.,183.)/255.,smoothstep(.26169,.36483,n));
c=mix(c,vec3(112.,175.,156.)/255.,smoothstep(.36483,.46797,n));
c=mix(c,vec3(78.,151.,130.)/255.,smoothstep(.46797,.57111,n));
c=mix(c,vec3(53.,111.,94.)/255.,smoothstep(.57111,.78555,n));
c=mix(c,vec3(28.,72.,57.)/255.,smoothstep(.78555,1.,n));return c;}
void main(){float n=length((vec2(vUv.x,1.-vUv.y)-vec2(.5,1.3))/vec2(1.267,1.434));gl_FragColor=vec4(mix(color(n),vec3(1.),white),1.);}`;

export class Experience {
  constructor(canvas, onState) {
    this.canvas = canvas; this.onState = onState; this.events = [];
    this.phase = 'loading'; this.stage = 0; this.pointer = new THREE.Vector2(); this.points = []; this.pressed = false; this.handTarget = new THREE.Vector3();
    try { this.goal = normalizeScore(sessionStorage.getItem('friprep:goal')); } catch { this.goal = 1500; }
    this.progress = 0; this.target = 0; this.scroll = 0; this.hold = 0; this.gestureFinish = 0; this.commitTravel = 0; this.holding = false; this.enabledAudio = true;
    this.committed = false;
    this.pacer = new ScrollPacer({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
    this.lastInput = performance.now(); this.time = performance.now(); this.lastNotify = 0; this.handMotion = { y: -3 };
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
    // Cap the backing store so the multi-pass scene stays at a steady frame rate on HiDPI screens.
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setClearColor(0, 0);
    this.renderer.autoClear = false;
    this.camera = new THREE.PerspectiveCamera(innerWidth <= 768 ? 40 : 30, innerWidth / innerHeight, .1, 30); this.camera.position.z = .5;
    this.scene = new THREE.Scene(); this.scene.add(this.camera);
    this.bgScene = new THREE.Scene(); this.bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.bgMaterial = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: gradientFragment, uniforms: { white: { value: 0 } }, depthWrite: false, depthTest: false });
    this.bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bgMaterial));
    this.sceneTarget = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType });
    this.assets = new Assets(this.renderer, p => { this.loadProgress = p; });
    this.world = new SATWorld(this.renderer, this.assets, this.camera); this.world.score = this.goal;
    this.audio = new Map();
    if (false) window.__FRIPREP_INSPECT__ = () => ({ phase: this.phase, stage: this.stage, progress: this.progress, goal: this.goal, hold: this.hold, committed: this.committed, handPose: this.world.handPose, reference: { visibleIcons: this.world.flow.first?.coinStates.filter(c => c.mesh.visible).length || 0, orbitAngle: this.world.flow.first?.angle, tunnel: this.world.flow.tunnel?.visible, clouds: this.world.flow.clouds?.group.visible }, pacing: { moving: this.pacer.moving, pending: this.pacer.pending, target: this.pacer.target } });
    this.bindEvents(); this.resize(); this.tick = this.tick.bind(this); this.frame = requestAnimationFrame(this.tick);
    this.ready = this.load().catch(error => { console.error(error); this.phase = 'error'; this.error = 'Unable to load the experience. Please reload.'; this.notify(); });
  }
  async load() {
    await Promise.all([document.fonts.load('16px "Supply Sans"'), document.fonts.load('16px "PP Supply Mono"')]);
    const [hand, matcap, frost, normal] = await Promise.all([
      this.assets.load('assets/onboarding/models/loader_hand.glb'), this.assets.load('assets/onboarding/textures/matcap-hand.webp'),
      this.assets.load('assets/onboarding/textures/frost.webp'), this.assets.load('assets/onboarding/textures/frost_normal.webp'), this.world.load(),
    ]);
    if (this.disposed) return;
    this.loaderHand = hand.scene; this.loaderHand.scale.setScalar(6);
    const material = new THREE.MeshMatcapMaterial({ matcap, side: THREE.DoubleSide, toneMapped: false });
    this.loaderHand.traverse(o => { o.frustumCulled = false; if (o.isMesh) o.material = material; });
    this.scene.add(this.loaderHand); this.handPos = new THREE.Vector3();
    this.frost = new Frost(this.renderer, frost, normal); this.frost.uniforms.uLoadProgress.value = 1;
    this.loadProgress = 1; this.phase = 'primed';
    gsap.to(this.handMotion, { y: 0, duration: .9, ease: 'power2.out' });
    this.notify();
    await new Promise(resolve => { this.readyTimer = setTimeout(resolve, 1000); });
    if (this.disposed) return;
    this.phase = 'ready'; this.notify();
    const initial = Number(location.hash.match(/stage=stage(\d)/)?.[1]);
    if (initial >= 1 && initial <= 5) await this.enterStage(initial);
    // Additional models are prefetched after the first interaction becomes ready.
    this.assets.load('assets/onboarding/models/human_hand_2.glb').catch(() => {});
    this.assets.load('assets/onboarding/models/camera_2.glb').catch(() => {});
  }
  bindEvents() {
    const on = (target, type, fn, options) => { target.addEventListener(type, fn, options); this.events.push(() => target.removeEventListener(type, fn, options)); };
    const pointer = e => this.pointer.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
    on(window, 'pointerdown', e => {
      if (e.target !== this.canvas && !e.target.closest?.('[data-score-pad]')) return;
      if (e.button !== 0) return;
      pointer(e); this.armAudio(); this.pressed = true; this.points = [];
      if (e.target === this.canvas) this.canvas.setPointerCapture(e.pointerId);
      this.dragStart = { x: e.clientX, y: e.clientY }; this.lastPointer = { ...this.dragStart };
      if (this.phase === 'ready') this.play('drag', 'fx_loader-drag.mp3', true, .255);
    });
    on(window, 'pointermove', e => {
      pointer(e);
      if (!this.pressed || this.pinching) return;
      if (e.pointerType === 'touch' && this.phase === 'active') {
        this.input((this.lastPointer.y - e.clientY) * 2);
      }
      this.lastPointer = { x: e.clientX, y: e.clientY };
    });
    const release = e => {
      if (!this.pressed) return;
      this.pressed = false; this.points = []; this.stop('drag');
      if (this.canvas.hasPointerCapture?.(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
      this.notify();
    };
    on(window, 'pointerup', release); on(window, 'pointercancel', release);
    on(window, 'wheel', e => {
      if (e.target.closest?.('input,textarea,[role="dialog"],.score-form')) return;
      e.preventDefault(); this.armAudio();
      this.input(wheelPixels(e, innerHeight));
    }, { passive: false });
    on(window, 'keydown', e => {
      if (/INPUT|TEXTAREA|BUTTON|A/.test(e.target.tagName)) return;
      if (this.phase === 'active' && ['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp'].includes(e.code)) {
        e.preventDefault(); this.input((e.code.includes('Down') ? 1 : -1) * innerHeight * .9);
      }
    });
    on(window, 'resize', () => this.resize());
    on(window, 'pagehide', () => this.save());
    on(document, 'visibilitychange', () => {
      if (document.hidden) { this.stopHold(); this.pacer.pause(performance.now()); this.save(); this.audio.forEach(a => a.pause()); }
      else if (this.enabledAudio && this.phase === 'active') this.playAmbient();
    });
  }
  input(delta) {
    if (this.phase !== 'active' || this.stage === 5 || this.menuOpen || this.holding) return;
    this.lastInput = performance.now(); this.pacer.input(delta, this.lastInput);
    this.target = this.pacer.target * this.stageLength();
  }
  stageLength() { return lengths[this.stage] * innerHeight * (innerWidth < 768 ? .7 : 1); }
  setGoal(score) {
    if (!validScore(score) || this.stage > 0) return;
    this.goal = Number(score); this.world.setScore(this.goal);
    try { sessionStorage.setItem('friprep:goal', String(this.goal)); } catch { /* Optional persistence. */ }
    this.notify();
  }
  completeScore(score) {
    if (this.phase !== 'ready' || !validScore(score)) return;
    this.setGoal(score);
    this.phase = 'reveal'; this.stop('drag'); this.play('complete', 'fx_loader.mp3', false, .8); this.notify();
    const u = this.frost.uniforms;
    this.reveal = gsap.timeline({ onComplete: () => this.enterStage(1) });
    this.reveal.to(u.uMelt, { value: 1.2, duration: 3.5, ease: 'power2.inOut' }, 0)
      .to(u.uCenterWhite, { value: 1.8, duration: 1.4, ease: 'power2.inOut' }, 0)
      .to(this.handMotion, { y: -3, duration: .9, ease: 'power2.in' }, 0)
      .to(this.bgMaterial.uniforms.white, { value: 1, duration: 3.5, ease: 'power2.inOut' }, 0)
      .to(this.frost.trailUniforms.uSpreadStep, { value: .04, duration: 3.5, ease: 'none' }, 0);
  }
  async enterStage(stage) {
    if (this.disposed) return;
    this.phase = 'transition'; this.stage = stage; this.hold = 0; this.gestureFinish = 0; this.commitTravel = 0; this.holding = false; this.progress = 0; this.target = 0; this.scroll = 0; this.notify();
    this.pacer.reset(stage, performance.now());
    if (this.loaderHand) this.loaderHand.visible = false;
    await this.world.enter(stage);
    if (this.disposed) return;
    this.phase = 'active'; this.lastInput = performance.now(); this.playAmbient(); this.save(); this.notify();
  }
  async navigate(stage) {
    if (this.stage === 0 || this.phase !== 'active') return;
    this.play('click', 'fx_click.mp3', false, .5); await this.enterStage(stage);
  }
  startHold() {
    if (this.phase !== 'active' || this.progress < .95 || ![3, 4].includes(this.stage)) return;
    this.armAudio(); this.holding = true; this.play('hold', 'fx_hold-button.mp3', false, .5);
  }
  stopHold() { this.holding = false; this.stop('hold'); }
  advance() {
    if (this.phase !== 'active' || ![3, 4].includes(this.stage)) return;
    const next = this.stage + 1;
    if (this.stage === 4) this.committed = true;
    this.phase = this.stage === 4 ? 'commit-travel' : 'hold-complete'; this.holding = false; this.hold = 1; this.stop('hold'); this.notify();
    // Let the visitor actually see the finished gesture before the title lands.
    this.gate = this.stage === 3
      ? gsap.to(this, { gestureFinish: 1, duration: .45, ease: 'power2.inOut', onComplete: () => this.enterStage(next) })
      : gsap.to(this, { commitTravel: 1, duration: 3, ease: 'none', onComplete: () => this.enterStage(next) });
  }
  play(id, file, loop = false, volume = .5) {
    let audio = this.audio.get(id);
    if (!audio) { audio = new Audio('/assets/onboarding/audio/' + file); audio.loop = loop; this.audio.set(id, audio); }
    audio.volume = volume;
    if (this.enabledAudio) audio.play().catch(() => {});
    return audio;
  }
  stop(id) { const a = this.audio.get(id); if (a) { a.pause(); a.currentTime = 0; } }
  armAudio() { this.audioArmed = true; if (this.phase === 'active') this.playAmbient(); }
  playAmbient() {
    const file = this.stage === 1 ? 'amb_stage1.mp3' : this.stage < 4 ? 'amb_stage2-3.mp3' : this.stage === 4 ? 'amb_stage4-5.mp3' : 'amb_stage5.mp3';
    if (this.ambientFile === file) { const a = this.audio.get('ambient'); if (this.enabledAudio && this.audioArmed && a?.paused) a.play().catch(() => {}); return; }
    this.stop('ambient'); this.audio.delete('ambient'); this.ambientFile = file;
    if (this.audioArmed) this.play('ambient', file, true, .55);
  }
  toggleAudio() { this.enabledAudio = !this.enabledAudio; if (!this.enabledAudio) this.audio.forEach(a => a.pause()); else { this.audioArmed = true; this.playAmbient(); } this.notify(); }
  save() { if (!this.restarting) { try { sessionStorage.setItem('friprep:goal', String(this.goal)); } catch { /* Optional persistence. */ } } }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h; this.camera.fov = w <= 768 ? 40 : 30; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h); this.sceneTarget.setSize(w, h); this.frost?.resize(w, h); this.world?.resize(w, h);
  }
  tick(now) {
    if (this.disposed) return;
    if (document.hidden) { this.time = now; this.pacer.pause(now); this.frame = requestAnimationFrame(this.tick); return; }
    const elapsed = Math.min(.15, (now - this.time) / 1000), dt = Math.min(.05, elapsed); this.time = now;
    this.renderer.setRenderTarget(this.sceneTarget); this.renderer.clear();
    if (['loading', 'primed', 'ready', 'reveal'].includes(this.phase)) {
      this.renderer.render(this.bgScene, this.bgCamera);
      if (this.loaderHand) {
        const target = this.handTarget.set(this.pointer.x, this.pointer.y, .5).unproject(this.camera).sub(this.camera.position).normalize().multiplyScalar(2).add(this.camera.position);
        this.handPos.lerp(target, 1 - Math.exp(-13 * dt)); this.loaderHand.position.copy(this.handPos); this.loaderHand.position.y += this.handMotion.y;
        this.renderer.render(this.scene, this.camera);
      }
      if (this.frost) this.frost.render(this.sceneTarget.texture, this.pointer, this.pressed, dt, this.phase === 'reveal');
      else { this.renderer.setRenderTarget(null); this.renderer.render(this.bgScene, this.bgCamera); }
    } else if (this.world.stage) {
      this.renderer.setRenderTarget(null); this.renderer.setClearColor(this.stage === 1 || this.stage === 4 ? 0xffffff : 0x203b30, 1); this.renderer.clear();
      if (this.phase === 'active') {
        if (!this.menuOpen && !this.holding) this.progress = this.pacer.update(now);
        else this.pacer.pause(now);
        this.scroll = this.progress * this.stageLength();
        if (this.holding) { this.hold = clamp(this.hold + elapsed / holdSeconds(this.stage)); if (this.hold >= 1) this.advance(); }
        else this.hold = Math.max(0, this.hold - dt * 2);
        if ([1, 2].includes(this.stage) && this.progress >= .999) this.enterStage(this.stage + 1);
      }
      this.world.update(this.progress, now / 1000, dt, this.pointer, this.hold, this.gestureFinish, this.commitTravel, this.phase === 'commit-travel'); this.world.render();
    }
    // Lightweight compositor writes follow every rendered frame; copy updates do not.
    if (this.progressBar) this.progressBar.style.transform = `scaleX(${this.stage === 5 ? 1 : (this.stage - 1 + this.progress) / 5})`;
    if (this.holdRing) this.holdRing.style.strokeDashoffset = 289 * (1 - this.hold);
    if (now - this.lastNotify > 70) { this.notify(); this.lastNotify = now; }
    this.frame = requestAnimationFrame(this.tick);
  }
  notify() {
    this.onState({ phase: this.phase, stage: this.stage, goal: this.goal, progress: this.progress, hold: this.hold, holding: this.holding,
      committed: this.committed,
      endingIntro: this.stage === 5 && performance.now() / 1000 - this.world.flow.entry < 1.2,
      pressed: this.pressed, audio: this.enabledAudio, loading: this.loadProgress || 0, theme: tones[this.stage],
      gliding: this.pacer.moving,
      idle: performance.now() - this.lastInput > 3000, error: this.error, xp: this.stage ? Math.round(100 + (this.stage - 1 + this.progress) * 200) : 0 });
  }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.frame); this.events.forEach(off => off()); this.reveal?.kill(); this.gate?.kill(); gsap.killTweensOf(this.handMotion);
    clearTimeout(this.readyTimer);
    this.audio.forEach(a => { a.pause(); a.src = ''; }); this.world.dispose(); this.frost?.dispose(); this.assets.dispose();
    this.sceneTarget.dispose(); this.scene.traverse(o => { o.geometry?.dispose(); if (o.material) o.material.dispose(); }); this.renderer.dispose();
  }
}
