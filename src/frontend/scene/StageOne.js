import * as THREE from 'three';
import { portalVertex, portalFragment } from './effects-shaders.js';
import effects from './effects.json';
import { range } from './gesture.js';

const vertex = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export class StageOne {
  constructor(scene, coinsTexture, gardenTexture) {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
    const uniforms = {
      uTexture: { value: white }, uBurnProgress: { value: 0 }, uBurnScale: { value: 4 }, uEmberWidth: { value: .001 }, uCharWidth: { value: .18 },
      uBurnDirection: { value: 0 }, uAspect: { value: 1 }, uEmberColor: { value: new THREE.Vector3(.651, 1, .835) },
      uEmberTip: { value: new THREE.Vector3(1, 1, 1) }, uCharColor: { value: new THREE.Vector3(.525, 1, .706) }, uSeed: { value: 0 },
      uBurnDelay: { value: 0 }, uBurnSpeed: { value: 1 }, uTime: { value: 0 }, uWaveAmp: { value: .008 }, uWaveFreq: { value: 8 },
      uTexOffset: { value: new THREE.Vector2() }, uTexScale: { value: new THREE.Vector2(1, 1) }, uTexRotate: { value: 0 },
    };
    this.portal = new THREE.Mesh(new THREE.CircleGeometry(.5, 64), new THREE.ShaderMaterial({ uniforms, vertexShader: portalVertex, fragmentShader: portalFragment, transparent: true, side: THREE.DoubleSide, depthWrite: true }));
    this.portal.position.set(.5643, .947, .4); this.portal.rotation.y = Math.PI / 2; this.portal.scale.setScalar(1.5);
    scene.add(this.portal);
    this.coins = new THREE.Group(); scene.add(this.coins);
    this.coinStates = effects.coins.faceRects.map(([x, y, w, h], i) => {
      const texture = coinsTexture.clone(); texture.repeat.set(w / 2048, h / 2048); texture.offset.set(x / 2048, 1 - (y + h) / 2048); texture.needsUpdate = true;
      const face = new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false });
      const wall = new THREE.MeshBasicMaterial({ color: effects.coins.materials.sidewallColorsHex[i], toneMapped: false });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .005, 24), [wall, face, face]);
      mesh.rotation.z = Math.PI / 2; mesh.rotation.y = Math.random() * Math.PI * 2; mesh.scale.setScalar(.1); this.coins.add(mesh);
      return { mesh, radius: 0, target: 0, start: 0, elapsed: .45, angle: i / 8 * Math.PI * 2 };
    });
    this.pointerTarget = new THREE.Vector2(); this.coinOffset = new THREE.Vector3();
    this.angle = 0; this.previousProgress = 0; this.scrollVelocity = 0;
    this.bgScene = new THREE.Scene(); this.bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.bgMaterial = new THREE.ShaderMaterial({ vertexShader: vertex, depthWrite: false, depthTest: false, uniforms: {
      garden: { value: gardenTexture }, p: { value: 0 }, aspect: { value: innerWidth / innerHeight }, pointer: { value: new THREE.Vector2() },
    }, fragmentShader: `varying vec2 vUv;uniform sampler2D garden;uniform float p;uniform float aspect;uniform vec2 pointer;
      float r(float x,float a,float b){return clamp((x-a)/(b-a),0.,1.);}
      void main(){
      float a=max(0.,1.-length((vUv-vec2(.5,0.))/vec2(.85,.7)));
      float b=max(0.,1.-length((vUv-vec2(.5,1.))/vec2(.85,.7)));
      vec3 bg=mix(vec3(110.,200.,230.)/255.,vec3(170.,235.,215.)/255.,min(1.,a*a*(3.-2.*a)+b*b*(3.-2.*b)));
      bg=mix(bg,vec3(1.),r(p,.1,.5));
      vec4 acc=vec4(0.,0.,0.,0.);
      ${[0, 3, 5, 4, 2, 1].map(i => {
        const layer = effects.garden.layersAsAuthored[i], uv = layer.uv;
        return `{vec2 hs=vec2(${layer.halfSize[0]}/aspect,${layer.halfSize[1]});vec2 q=(vUv-vec2(${layer.pos.join(',')})-pointer*.07*${layer.depth.toFixed(2)})/(2.*hs)+.5;
          vec4 c=texture2D(garden,vec2(${uv.offset.join(',')})+clamp(q,0.,1.)*vec2(${uv.scale.join(',')}));
          ${i !== 0 ? 'if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))c.a=0.;' : ''}
          acc.rgb=mix(acc.rgb,c.rgb,c.a);acc.a=c.a+acc.a*(1.-c.a);}`;
      }).join('\n')}
      vec3 gardenColor=mix(acc.rgb,vec3(1.),.05);float l=dot(gardenColor,vec3(.299,.587,.114));float glow=smoothstep(.42,1.,l);gardenColor+=glow*glow*.15;
      bg=mix(pow(bg,vec3(2.2)),gardenColor,r(p,.5,.7));gl_FragColor=vec4(bg,1.);}
    ` });
    this.bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bgMaterial));
  }
  update(progress, now, dt, hand, pointer) {
    this.portal.visible = progress < .44;
    const u = this.portal.material.uniforms; u.uBurnProgress.value = range(progress, 0, .43); u.uEmberWidth.value = .001 + u.uBurnProgress.value * .499; u.uTime.value = now;
    this.bgMaterial.uniforms.p.value = progress; this.bgMaterial.uniforms.aspect.value = innerWidth / innerHeight;
    this.bgMaterial.uniforms.pointer.value.lerp(this.pointerTarget.set(-pointer.x, -pointer.y), 1 - Math.exp(-6 * dt));
    this.scrollVelocity += ((progress - this.previousProgress) / Math.max(.001, dt) - this.scrollVelocity) * .1;
    this.previousProgress = progress;
    this.coins.visible = false; this.angle += .5235987756 * Math.max(.3, 1 + Math.abs(this.scrollVelocity) * 3) * dt; this.coins.rotation.set(this.angle, 0, Math.PI / 2);
    if (hand) {
      hand.getWorldPosition(this.coins.position);
      const t = range(progress, .1, .45); this.coins.position.add(this.coinOffset.set(-.5 + t * .25, .1, -.02 + t * .02));
    }
    this.coinStates.forEach((c, i) => {
      const target = Number(progress >= .1 + i * .00625 && progress < .4 + i * .00625);
      if (c.target !== target) { c.target = target; c.start = c.radius; c.elapsed = 0; }
      c.elapsed = Math.min(.45, c.elapsed + dt); const t = c.elapsed / .45;
      const ease = t >= 1 ? 1 : t <= 0 ? 0 : Math.pow(2, -8 * t) * Math.sin((t - .9 / 4) * (2 * Math.PI) / .9) + 1;
      c.radius = c.start + (target - c.start) * ease;
      c.mesh.position.set(Math.cos(c.angle) * c.radius * .12, 0, Math.sin(c.angle) * c.radius * .12); c.mesh.scale.setScalar(.1 + .9 * c.radius);
      c.mesh.visible = c.radius > .001; if (c.mesh.visible) { this.coins.visible = true; c.mesh.rotation.y += 2 * dt; }
    });
  }
  set visible(value) { this.portal.visible = value; this.coins.visible = value; }
  renderBackground(renderer) { renderer.render(this.bgScene, this.bgCamera); }
}
