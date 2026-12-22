import * as THREE from 'three';
import { AnimatedModel } from './Assets.js';
import { TextAtlas, stage1Slots } from './TextAtlas.js';
import { clamp, range } from './gesture.js';
import { StageOne } from './StageOne.js';

export class World {
  constructor(renderer, assets, camera, config) {
    this.renderer = renderer; this.assets = assets; this.camera = camera; this.config = config;
    this.scene = new THREE.Scene(); this.scene.add(new THREE.AmbientLight(0xffffff, 2));
    this.groups = new Map(); this.stage = 0; this.pan = new THREE.Vector2(); this.zoom = 2.2;
    this.targetPan = new THREE.Vector2(); this.targetZoom = 2.2;
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion();
    this.renderTarget = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType });
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.postScene = new THREE.Scene();
    this.postMaterial = new THREE.ShaderMaterial({ depthWrite: false, depthTest: false,
      uniforms: { image: { value: this.renderTarget.texture } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D image;varying vec2 vUv;void main(){vec4 c=texture2D(image,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));vec3 a=mix(vec3(l),c.rgb,1.08);a=clamp(a,0.,1.);a=mix(1.055*pow(a,vec3(1./2.4))-.055,a*12.92,vec3(lessThan(a,vec3(.0031308))));gl_FragColor=vec4(a,1.);}` });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial));
  }
  async load() {
    const [atlas, human, matcap, fancy, hand, cam] = await Promise.all([
      this.assets.load('assets/onboarding/atlases/texts.ktx2'), this.assets.load('assets/onboarding/atlases/human_hands.ktx2'), this.assets.load('assets/onboarding/textures/matcap-hand.webp'),
      this.assets.load('assets/onboarding/models/fancy_hand_2.glb'), this.assets.load('assets/onboarding/models/human_hand_1.glb'), this.assets.load('assets/onboarding/models/camera_1.glb'),
    ]);
    this.atlas = atlas; this.human = human; this.matcap = matcap;
    this.text = new TextAtlas(atlas, stage1Slots);
    this.groups.set(1, this.createHands([fancy, hand, cam], false));
    this.scene.add(this.groups.get(1).group); this.groups.get(1).group.visible = false;
    const [coinAtlas, garden] = await Promise.all(['assets/onboarding/atlases/shards-petals-coins.ktx2', 'assets/onboarding/atlases/garden-godrays.ktx2'].map(p => this.assets.load(p)));
    this.stageOne = new StageOne(this.scene, coinAtlas, garden); this.stageOne.visible = false;
  }
  createHands(gltfs, second) {
    const group = new THREE.Group();
    const alpha = this.human.clone(); alpha.offset.set(.75, .25); alpha.repeat.set(.25, -.25); alpha.needsUpdate = true;
    const fancyMaterial = new THREE.MeshMatcapMaterial({ matcap: this.matcap, alphaMap: alpha, transparent: true, depthWrite: true, toneMapped: false });
    const handMaterial = new THREE.MeshBasicMaterial({ map: this.human, alphaMap: alpha, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const uniforms = { atlas: { value: this.human }, frameA: { value: new THREE.Vector2(0, second ? 1 : 0) }, frameB: { value: new THREE.Vector2(0, second ? 1 : 0) }, blend: { value: 0 } };
    handMaterial.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D atlas; uniform vec2 frameA; uniform vec2 frameB; uniform float blend;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 ua = vec2(frameA.x*.25 + vMapUv.x*.25, 1.-frameA.y*.25-vMapUv.y*.25);
        vec2 ub = vec2(frameB.x*.25 + vMapUv.x*.25, 1.-frameB.y*.25-vMapUv.y*.25);
        diffuseColor *= mix(texture2D(atlas,ua),texture2D(atlas,ub),blend);
      `);
    };
    const models = gltfs.map((gltf, i) => new AnimatedModel(gltf, i === gltfs.length - 1 ? null : (!second && i === 0 ? fancyMaterial : handMaterial)));
    models.forEach(m => group.add(m.group));
    models.at(-1).group.traverse(o => { if (o.isMesh) o.visible = false; });
    let referenceCamera; models.at(-1).group.traverse(o => { if (o.name === 'Camera' && o.isPerspectiveCamera) referenceCamera = o; });
    let handMesh;
    models[0].group.traverse(o => { if (!handMesh && o.isMesh) handMesh = o; });
    const duration = Math.max(...models.map(m => m.duration));
    return { group, models, referenceCamera, duration, uniforms, second, handMaterial, fancyMaterial, handMesh };
  }
  async enter(stage) {
    this.stage = stage;
    this.scene.children.filter(c => c.userData.temporary).forEach(c => this.scene.remove(c));
    for (const model of this.groups.values()) model.group.visible = false;
    if (stage === 2 && !this.groups.has(2)) {
      const gltfs = await Promise.all(['assets/onboarding/models/human_hand_2.glb', 'assets/onboarding/models/camera_2.glb'].map(p => this.assets.load(p)));
      const model = this.createHands(gltfs, true); this.groups.set(2, model); this.scene.add(model.group);
      this.video = document.createElement('video');
      this.video.src = '/assets/onboarding/videos/stage2_background_video-' + (matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop') + '.mp4';
      this.video.muted = true; this.video.loop = true; this.video.playsInline = true;
      this.videoTexture = new THREE.VideoTexture(this.video); this.videoTexture.colorSpace = THREE.SRGBColorSpace;
    }
    if (stage !== this.stage) return;
    if (stage === 2) this.video?.play().catch(() => {}); else this.video?.pause();
    if (stage < 3) this.groups.get(stage).group.visible = true;
    const slots = stage === 1 ? stage1Slots : this.config[`stage${stage}`]?.slots || [];
    this.text.setSlots(slots);
    if (stage === 3) {
      const gltf = await this.assets.load('assets/onboarding/models/tunnel_new_new.glb');
      if (!this.tunnel) {
        this.tunnel = new THREE.Group();
        const material = new THREE.MeshStandardMaterial({ color: '#42ffb7', emissive: '#004216', emissiveIntensity: .5, metalness: .29, roughness: .34, side: THREE.DoubleSide });
        for (let i = 0; i < 8; i++) {
          const m = gltf.scene.clone(); m.scale.setScalar(.05); m.traverse(o => { if (o.isMesh) o.material = material; });
          const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); m.position.z = i * size.z;
          this.tunnel.add(m);
        }
        this.scene.add(this.tunnel);
      }
    }
    if (stage >= 4 && !this.map) {
      const texture = await this.assets.load('assets/onboarding/atlases/world.ktx2');
      this.mapAspect = texture.image.width / texture.image.height;
      this.map = new THREE.Mesh(new THREE.PlaneGeometry(10 * this.mapAspect, 10), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
      this.scene.add(this.map);
    }
    if (this.map) this.map.visible = stage >= 4;
    if (this.tunnel) this.tunnel.visible = stage === 3;
    if (stage === 5) {
      this.map.position.set(0, 0, 0); this.map.scale.setScalar(1);
      this.mapCamera = new THREE.OrthographicCamera(-this.zoom * innerWidth / innerHeight, this.zoom * innerWidth / innerHeight, this.zoom, -this.zoom, .1, 10);
      this.mapCamera.position.set(0, 0, 5);
      if (!this.ring) {
        this.ring = new THREE.Mesh(new THREE.RingGeometry(.74625, .75, 128), new THREE.MeshBasicMaterial({ color: '#4dff4d', transparent: true, opacity: .9, side: THREE.DoubleSide, depthTest: false }));
        this.ring.position.set(-.008 * 10 * this.mapAspect, -.017 * 10, .1); this.ring.scale.set(1.73, .91, 1); this.scene.add(this.ring);
      }
    }
    if (this.ring) this.ring.visible = stage === 5;
    if (this.stageOne) this.stageOne.visible = stage === 1;
    this.scene.background = stage === 2 ? this.videoTexture : null;
  }
  update(progress, now, dt, pointer) {
    const model = this.groups.get(this.stage);
    if (model) {
      const p = this.stage === 1 ? range(progress, .01, 1) * .7 : progress * .9;
      for (const m of model.models) { m.mixer.setTime(p * model.duration); m.group.updateMatrixWorld(true); }
      const frames = model.second ? [40, 60, 75, 150, 190, 220, 275, 350, 420, 435, 445] : [216, 340, 405, 435];
      const offset = model.second ? 40 : 0;
      const frame = p * model.duration * 30 + offset;
      let i = 0; while (i < frames.length - 2 && frame >= frames[i + 1]) i++;
      const tile = n => model.second ? [(n % 4), 1 + Math.floor(n / 4)] : [n, 0];
      model.uniforms.frameA.value.set(...tile(i)); model.uniforms.frameB.value.set(...tile(i + 1));
      model.uniforms.blend.value = range(frame, frames[i], frames[i + 1]);
      if (model.referenceCamera) {
        model.referenceCamera.getWorldPosition(this.v); model.referenceCamera.getWorldQuaternion(this.q);
        if (this.lastStage !== this.stage) { this.camera.position.copy(this.v); this.camera.quaternion.copy(this.q); }
        const alpha = 1 - Math.pow(1 - .08, dt * 60);
        this.camera.position.lerp(this.v, alpha); this.camera.quaternion.slerp(this.q, alpha);
        this.camera.position.x += pointer.x * .0005; this.camera.position.y += pointer.y * .0005;
      }
      if (this.stage === 1 && this.stageOne) this.stageOne.update(progress, now, dt, model.handMesh, pointer);
    }
    if (this.stage === 3) {
      this.camera.position.set(0, 0, progress < .35 ? .19 + range(progress, 0, .35) * 1.81 : 2 + range(progress, .35, 1) * 90);
      this.camera.rotation.set(progress >= .35 ? Math.PI : 0, 0, progress < .35 ? range(progress, 0, .35) * Math.PI / 2 : Math.PI);
      if (this.tunnel) { this.tunnel.position.z = 27 + range(progress, .35, 1) * 90 * .75; this.tunnel.visible = progress > .7; }
    }
    if (this.stage === 4 && this.map) {
      this.camera.position.set(0, 0, 0); this.camera.quaternion.identity();
      if (this.camera.far !== 65) { this.camera.far = 65; this.camera.updateProjectionMatrix(); }
      this.map.position.set(0, 0, -40);
      const worldH = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * 40;
      const coverScale = Math.max(worldH / 10, worldH * this.camera.aspect / (10 * this.mapAspect));
      this.map.scale.setScalar(coverScale * (1 + progress * .8));
    }
    if (this.stage === 5 && this.mapCamera) {
      this.pan.lerp(this.targetPan, 1 - Math.exp(-8 * dt)); this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-8 * dt));
      const aspect = innerWidth / innerHeight, maxX = Math.max(0, 5 * this.mapAspect - this.zoom * aspect), maxY = 5 - this.zoom;
      this.targetPan.x = clamp(this.targetPan.x, -maxX, maxX); this.targetPan.y = clamp(this.targetPan.y, -maxY, maxY);
      Object.assign(this.mapCamera, { left: -this.zoom * aspect, right: this.zoom * aspect, top: this.zoom, bottom: -this.zoom });
      this.mapCamera.position.set(this.pan.x, this.pan.y, 5); this.mapCamera.updateProjectionMatrix();
    }
    this.text?.update(progress, now, dt); this.lastStage = this.stage;
  }
  render() {
    // The camera belongs to the loader scene; update it when rendering this scene.
    this.camera.updateMatrixWorld(true);
    this.renderer.setRenderTarget(this.renderTarget); this.renderer.clear();
    if (this.stage === 1) this.stageOne?.renderBackground(this.renderer);
    this.renderer.render(this.scene, this.stage === 5 ? this.mapCamera : this.camera);
    this.renderer.setRenderTarget(null); this.renderer.render(this.postScene, this.postCamera);
    this.renderer.clearDepth(); this.renderer.render(this.text.scene, this.text.camera);
  }
  resize(w, h) { this.text?.resize(w, h); this.renderTarget.setSize(w, h); }
  dispose() { this.text?.dispose(); this.video?.pause(); this.videoTexture?.dispose(); this.groups.forEach(g => g.models.forEach(m => m.dispose())); }
}
