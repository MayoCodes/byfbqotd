import * as THREE from 'three';
import config from './restoration.json';
import { clamp } from './gesture.js';

// Atlas crops, layer counts and flight distances come from the reference capture.
export class CloudField {
  constructor(texture) {
    this.group = new THREE.Group(); this.items = []; this.batches = []; this.drift = 6; this.lastProgress = 0; this.velocity = 0;
    let seed = 314159;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const bySprite = config.clouds.cloudSprites.map(() => []);
    for (const layer of config.clouds.layers) for (let i = 0; i < layer.count; i++) {
      const sprite = Math.floor(random() * 6), z = layer.z + (random() - .5) * 2, width = layer.scaleMin + random() * (layer.scaleMax - layer.scaleMin);
      bySprite[sprite].push({ x: (random() * 2 - 1) * .55 * Math.abs(z), y: (random() * 2 - 1) * .42 * Math.abs(z), z, width, height: width / config.clouds.cloudSprites[sprite].aspect, rotation: (random() - .5) * .5, phase: random() * Math.PI * 2, frequency: .25 + random() * .45, amplitude: .2 + random() * .4 });
    }
    bySprite.forEach((items, i) => {
      const crop = config.clouds.cloudSprites[i];
      const geometry = new THREE.PlaneGeometry(1, 1);
      const opacity = new THREE.InstancedBufferAttribute(new Float32Array(items.length), 1); geometry.setAttribute('cloudOpacity', opacity);
      const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { atlas: { value: texture }, offset: { value: new THREE.Vector2(...crop.offset) }, crop: { value: new THREE.Vector2(...crop.scale) } },
        vertexShader: 'attribute float cloudOpacity;varying vec2 vUv;varying float vOpacity;void main(){vUv=uv;vOpacity=cloudOpacity;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform sampler2D atlas;uniform vec2 offset;uniform vec2 crop;varying vec2 vUv;varying float vOpacity;void main(){vec4 c=texture2D(atlas,offset+vUv*crop);gl_FragColor=vec4(c.rgb,c.a*vOpacity);}' });
      const mesh = new THREE.InstancedMesh(geometry, material, items.length); mesh.frustumCulled = false; this.group.add(mesh); this.batches.push({ mesh, opacity, items });
    });
    this.dummy = new THREE.Object3D();
  }
  update(progress, now, dt, camera) {
    const travel = progress * progress * (3 - 2 * progress) * 30;
    this.velocity += ((progress - this.lastProgress) / Math.max(dt, .001) - this.velocity) * .08;
    this.lastProgress = progress; this.drift += (1.2 + this.velocity * 3) * dt;
    const fade = progress > .9 ? Math.pow((1 - progress) / .1, 2) : 1;
    for (const { mesh, opacity, items } of this.batches) {
      items.forEach((c, index) => {
        const half = Math.abs(c.z) + 6;
        const x = ((c.x + this.drift / (Math.abs(c.z) * .08 + 1) + half) % (half * 2) + half * 2) % (half * 2) - half;
        const z = c.z - 6 + travel + c.amplitude * Math.sin(now * c.frequency + c.phase);
        const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * Math.max(.5, Math.abs(z)), halfW = halfH * camera.aspect;
        let alpha = z >= -.3 || z <= -62 ? 0 : z >= -2 ? (-.3 - z) / 1.7 : z <= -10 ? (z + 62) / 52 : 1;
        alpha *= clamp((halfW * 1.35 - Math.abs(x)) / (halfW * .35)) * clamp((halfH * 1.35 - Math.abs(c.y)) / (halfH * .35)) * fade;
        this.dummy.position.set(x, c.y, z); this.dummy.rotation.set(0, 0, c.rotation); this.dummy.scale.set(c.width, c.height, 1); this.dummy.updateMatrix();
        mesh.setMatrixAt(index, this.dummy.matrix); opacity.setX(index, alpha);
      });
      mesh.instanceMatrix.needsUpdate = true; opacity.needsUpdate = true;
    }
  }
  dispose() { this.batches.forEach(({ mesh }) => { mesh.geometry.dispose(); mesh.material.dispose(); }); }
}
