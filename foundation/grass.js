import * as THREE from 'three';
import { patchBladeShader } from './landscape.js';

// World-space XZ index of projected stone triangles. The margin surrounds the
// actual footprint, including bevels and vertical faces, without cutting seams
// between adjacent grass triangles.
export function stoneFootprints(meshes, margin) {
  const cells = new Map();
  const cellSize = 0.5;
  const key = (x, z) => x + ',' + z;
  for (const mesh of meshes) {
    const { attributes, index } = mesh.geometry;
    const count = index ? index.count : attributes.position.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3()
        .fromBufferAttribute(attributes.position, index ? index.getX(i + k) : i + k)
        .applyMatrix4(mesh.matrixWorld));
      const tri = { a, b, c };
      const x0 = Math.floor((Math.min(a.x, b.x, c.x) - margin) / cellSize);
      const x1 = Math.floor((Math.max(a.x, b.x, c.x) + margin) / cellSize);
      const z0 = Math.floor((Math.min(a.z, b.z, c.z) - margin) / cellSize);
      const z1 = Math.floor((Math.max(a.z, b.z, c.z) + margin) / cellSize);
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const id = key(x, z);
          if (!cells.has(id)) cells.set(id, []);
          cells.get(id).push(tri);
        }
      }
    }
  }
  const cross = (a, b, p) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  function nearEdge(p, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = THREE.MathUtils.clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return (p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2 <= margin * margin;
  }
  return p => {
    const list = cells.get(key(Math.floor(p.x / cellSize), Math.floor(p.z / cellSize)));
    if (!list) return false;
    for (const { a, b, c } of list) {
      const ab = cross(a, b, p), bc = cross(b, c, p), ca = cross(c, a, p);
      const inside = Math.abs(ab + bc + ca) > 1e-10 &&
        ((ab >= 0 && bc >= 0 && ca >= 0) || (ab <= 0 && bc <= 0 && ca <= 0));
      if (inside || nearEdge(p, a, b) || nearEdge(p, b, c) || nearEdge(p, c, a)) return true;
    }
    return false;
  };
}

export function buildInstancedWiFiGrass(lawns, permanentStone, time) {
  // Bound the blade's footprint in every wind phase (width, tilt, wind and scale).
  const margin = 0.045;
  const hitsStone = stoneFootprints(permanentStone, margin);
  const tris = [];
  let totalArea = 0;
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  const pixels = new Map();
  for (const mesh of lawns) {
    const { attributes, index } = mesh.geometry;
    const map = mesh.material.map;
    if (map && !pixels.has(map)) {
      // Downsample only the albedo mip. Reading it once avoids full-resolution
      // copies and lets nearby blades inherit the actual turf colour at the root.
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(map.image, 0, 0, 96, 96);
      pixels.set(map, ctx.getImageData(0, 0, 96, 96).data);
    }
    const count = index ? index.count : attributes.position.count;
    for (let i = 0; i < count; i += 3) {
      const indices = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
      const [a, b, c] = indices.map(k => new THREE.Vector3()
        .fromBufferAttribute(attributes.position, k).applyMatrix4(mesh.matrixWorld));
      if ((a.y + b.y + c.y) / 3 < -0.35) continue;
      const normal = ab.subVectors(b, a).cross(ac.subVectors(c, a));
      const area = normal.length() * 0.5;
      if (area < 0.0005 || normal.y < area * 1.3) continue;
      totalArea += area;
      tris.push({ a, b, c, indices, mesh, cum: totalArea });
    }
  }
  if (!tris.length) return [];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.005, 0, 0,  0.005, 0, 0,  0, 0.044, 0.006,
  ], 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([
    0, 0.94, 0.34, 0, 0.94, 0.34, 0, 0.94, 0.34,
  ], 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute([
    0.72, 0.75, 0.70, 0.72, 0.75, 0.70, 1.17, 1.17, 1.10,
  ], 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float tip = clamp(position.y / 0.044, 0.0, 1.0);
      float wind = sin(uTime * 1.9 + root.x * 0.45 + root.z * 0.35) * 0.007
                 + sin(uTime * 3.1 + root.x * 0.9 - root.z * 0.7) * 0.003;
      transformed.xz += vec2(wind, wind * 0.6) * tip;
      transformed *= 1.0 - smoothstep(11.0, 32.0, distance(cameraPosition, root));
    `);
    patchBladeShader(shader); // mowing stripes + warm/dry patches, matching the ground texture
  };
  mat.customProgramCacheKey = () => 'wifi-blades-striped';

  let seed = 20270915;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const blades = [];
  const dummy = new THREE.Object3D(), pt = new THREE.Vector3(), uv = new THREE.Vector2();
  const tint = new THREE.Color(), texel = new THREE.Color();
  const nBlades = 48000;
  let placed = 0;
  for (let attempt = 0; placed < nBlades && attempt < nBlades * 4; attempt++) {
    const pick = rand() * totalArea;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tris[mid].cum < pick) lo = mid + 1;
      else hi = mid;
    }
    const tri = tris[lo];
    let u = rand(), v = rand();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    pt.copy(tri.a).multiplyScalar(w).addScaledVector(tri.b, u).addScaledVector(tri.c, v);
    if (hitsStone(pt)) continue;
    const attr = tri.mesh.geometry.attributes;
    const sample = (attribute, component) =>
      attribute[component](tri.indices[0]) * w + attribute[component](tri.indices[1]) * u + attribute[component](tri.indices[2]) * v;
    const surface = tri.mesh.material;
    tint.copy(surface.color);
    if (attr.color && surface.vertexColors) {
      tint.multiply(texel.setRGB(sample(attr.color, 'getX'), sample(attr.color, 'getY'), sample(attr.color, 'getZ')));
    }
    if (surface.map && attr.uv) {
      uv.set(sample(attr.uv, 'getX'), sample(attr.uv, 'getY'));
      surface.map.transformUv(uv);
      const x = THREE.MathUtils.clamp(Math.floor(uv.x * 96), 0, 95);
      const y = THREE.MathUtils.clamp(Math.floor(uv.y * 96), 0, 95);
      const data = pixels.get(surface.map), off = (y * 96 + x) * 4;
      tint.multiply(texel.setRGB(data[off] / 255, data[off + 1] / 255, data[off + 2] / 255, THREE.SRGBColorSpace));
    }

    dummy.position.set(pt.x, pt.y - 0.003, pt.z);
    dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
    const width = 0.78 + rand() * 0.47;
    dummy.scale.set(width, 0.70 + rand() * 0.55, width);
    dummy.updateMatrix();
    tint.multiplyScalar(0.94 + rand() * 0.12);
    blades.push({ matrix: dummy.matrix.clone(), color: tint.clone() });
    placed++;
  }
  const mesh = new THREE.InstancedMesh(geo, mat, blades.length);
  mesh.name = 'WiFi short grass';
  blades.forEach(({ matrix, color }, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color);
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return [mesh];
}

