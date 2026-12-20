import * as THREE from 'three';
import { friprepStarPoints } from '../brand.js';

export function createStarTunnelGeometry({ minY, maxY, radius, centerX = 0, centerZ = 0, segments = 128 }) {
  const profile = friprepStarPoints(radius), count = profile.length, stride = count + 1;
  const positions = [], uvs = [], indices = [];
  for (let j = 0; j <= segments; j++) {
    const y = minY + (maxY - minY) * j / segments;
    for (let i = 0; i <= count; i++) {
      const [x, z] = profile[i % count];
      positions.push(centerX + x, y, centerZ + z); uvs.push(i / count, j / segments);
    }
  }
  for (let j = 0; j < segments; j++) for (let i = 0; i < count; i++) {
    const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}
