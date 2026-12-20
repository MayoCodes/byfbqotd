import * as THREE from 'three';
import { clamp, range } from './gesture.js';
import { vertex as sourceVertex, fragment as sourceFragment } from './text-shaders.js';

const fragment = sourceFragment.replace('void main()', 'void revealText()') + `
uniform float opacity;
void main(){revealText();vec3 c=clamp(gl_FragColor.rgb,0.,1.);gl_FragColor.rgb=mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,vec3(lessThan(c,vec3(.0031308))));gl_FragColor.a*=opacity;}`;

export class TextAtlas {
  constructor(texture, slots) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-innerWidth / 2, innerWidth / 2, innerHeight / 2, -innerHeight / 2, .1, 10);
    this.camera.position.z = 2;
    this.slots = [];
    this.texture = texture;
    this.setSlots(slots);
  }
  setSlots(slots) {
    this.slots.forEach(s => { this.scene.remove(s.mesh); s.mesh.material.dispose(); s.mesh.geometry.dispose(); });
    this.slots = slots.map(slot => {
      const [x, y, w, h] = slot.rect;
      const cropW = slot.rotate ? h : w, cropH = slot.rotate ? w : h;
      const uniforms = { uTexture: { value: this.texture }, uAtlasOffset: { value: new THREE.Vector2(x * 1.5 / 3072, 1 - (y + cropH) * 1.5 / 3072) }, uAtlasScale: { value: new THREE.Vector2(cropW * 1.5 / 3072, cropH * 1.5 / 3072) }, uRotate: { value: slot.rotate ? 1 : 0 }, uNoiseSeed: { value: Math.random() * 8 }, uAspect: { value: w / h }, uMaxBlur: { value: 6 }, uProgress: { value: 0 }, opacity: { value: 0 } };
      const material = new THREE.ShaderMaterial({ vertexShader: sourceVertex, fragmentShader: fragment, uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      this.scene.add(mesh);
      return { ...slot, mesh, entered: -1, alpha: 0, leaving: -1 };
    });
    this.resize(innerWidth, innerHeight);
  }
  resize(w, h) {
    this.camera.left = -w / 2; this.camera.right = w / 2; this.camera.top = h / 2; this.camera.bottom = -h / 2; this.camera.updateProjectionMatrix();
    const base = w <= 768 ? clamp(Math.min(w, h), 1000, 1536) * .85 : clamp(Math.min(w, h), 1728, 3686);
    for (const s of this.slots) {
      const width = base * s.scale, height = width * s.rect[3] / s.rect[2];
      s.mesh.scale.set(width, height, 1);
      const short = Math.min(w, h), pad = short * (w <= 768 ? .15 : .1), padX = w <= 768 ? pad * .5 : pad;
      const [vertical, horizontal] = s.anchor.split('-');
      s.mesh.position.x = horizontal === 'left' ? -w / 2 + padX + width / 2 : horizontal === 'right' ? w / 2 - padX - width / 2 : 0;
      s.mesh.position.y = vertical === 'top' ? h / 2 - pad - height / 2 : vertical === 'bottom' ? -h / 2 + pad + height / 2 + short * .05 : short * .025;
    }
  }
  update(progress, now, dt) {
    for (const s of this.slots) {
      const active = progress >= s.appearAt && progress <= s.disappearAt;
      if (active && s.entered < 0) { s.entered = now; s.leaving = -1; }
      if (!active) s.entered = -1;
      const target = active ? 1 : 0;
      s.alpha += (target - s.alpha) * (1 - Math.exp(-(active ? 3 : 12) * dt));
      s.mesh.material.uniforms.opacity.value = s.alpha;
      s.mesh.material.uniforms.uProgress.value = active ? 1 - Math.pow(2, -10 * Math.min(1, (now - s.entered) / 4)) : s.alpha;
      s.mesh.visible = s.alpha > .001;
    }
  }
  dispose() { this.setSlots([]); }
}

export const stage1Slots = [
  { rect: [0, 0, 775.26, 371.64], scale: .4, anchor: 'center-center', appearAt: 0, disappearAt: .02 },
  { rect: [1703.34, 0, 557.46, 341.94], scale: .25, anchor: 'top-left', appearAt: .2, disappearAt: .6, rotate: true },
  { rect: [0, 558.45, 257.05, 185.82], scale: .17, anchor: 'bottom-right', appearAt: .3, disappearAt: .6 },
  { rect: [1388.64, 0, 557.46, 314.15], scale: .175, anchor: 'center-center', appearAt: .6, disappearAt: .95, rotate: true },
];
