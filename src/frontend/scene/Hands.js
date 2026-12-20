import * as THREE from 'three';
import { AnimatedModel } from './Assets.js';

export function createHands(gltfs, humanAtlas, matcap, second = false) {
  const group = new THREE.Group();
  const alpha = humanAtlas.clone(); alpha.offset.set(.75, .25); alpha.repeat.set(.25, -.25); alpha.needsUpdate = true;
  const green = new THREE.MeshMatcapMaterial({ matcap, alphaMap: alpha, transparent: true, depthWrite: true, toneMapped: false });
  const human = new THREE.MeshBasicMaterial({ map: humanAtlas, alphaMap: alpha, transparent: true, side: THREE.DoubleSide, toneMapped: false });
  const uniforms = { atlas: { value: humanAtlas }, frameA: { value: new THREE.Vector2(0, second ? 1 : 0) }, frameB: { value: new THREE.Vector2(0, second ? 1 : 0) }, blend: { value: 0 } };
  human.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D atlas;uniform vec2 frameA;uniform vec2 frameB;uniform float blend;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `vec2 ua=vec2(frameA.x*.25+vMapUv.x*.25,1.-frameA.y*.25-vMapUv.y*.25);vec2 ub=vec2(frameB.x*.25+vMapUv.x*.25,1.-frameB.y*.25-vMapUv.y*.25);diffuseColor*=mix(texture2D(atlas,ua),texture2D(atlas,ub),blend);`);
  };
  const models = gltfs.map((gltf, i) => new AnimatedModel(gltf, i === gltfs.length - 1 ? null : !second && i === 0 ? green : human));
  models.forEach(m => group.add(m.group));
  let referenceCamera;
  models.at(-1).group.traverse(o => { if (o.isMesh) o.visible = false; if (o.isPerspectiveCamera) referenceCamera = o; });
  const duration = Math.max(...models.map(m => m.duration));
  return {
    group, models, referenceCamera, duration,
    scrub(p) {
      for (const m of models) m.setTime(p * duration);
      const frames = second ? [40, 60, 75, 150, 190, 220, 275, 350, 420, 435, 445] : [216, 340, 405, 435];
      const frame = p * duration * 30 + (second ? 40 : 0);
      let i = 0; while (i < frames.length - 2 && frame >= frames[i + 1]) i++;
      const tile = n => second ? [n % 4, 1 + Math.floor(n / 4)] : [n, 0];
      uniforms.frameA.value.set(...tile(i)); uniforms.frameB.value.set(...tile(i + 1));
      uniforms.blend.value = THREE.MathUtils.clamp((frame - frames[i]) / (frames[i + 1] - frames[i]), 0, 1);
    },
    setOpacity(opacity) { green.opacity = opacity; human.opacity = opacity; green.depthWrite = opacity >= .999; human.depthWrite = opacity >= .999; },
    dispose() { models.forEach(m => m.dispose()); green.dispose(); human.dispose(); alpha.dispose(); },
  };
}
