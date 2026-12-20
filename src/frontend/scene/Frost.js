import * as THREE from 'three';
import { vertex, trail, composite } from './frost-shaders.js';

// Recovered GLSL is display data; the surrounding render controller is local.
export class Frost {
  constructor(renderer, frost, normal) {
    this.renderer = renderer;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.scene.add(this.quad);
    this.uniforms = {
      tDiffuse: { value: null }, uTrailTexture: { value: null }, uFrostTexture: { value: frost }, uIceNormalTxt: { value: normal },
      uOpacity: { value: 1 }, uWhiteout: { value: 0 }, uTrailWhite: { value: 0 }, uMelt: { value: 0 }, uCenterWhite: { value: 0 },
      uLightIntensity: { value: 1 }, uFrostCoverScale: { value: new THREE.Vector2(1, 1) }, uHasFrostTexture: { value: 1 },
      uHasIceNormal: { value: 1 }, uLoadProgress: { value: 0 }, uDisplacement: { value: .05 }, uAspect: { value: 1 },
      uNormalBias: { value: new THREE.Vector2() }, uFrostShift: { value: new THREE.Vector2() },
    };
    this.trailUniforms = {
      uPrevTrail: { value: null }, uFrostTexture: { value: frost }, uHasFrostTexture: { value: 1 },
      uFrostCoverScale: this.uniforms.uFrostCoverScale, uCursorUV: { value: new THREE.Vector2(.5, .5) },
      uCursorRadius: { value: .07 }, uFade: { value: 1 }, uHeadFade: { value: 1 }, uAspect: this.uniforms.uAspect,
      uCursorActive: { value: 1 }, uCursorIntensity: { value: 0 }, uSpread: { value: 0 },
      uSpreadStep: { value: .002 }, uSpreadAxis: { value: new THREE.Vector2(1, 0) },
    };
    this.trailMaterial = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: trail, uniforms: this.trailUniforms, depthTest: false, depthWrite: false });
    this.compositeMaterial = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: composite, uniforms: this.uniforms, depthTest: false, depthWrite: false });
    this.resize(innerWidth, innerHeight);
  }
  resize(w, h) {
    this.targets?.forEach(t => t.dispose());
    this.targets = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w / 4)), Math.max(1, Math.floor(h / 4)), { type: THREE.HalfFloatType, depthBuffer: false }));
    this.index = 0;
    this.uniforms.uAspect.value = w / h;
    const image = this.uniforms.uFrostTexture.value.image;
    const aspect = image ? image.width / image.height : 1;
    this.uniforms.uFrostCoverScale.value.set(Math.min(1, w / h / aspect), Math.min(1, aspect / (w / h)));
    for (const target of this.targets) { this.renderer.setRenderTarget(target); this.renderer.clear(); }
    this.renderer.setRenderTarget(null);
  }
  render(sceneTexture, pointer, pressed, dt, spread = false) {
    const u = this.trailUniforms;
    u.uPrevTrail.value = this.targets[this.index].texture;
    u.uCursorUV.value.set((pointer.x + 1) / 2, (pointer.y + 1) / 2);
    u.uCursorIntensity.value = pressed ? 2 : 0;
    u.uFade.value = Math.exp(-dt * .2);
    u.uHeadFade.value = Math.exp(-dt * 6);
    u.uSpread.value = spread ? 1 : 0;
    this.quad.material = this.trailMaterial;
    this.index = 1 - this.index;
    this.renderer.setRenderTarget(this.targets[this.index]);
    this.renderer.render(this.scene, this.camera);
    if (spread) {
      u.uPrevTrail.value = this.targets[this.index].texture;
      u.uSpreadAxis.value.set(0, 1);
      this.index = 1 - this.index;
      this.renderer.setRenderTarget(this.targets[this.index]);
      this.renderer.render(this.scene, this.camera);
      u.uSpreadAxis.value.set(1, 0);
    }
    this.uniforms.uTrailTexture.value = this.targets[this.index].texture;
    this.uniforms.tDiffuse.value = sceneTexture;
    this.uniforms.uFrostShift.value.lerp(new THREE.Vector2(pointer.x * .012, pointer.y * .012), 1 - Math.exp(-4 * dt));
    this.quad.material = this.compositeMaterial;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.targets.forEach(t => t.dispose());
    this.quad.geometry.dispose(); this.trailMaterial.dispose(); this.compositeMaterial.dispose();
  }
}
