import * as THREE from 'three';
import { StageOne } from './StageOne.js';
import { AnimatedModel } from './Assets.js';
import { CloudField } from './CloudField.js';
import { clamp, range } from './gesture.js';
import crops from './restoration.json';
import { referenceSceneProgress } from './ScrollPacer.js';
import { commitmentMotion, tunnelPose, realitySceneBlend } from './HoldMotion.js';
import tunnelPatches from './tunnel-shader-patches.json';
import { createStarTunnelGeometry } from './StarTunnelGeometry.js';

export class ReferenceFlow {
  constructor(renderer, assets, camera, scene) {
    this.renderer = renderer; this.assets = assets; this.camera = camera; this.scene = scene;
    this.screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.background = new THREE.Scene();
    this.backgroundFade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0,depthWrite:false,depthTest:false}));
    this.background.add(this.backgroundFade);
    this.handCameraPosition = new THREE.Vector3(); this.handCameraRotation = new THREE.Quaternion();
    this.tunnelCameraPosition = new THREE.Vector3(); this.tunnelCameraEuler = new THREE.Euler(); this.tunnelCameraRotation = new THREE.Quaternion();
    this.white = new THREE.Color(0xffffff); this.background.background = this.white;
    this.video = document.createElement('video'); this.video.muted = true; this.video.loop = true; this.video.playsInline = true;
    this.video.src = `/assets/onboarding/videos/stage2_background_video-${matchMedia('(pointer:coarse)').matches ? 'mobile' : 'desktop'}.mp4`;
    this.videoTexture = new THREE.VideoTexture(this.video); this.videoTexture.colorSpace = THREE.SRGBColorSpace;
    this.fogColor = new THREE.Color(0x000000); this.entry = 0; this.paperPosition = new THREE.Vector3();
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  async load() {
    const [coins, garden, tunnel, glass, world, clouds, certificates] = await Promise.all([
      'assets/onboarding/atlases/shards-petals-coins.ktx2', 'assets/onboarding/atlases/garden-godrays.ktx2', 'assets/onboarding/models/tunnel_new_new.glb',
      'assets/onboarding/models/stage2_glass-shatter.glb', 'assets/onboarding/atlases/world.ktx2', innerWidth <= 768 ? 'assets/onboarding/atlases/clouds-mobile.ktx2' : 'assets/onboarding/atlases/clouds.ktx2',
      'assets/onboarding/atlases/board-certificates.ktx2',
    ].map(p => this.assets.load(p)));
    this.first = new StageOne(this.scene, coins, garden); this.first.visible = false;
    this.tunnel = new THREE.Group();
    this.tunnelUniforms = {
      uPulseTime: { value: 0 }, uPulseFreq: { value: .1 }, uPulseWidth: { value: .05 }, uPulseGain: { value: 3 },
      uPlaneGlowZ: { value: 0 }, uPlaneGlowStrength: { value: .9 }, uPlaneGlowWidth: { value: 2 }, uPlaneGlowColor: { value: new THREE.Color(0x9db9a5) },
      uBandFreq: { value: 1 / .67 }, uBandWidth: { value: .445 }, uBandStrength: { value: 1 }, uBandPhase: { value: 0 }, uBandTransparent: { value: 0 }, uBandOrigin: { value: 27 },
    };
    let minY = Infinity, maxY = -Infinity;
    tunnel.scene.traverse(o => { const a = o.geometry?.attributes.position; if (a) for (let i = 0; i < a.count; i++) { minY = Math.min(minY, a.getY(i)); maxY = Math.max(maxY, a.getY(i)); } });
    let sourceGeometry;
    tunnel.scene.traverse(o => { if (o.isMesh && !sourceGeometry) sourceGeometry = o.geometry; });
    sourceGeometry.computeBoundingBox();
    const bounds = sourceGeometry.boundingBox, center = bounds.getCenter(new THREE.Vector3());
    this.starTunnelGeometry = createStarTunnelGeometry({ minY, maxY, radius: Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 2, centerX: center.x, centerZ: center.z });
    this.entranceUniforms = { uFadeZMin: { value: minY }, uFadeZEnd: { value: minY + (maxY - minY) * .2 } };
    const material = first => {
      const m = new THREE.MeshStandardMaterial({ color: '#42ffb7', emissive: '#004216', emissiveIntensity: .5, metalness: .29, roughness: .34, side: THREE.DoubleSide, transparent: true, depthWrite: true });
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, this.tunnelUniforms, first ? this.entranceUniforms : {});
        for (const patch of [...tunnelPatches.common, ...(first ? tunnelPatches.entrance : [])]) shader[patch.shader] = shader[patch.shader].replace(patch.search, patch.replace);
      };
      m.customProgramCacheKey = () => first ? 'reference-tunnel-entrance' : 'reference-tunnel-chain';
      return m;
    };
    this.tunnelMaterial = material(false); this.firstTunnelMaterial = material(true); this.tunnelSpinMeshes = [];
    let depth = 0, firstSize;
    for (let i = 0; i < 8; i++) {
      const m = tunnel.scene.clone(true); m.scale.setScalar(.05);
      m.traverse(o => { if (o.isMesh) { o.geometry = this.starTunnelGeometry; o.material = i === 0 ? this.firstTunnelMaterial : this.tunnelMaterial; this.tunnelSpinMeshes.push({ mesh: o, base: o.quaternion.clone() }); } });
      if (i === 0) { firstSize = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); depth = firstSize.z; }
      m.position.z += i * depth; this.tunnel.add(m);
    }
    this.scene.add(this.tunnel); this.tunnel.visible = false;
    this.ambient = new THREE.AmbientLight(0xc9ffe6, .25); this.scene.add(this.ambient);
    this.light = new THREE.PointLight(0x9bc3ac, .1, 120, 1.5); this.scene.add(this.light);
    const radius = Math.max(Math.min(firstSize.x, firstSize.y) / 2, .01);
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    this.glow.scale.setScalar(1.85);
    this.spinDelta = new THREE.Quaternion(); this.spinAxis = new THREE.Vector3(0, 0, 1);
    this.scene.add(this.glow); this.glow.visible = false;
    this.clouds = new CloudField(clouds); this.scene.add(this.clouds.group); this.clouds.group.visible = false;
    this.mapAspect = world.image.width / world.image.height;
    this.map = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: world, transparent: true, opacity: 0, depthWrite: false }));
    this.scene.add(this.map); this.map.visible = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.74625, .75, 128), new THREE.MeshBasicMaterial({ color: '#4dff4d', side: THREE.DoubleSide, transparent: true, opacity: .7, depthWrite: false }));
    this.scene.add(this.ring); this.ring.visible = false;
    this.makeCertificates(certificates);
    this.glassScene = new THREE.Scene(); this.glassModel = new AnimatedModel(glass, new THREE.MeshBasicMaterial({ color: 0x06170f, side: THREE.DoubleSide, toneMapped: false }));
    this.glassScene.add(this.glassModel.group); glass.scene.traverse(o => { if (o.isCamera) this.glassCamera = o; });
    if (!this.glassCamera) { this.glassCamera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, .01, 100); this.glassCamera.position.set(0, 0, 2); this.glassCamera.lookAt(0, 0, 0); }
    this.glassTarget = new THREE.WebGLRenderTarget(Math.floor(innerWidth / 2), Math.floor(innerHeight / 2));
  }
  makeCertificates(atlas) {
    this.paper = new THREE.Group(); this.scene.add(this.paper); this.paper.visible = false;
    this.papers = crops.certificates.map((crop, i) => {
      const tex = atlas.clone(); tex.offset.set(...crop.offset); tex.repeat.set(...crop.scale); tex.needsUpdate = true;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(.23, .23 / crop.aspect, 10, 10), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, opacity: 0, depthWrite: false }));
      this.paper.add(mesh); return { mesh, phase: i / crops.certificates.length * Math.PI * 2 };
    });
  }
  enter(stage) {
    this.stage = stage; this.entry = performance.now() / 1000;
    this.backgroundFade.visible = stage === 4; this.backgroundFade.material.opacity = 0;
    this.first.visible = stage < 4; this.tunnel.visible = false; this.paper.visible = false; this.glow.visible = false;
    this.tunnel.rotation.z = 0;
    for (const { mesh, base } of this.tunnelSpinMeshes) mesh.quaternion.copy(base);
    this.map.visible = stage === 5; this.clouds.group.visible = stage === 5; this.ring.visible = stage === 5;
    if (stage === 4) this.video.play().catch(() => {}); else this.video.pause();
    if (stage === 5) { this.map.material.opacity = 0; this.clouds.drift = 6; this.clouds.lastProgress = 0; }
  }
  update(stage, p, hold, now, dt, hand, pointer, travel = 0, travelling = false) {
    this.whiteout = 0; this.whiteReveal = 0; this.shatterOpacity = 0;
    if (stage < 4) this.first.update(referenceSceneProgress(stage, p), now, dt, hand, pointer);
    else this.first.visible = false;
    if (stage === 4) {
      const elapsed = now - this.entry, tunnelP = range(p, .5, .96), blend = realitySceneBlend(p);
      this.backgroundFade.material.opacity = blend;
      this.tunnelMaterial.opacity = blend; this.firstTunnelMaterial.opacity = blend; this.glow.material.opacity = blend;
      this.tunnelMaterial.depthWrite = blend >= .999; this.firstTunnelMaterial.depthWrite = blend >= .999;
      this.shatterOpacity = elapsed < 3 ? 1 - range(elapsed, 2.7, 3) : 0;
      const gate = clamp((elapsed / 3 - .15) / .85); this.glassModel.scrub(Math.min(1, gate * 1.2));
      this.tunnel.visible = blend > 0; this.glow.visible = blend > 0; this.paper.visible = p > .35 && p < .9;
      this.papers.forEach(({ mesh, phase }, i) => {
        const a = phase + now * .12;
        const local = this.paperPosition.set(Math.cos(a) * .42, Math.sin(a) * .25, -1 - i * .05).applyQuaternion(this.camera.quaternion).add(this.camera.position);
        mesh.position.copy(local); mesh.quaternion.copy(this.camera.quaternion); mesh.rotateZ(Math.sin(a) * .4);
        mesh.material.opacity = range(p, .35, .48) * (1 - range(p, .72, .9));
        mesh.scale.setScalar(1 - range(p, .75, .9) * .8);
      });
      if (blend > 0) {
        const charge = commitmentMotion(hold, travel, travelling, this.reducedMotion);
        if (this.camera.far !== 140) { this.camera.far = 140; this.camera.updateProjectionMatrix(); }
        const pose = tunnelPose(tunnelP);
        this.tunnelCameraPosition.set(0, 0, pose.z + charge.cameraOffset);
        this.tunnelCameraRotation.setFromEuler(this.tunnelCameraEuler.set(pose.rotationX, 0, pose.rotationZ));
        this.camera.position.copy(this.handCameraPosition).lerp(this.tunnelCameraPosition, blend);
        this.camera.quaternion.copy(this.handCameraRotation).slerp(this.tunnelCameraRotation, blend);
        this.tunnel.position.z = 27 + Math.max(0, pose.z - 2) * .75;
        if (charge.spinRate) {
          this.spinDelta.setFromAxisAngle(this.spinAxis, charge.spinRate * dt);
          for (const { mesh } of this.tunnelSpinMeshes) mesh.quaternion.premultiply(this.spinDelta);
        }
        this.light.position.copy(this.camera.position); this.light.position.z += 1.4;
        this.light.intensity = .1;
        this.glow.position.set(0, 0, this.camera.position.z + charge.planeCompensation + 11);
        const u = this.tunnelUniforms;
        u.uPulseTime.value += charge.pulseSpeed * charge.pulseFrequency * dt;
        u.uPulseFreq.value = charge.pulseFrequency; u.uPulseGain.value = charge.pulseGain;
        u.uBandStrength.value = charge.bandStrength; u.uBandOrigin.value = this.tunnel.position.z;
        u.uPlaneGlowZ.value = this.camera.position.z + 7; u.uPlaneGlowStrength.value = charge.glowStrength; u.uPlaneGlowWidth.value = charge.glowWidth;
        u.uPlaneGlowColor.value.set(0x9db9a5).lerp(this.white, charge.glowMix);
        this.whiteReveal = charge.reveal;
      }
    }
    if (stage === 5) {
      const entry = clamp((now - this.entry - 1.2) / 3.5), s = entry * entry * (3 - 2 * entry);
      this.camera.position.set(0, 0, 0); this.camera.quaternion.identity();
      if (this.camera.far !== 65) { this.camera.far = 65; this.camera.updateProjectionMatrix(); }
      const h = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * 40, w = h * this.camera.aspect;
      const cover = Math.max(h, w / this.mapAspect), maxScale = Math.max(1, Math.min(5, 5 * this.mapAspect / this.camera.aspect) / 2.2);
      this.map.position.set(0, 0, -40); this.map.scale.set(cover * this.mapAspect * (1 + (maxScale - 1) * s), cover * (1 + (maxScale - 1) * s), 1); this.map.material.opacity = s;
      this.ring.position.set(-.008 * this.map.scale.x, -.017 * this.map.scale.y, -39.8); this.ring.scale.set(this.map.scale.x * .075 * 1.73, this.map.scale.y * .075 * .91, 1); this.ring.material.opacity = s * (.5 + .2 * Math.sin(now * 2));
      this.clouds.update(entry, now, dt, this.camera); this.whiteout = 1 - range(entry, 0, .12);
    }
    this.camera.updateMatrixWorld(true);
  }
  renderBackground() {
    if (this.stage < 4) this.first.renderBackground(this.renderer);
    else {
      this.background.background = this.stage === 5 ? this.white : this.videoTexture;
      this.renderer.render(this.background, this.screenCamera);
    }
  }
  renderShatter() {
    this.renderer.setRenderTarget(this.glassTarget); this.renderer.setClearColor(0, 0); this.renderer.clear();
    if (this.shatterOpacity > 0) { this.glassCamera.updateMatrixWorld(true); this.renderer.render(this.glassScene, this.glassCamera); }
  }
  resize(w, h) { this.glassTarget?.setSize(Math.floor(w / 2), Math.floor(h / 2)); }
  dispose() {
    this.backgroundFade.geometry.dispose(); this.backgroundFade.material.dispose();
    this.video.pause(); this.videoTexture.dispose(); this.clouds.dispose(); this.glassModel.dispose(); this.glassTarget.dispose();
    this.map.geometry.dispose(); this.map.material.dispose(); this.ring.geometry.dispose(); this.ring.material.dispose();
    this.papers.forEach(({ mesh }) => { mesh.geometry.dispose(); mesh.material.map.dispose(); mesh.material.dispose(); });
    this.starTunnelGeometry.dispose();
  }
}
