// AYANA SKY landscape fixes (merged from Claude's v27 into the v29 foundation; the GLB itself is unchanged).
//  1. Lawn: mowing stripes + warm/dry patch variation, matching the striped Zoysia in the real aerials.
//  2. Cliff-top planting: bougainvillea band on the cliff shoulder + frangipani / canopy trees inland,
//     for the stretches of cliff the v26 model left bare (z 19–118 and the far south, z < −32).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- 1. lawn shading
const LAWN_FUNCS = /* glsl */`
  float lawnHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float lawnNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(lawnHash(i), lawnHash(i + vec2(1.0, 0.0)), u.x),
               mix(lawnHash(i + vec2(0.0, 1.0)), lawnHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  vec3 lawnGrade(vec3 c, vec2 w, float stripeAmp) {
    // Mower passes ~1.6 m wide, running roughly along the cliff (alternating light / dark).
    float s = smoothstep(0.42, 0.58, abs(fract(dot(w, vec2(0.94, 0.34)) / 3.2) * 2.0 - 1.0));
    // Large soft patches: sun-dried warm areas vs. lusher shade areas.
    float n = lawnNoise(w * 0.09) * 0.65 + lawnNoise(w * 0.31) * 0.35;
    float dry = smoothstep(0.45, 0.85, n);
    c *= mix(1.0 - stripeAmp, 1.0 + stripeAmp, s);
    c *= mix(vec3(0.95, 0.98, 1.0), vec3(1.10, 1.05, 0.78), dry);
    // Pull the overall tone from cool/olive toward the warm tropical green of the photos.
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(vec3(l), c, 1.08) * vec3(1.03, 1.02, 0.90);
    return c;
  }
`;

export function patchLawnMaterial(mat) {
  if (mat.userData.v27Lawn) return;
  mat.userData.v27Lawn = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.vertexShader = 'varying vec3 vLawnW;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vLawnW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = 'varying vec3 vLawnW;\n' + LAWN_FUNCS + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      diffuseColor.rgb = lawnGrade(diffuseColor.rgb, vLawnW.xz, 0.06);`);
  };
  mat.customProgramCacheKey = () => 'v27-lawn';
  mat.needsUpdate = true;
}

