import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

export class Assets {
  constructor(renderer, onProgress) {
    this.manager = new THREE.LoadingManager();
    this.manager.onProgress = (_, loaded, total) => onProgress(loaded / total);
    this.draco = new DRACOLoader(this.manager).setDecoderPath('/assets/onboarding/vendor/draco/');
    this.ktx = new KTX2Loader(this.manager).setTranscoderPath('/assets/onboarding/vendor/basis/').detectSupport(renderer);
    this.gltf = new GLTFLoader(this.manager).setDRACOLoader(this.draco).setKTX2Loader(this.ktx);
    this.textures = new THREE.TextureLoader(this.manager);
    this.cache = new Map();
  }
  load(path) {
    if (!this.cache.has(path)) {
      const loader = path.endsWith('.glb') ? this.gltf : path.endsWith('.ktx2') ? this.ktx : this.textures;
      this.cache.set(path, loader.loadAsync('/' + path).then(asset => {
        if (path.endsWith('.ktx2')) asset.colorSpace = THREE.SRGBColorSpace;
        return asset;
      }));
    }
    return this.cache.get(path);
  }
  dispose() { this.draco.dispose(); this.ktx.dispose(); }
}

export class AnimatedModel {
  constructor(gltf, material) {
    this.group = gltf.scene;
    this.mixer = new THREE.AnimationMixer(this.group);
    this.actions = [];
    this.duration = Math.max(0, ...gltf.animations.map(a => a.duration));
    for (const animation of gltf.animations) {
      const action = this.mixer.clipAction(animation);
      action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play(); action.paused = true;
      this.actions.push(action);
    }
    this.group.traverse(node => {
      node.frustumCulled = false;
      if (node.isMesh && material) node.material = material;
    });
    this.scrub(0);
  }
  setTime(seconds) {
    for (const action of this.actions) {
      action.enabled = true; action.paused = true;
      action.time = Math.max(0, Math.min(seconds, action.getClip().duration));
    }
    this.mixer.update(0); this.group.updateMatrixWorld(true);
  }
  scrub(progress) { this.setTime(Math.min(1, Math.max(0, progress)) * this.duration); }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.group); }
}
