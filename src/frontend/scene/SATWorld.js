import * as THREE from 'three';
import { createHands } from './Hands.js';
import { range } from './gesture.js';
import { handTimeline } from './ScrollPacer.js';
import { realitySceneBlend } from './HoldMotion.js';
import { ReferenceFlow } from './ReferenceFlow.js';

const vertex = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export class SATWorld {
  constructor(renderer, assets, camera) {
    this.renderer = renderer; this.assets = assets; this.camera = camera; this.stage = 0; this.score = 1500;
    this.scene = new THREE.Scene(); this.groups = new Map();
    this.position = new THREE.Vector3(); this.rotation = new THREE.Quaternion();
    this.smoothedPosition = new THREE.Vector3(); this.smoothedRotation = new THREE.Quaternion();
    this.focus = new THREE.Vector3(); this.focusTip = new THREE.Vector3(); this.focusDelta = new THREE.Vector3();
    this.right = new THREE.Vector3(); this.up = new THREE.Vector3();
    this.target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType });
    this.screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene = new THREE.Scene();
    this.post = new THREE.ShaderMaterial({ vertexShader: vertex, depthTest: false, depthWrite: false, uniforms: {
      image: { value: this.target.texture }, shatter: { value: null }, shatterOpacity: { value: 0 }, whiteout: { value: 0 }, whiteReveal: { value: 0 }, viewportAspect: { value: innerWidth / innerHeight },
    }, fragmentShader: `varying vec2 vUv;uniform sampler2D image;uniform sampler2D shatter;uniform float shatterOpacity;uniform float whiteout;uniform float whiteReveal;uniform float viewportAspect;
      void main(){vec3 c=texture2D(image,vUv).rgb;vec4 s=texture2D(shatter,vUv);c=mix(c,s.rgb,s.a*shatterOpacity);
      c=clamp(c,0.,1.);c=mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,vec3(lessThan(c,vec3(.0031308))));
      vec2 q=vUv-.5;q.x*=viewportAspect;float mask=whiteReveal>0.?1.-smoothstep(whiteReveal-4.,whiteReveal,length(q)*2.):0.;
      gl_FragColor=vec4(mix(c,vec3(1.),max(whiteout,mask)),1.);}` });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.flow = new ReferenceFlow(renderer, assets, camera, this.scene);
  }
  async load() {
    const [human, matcap, fancy, hand, camera1, hand2, camera2] = await Promise.all([
      'assets/onboarding/atlases/human_hands.ktx2', 'assets/onboarding/textures/matcap-hand.webp', 'assets/onboarding/models/fancy_hand_2.glb',
      'assets/onboarding/models/human_hand_1.glb', 'assets/onboarding/models/camera_1.glb', 'assets/onboarding/models/human_hand_2.glb', 'assets/onboarding/models/camera_2.glb',
    ].map(p => this.assets.load(p)));
    const one = createHands([fancy, hand, camera1], human, matcap), two = createHands([hand2, camera2], human, matcap, true);
    this.groups.set(1, one); this.groups.set(2, two);
    one.models[0].group.traverse(node => {
      if (node.isMesh && !this.iconAnchor) this.iconAnchor = node;
      if (!node.isBone) return;
      if (node.name.startsWith('DEF-hand')) this.focusPalmBone = node;
      if (/middle.*03/.test(node.name)) this.focusTipBone = node;
    });
    for (const g of this.groups.values()) { this.scene.add(g.group); g.group.visible = false; }
    await this.flow.load();
    this.post.uniforms.shatter.value = this.flow.glassTarget.texture;
  }
  setScore(score) { this.score = score; }
  async enter(stage) {
    this.stage = stage; this.entryTime = performance.now() / 1000; this.lastStage = 0;
    this.camera.far = 30; this.camera.updateProjectionMatrix(); this.flow.enter(stage);
  }
  update(progress, now, dt, pointer, hold = 0, finish = 0, travel = 0, travelling = false) {
    const shatterEntry = this.stage === 4 && now - this.entryTime < .45;
    const blend = this.stage === 4 ? realitySceneBlend(progress) : 0;
    const id = this.stage < 4 || shatterEntry ? 1 : this.stage === 4 && blend < 1 ? 2 : 0;
    this.groups.forEach((g, key) => { g.group.visible = key === id; g.setOpacity(this.stage === 4 ? 1 - blend : 1); });
    const model = this.groups.get(id);
    if (!model) this.handPose = null;
    if (model) {
      const p = id === 1 ? handTimeline(this.stage, progress, hold, finish) : .29 + range(progress, 0, .5) * .64;
      this.handPose = p; model.scrub(p);
      if (model.referenceCamera) {
        model.referenceCamera.getWorldPosition(this.position); model.referenceCamera.getWorldQuaternion(this.rotation);
        const focusAmount = innerWidth < 768 && this.stage === 3 ? range(hold, .02, .45) : 0;
        if (focusAmount && this.focusPalmBone && this.focusTipBone) {
          this.focusPalmBone.getWorldPosition(this.focus); this.focusTipBone.getWorldPosition(this.focusTip);
          this.focus.lerp(this.focusTip, .5); this.focusDelta.copy(this.focus).sub(this.position);
          this.right.set(1, 0, 0).applyQuaternion(this.rotation); this.up.set(0, 1, 0).applyQuaternion(this.rotation);
          this.position.addScaledVector(this.right, this.focusDelta.dot(this.right) * focusAmount);
          this.position.addScaledVector(this.up, this.focusDelta.dot(this.up) * focusAmount);
        }
        if (this.lastStage !== this.stage) { this.smoothedPosition.copy(this.position); this.smoothedRotation.copy(this.rotation); }
        const alpha = 1 - Math.exp(-8 * dt); this.smoothedPosition.lerp(this.position, alpha); this.smoothedRotation.slerp(this.rotation, alpha);
        this.camera.position.copy(this.smoothedPosition); this.camera.quaternion.copy(this.smoothedRotation);
        this.camera.position.x += pointer.x * .00035; this.camera.position.y += pointer.y * .00035;
        if (this.stage === 4) {
          this.flow.handCameraPosition.copy(this.camera.position); this.flow.handCameraRotation.copy(this.camera.quaternion);
        }
      }
    }
    this.flow.update(this.stage, progress, hold, now, dt, this.iconAnchor, pointer, travel, travelling);
    this.post.uniforms.shatterOpacity.value = this.flow.shatterOpacity;
    this.post.uniforms.whiteout.value = this.flow.whiteout;
    this.post.uniforms.whiteReveal.value = this.flow.whiteReveal || 0;
    this.lastStage = this.stage;
  }
  render() {
    this.renderer.setRenderTarget(this.target); this.renderer.clear();
    this.flow.renderBackground(); this.renderer.render(this.scene, this.camera);
    this.flow.renderShatter(); this.renderer.setRenderTarget(null); this.renderer.render(this.postScene, this.screenCamera);
  }
  resize(w, h) { this.target?.setSize(w, h); this.flow?.resize(w, h); this.post.uniforms.viewportAspect.value = w / h; }
  dispose() {
    this.groups.forEach(g => g.dispose()); this.flow.dispose(); this.target.dispose(); this.post.dispose(); this.postScene.children[0].geometry.dispose();
  }
}