// The instanced 3D blades sit on the same lawn: give them the same stripe/patch field so the
// near-camera grass and the ground texture agree.
export function patchBladeShader(shader) {
  shader.vertexShader = 'varying vec2 vBladeRoot;\n' + shader.vertexShader.replace('vec3 root = instanceMatrix[3].xyz;',
    'vec3 root = instanceMatrix[3].xyz;\n      vBladeRoot = root.xz;');
  shader.fragmentShader = 'varying vec2 vBladeRoot;\n' + LAWN_FUNCS + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    diffuseColor.rgb = lawnGrade(diffuseColor.rgb, vBladeRoot, 0.10);`);
}

// ---------------------------------------------------------------- 2. cliff planting
function seeded(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function lumpyBlob(rand, detail, rough) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, v = new THREE.Vector3();
  // displace per unique direction so faces stay closed
  const cache = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = v.toArray().map(n => n.toFixed(3)).join();
    if (!cache.has(k)) cache.set(k, 1 + (rand() - 0.5) * rough);
    v.multiplyScalar(cache.get(k));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Bougainvillea clump: several lumpy leaf masses merged into one cushion-shaped shrub (unit size).
function bougainvilleaLeaves(rand) {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const b = lumpyBlob(rand, 1, 0.45);
    const s = 0.38 + rand() * 0.28;
    const a = rand() * Math.PI * 2, r = rand() * 0.55;
    b.scale(s, s * (0.75 + rand() * 0.3), s);
    b.translate(Math.cos(a) * r, 0.25 + rand() * 0.35, Math.sin(a) * r);
    parts.push(b);
  }
  return mergeGeometries(parts);
}

// Bracts: many small flat petals scattered over the outer upper shell of the clump.
function bougainvilleaBracts(rand) {
  const parts = [];
  for (let i = 0; i < 90; i++) {
    const petal = new THREE.CircleGeometry(0.075 + rand() * 0.05, 5);
    const dir = new THREE.Vector3(rand() - 0.5, 0.15 + rand() * 0.85, rand() - 0.5).normalize();
    const pos = dir.clone().multiplyScalar(0.62 + rand() * 0.2);
    pos.y = pos.y * 0.75 + 0.3;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    petal.applyQuaternion(q);
    petal.translate(pos.x, pos.y, pos.z);
    parts.push(petal.index ? petal.toNonIndexed() : petal);
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

function templateParts(objects) {
  const box = new THREE.Box3();
  for (const o of objects) box.expandByObject(o);
  const base = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
  const toLocal = new THREE.Matrix4().makeTranslation(-base.x, -base.y, -base.z);
  const parts = [];
  for (const o of objects) {
    o.traverse(m => {
      if (!m.isMesh || m.isInstancedMesh) return;
      parts.push({ geometry: m.geometry, material: m.material, local: toLocal.clone().multiply(m.matrixWorld) });
    });
  }
  return { parts, height: box.max.y - box.min.y };
}

function findByName(scene, re) {
  const out = [];
  scene.traverse(o => { if (re.test(o.name)) out.push(o); });
  return out;
}

function findMaterial(scene, name) {
  let found = null;
  scene.traverse(o => {
    if (found || !o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.name === name) found = m;
  });
  return found;
}

/**
 * Builds the cliff-top planting. Every candidate spot is checked by a vertical raycast: the first
 * thing hit must be lawn (so nothing lands on paths, stone, water, roofs, the deck or existing trees).
 */
export function buildCliffPlanting(scene) {
  scene.updateMatrixWorld(true);
  const rand = seeded(20270915);
  const group = new THREE.Group();
  group.name = 'v27 · 崖边补植（三角梅花带 + 鸡蛋花/乔木）';

  const targets = [];
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (o.name === '海面' || o.material?.type === 'ShaderMaterial' || o.userData.surface === 'shoreOverlay') return;
    targets.push(o);
  });
  const isLawn = m => /草坪/.test((Array.isArray(m) ? m[0] : m)?.name || '');
  const rc = new THREE.Raycaster(); const down = new THREE.Vector3(0, -1, 0);
  const origin = new THREE.Vector3();
  function ground(x, z) {
    origin.set(x, 40, z); rc.set(origin, down); rc.far = 80;
    const hit = rc.intersectObjects(targets, false)[0];
    if (!hit || hit.point.y < -6) return null;
    return { y: hit.point.y, lawn: isLawn(hit.object.material), normalY: hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y : 1 };
  }
  function clearLawn(x, z, r) {
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      const g = ground(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (!g || !g.lawn) return false;
    }
    return true;
  }

  // Cliff edge: per row, march inland from the sea (−x) to the first lawn above the rock,
  // then to the shoulder where the slope meets the plateau.
  const rows = [];
  const bands = [[-44, -32.5], [19.5, 118]];
  for (const [z0, z1] of bands) {
    for (let z = z0; z <= z1; z += 1.1) {
      let lip = null;
      for (let x = -48; x <= 14; x += 0.5) {
        const g = ground(x, z);
        if (g && g.y > -4.6) { lip = { x, g }; break; }
      }
      if (!lip) continue;
      const plateau = ground(lip.x + 7, z);
      if (!plateau) continue;
      let shoulder = lip.x;
      for (let x = lip.x; x <= lip.x + 7; x += 0.5) {
        const g = ground(x, z);
        if (g && g.y >= plateau.y - 1.4) { shoulder = x; break; }
      }
      rows.push({ z, lip: lip.x, shoulder, top: plateau.y });
    }
  }

  // --- bougainvillea band (shoulder, slightly toward the drop)
  const shrubs = [];
  const why = {};
  const no = k => { why[k] = (why[k] || 0) + 1; };
  for (const r of rows) {
    let placed = 0;
    for (let k = 0; k < 6 && placed < 2; k++) {
      const x = THREE.MathUtils.lerp(r.lip + 0.4, r.shoulder + 1.6, rand());
      const z = r.z + (rand() - 0.5) * 1.0;
      const g = ground(x, z);
      if (!g) { no('s:none'); continue; }
      if (!g.lawn) { no('s:notlawn'); continue; }
      if (g.normalY < 0.35) { no('s:steep'); continue; }
      if (!clearLawn(x, z, 0.5)) { no('s:ring'); continue; }
      const s = 0.9 + rand() * 0.9;
      shrubs.push({ x, y: g.y - 0.15, z, s, h: 0.7 + rand() * 0.6, rot: rand() * Math.PI * 2, bloom: rand() });
      placed++;
    }
  }

  const leafMat = findMaterial(scene, 'v24 · 三角梅绿叶1') || new THREE.MeshStandardMaterial({ color: 0x3d6a2c, roughness: 0.85 });
  const leafMat2 = findMaterial(scene, 'v24 · 三角梅绿叶2') || leafMat;
  const flowerMat = (findMaterial(scene, 'v24 · 三角梅紫红花1') || new THREE.MeshStandardMaterial({ color: 0xc4237a, roughness: 0.7 })).clone();
  const flowerMat2 = (findMaterial(scene, 'v24 · 三角梅洋红花2') || flowerMat).clone();
  for (const m of [flowerMat, flowerMat2]) { m.side = THREE.DoubleSide; }

  const variants = [0, 1, 2].map(() => ({ leaves: bougainvilleaLeaves(rand), bracts: bougainvilleaBracts(rand) }));
  const dummy = new THREE.Object3D();
  variants.forEach((v, vi) => {
    const mine = shrubs.filter((_, i) => i % 3 === vi);
    if (!mine.length) return;
    const leaves = new THREE.InstancedMesh(v.leaves, vi === 1 ? leafMat2 : leafMat, mine.length);
    const bracts = new THREE.InstancedMesh(v.bracts, vi === 2 ? flowerMat2 : flowerMat, mine.length);
    mine.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.set(s.s, s.s * s.h, s.s);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      // a few shrubs are mostly green (real hedges are not uniformly in bloom)
      if (s.bloom < 0.15) dummy.scale.multiplyScalar(0.0001);
      dummy.updateMatrix();
      bracts.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [leaves, bracts]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); }
    leaves.name = 'v27 · 三角梅叶丛'; bracts.name = 'v27 · 三角梅花苞';
  });

  // --- trees inland of the band
  const trees = [];
  let lastZ = -1e9;
  for (const r of rows) {
    if (r.z - lastZ < 4.2 + rand() * 2.5) continue;
    for (const off of [2.4, 3.8, 5.2, 6.8, 8.4]) {
      const x = r.shoulder + off + (rand() - 0.5) * 0.8;
      const z = r.z + (rand() - 0.5) * 1.5;
      const g = ground(x, z);
      if (!g) { no('t:none'); continue; }
      if (!g.lawn) { no('t:notlawn'); continue; }
      if (g.normalY < 0.8) { no('t:steep'); continue; }
      if (!clearLawn(x, z, 1.8)) { no('t:ring'); continue; }
      trees.push({ x, y: g.y - 0.05, z, kind: rand() < 0.65 ? 'frangipani' : 'canopy', rot: rand() * Math.PI * 2, s: rand() });
      lastZ = r.z;
      break;
    }
  }

  const frangipani = findByName(scene, /^中央水景_·_盆栽鸡蛋花\+1$/);
  const canopyTrunk = findByName(scene, /^场界树木_·_15_·_枝干$/);
  const canopyCrown = findByName(scene, /^场界树木_·_15_·_树冠$/);
  const templates = {
    frangipani: frangipani.length ? templateParts(frangipani) : null,
    canopy: canopyTrunk.length && canopyCrown.length ? templateParts([...canopyTrunk, ...canopyCrown]) : null,
  };
  for (const kind of Object.keys(templates)) {
    const t = templates[kind];
    const mine = trees.filter(tr => tr.kind === kind);
    if (!t || !mine.length) continue;
    for (const part of t.parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, mine.length);
      mine.forEach((tr, i) => {
        // frangipani: pot specimen (~1.5 m) grown to a 3.5–4.8 m clifftop tree; canopy: 0.7–0.95×
        const scale = kind === 'frangipani' ? 2.4 + tr.s * 0.8 : 0.7 + tr.s * 0.25;
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(tr.x, tr.y, tr.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tr.rot),
          new THREE.Vector3(scale, scale, scale),
        ).multiply(part.local);
        im.setMatrixAt(i, m);
      });
      im.castShadow = true; im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = `v27 · 崖顶${kind === 'frangipani' ? '鸡蛋花' : '乔木'}`;
      group.add(im);
    }
  }

  group.userData.stats = { shrubs: shrubs.length, trees: trees.length, rows: rows.length, why };
  return group;
}

