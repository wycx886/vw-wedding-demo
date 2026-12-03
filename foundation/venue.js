import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createEnvironment } from './environment.js';
import { buildInstancedWiFiGrass, stoneFootprints } from './grass.js';
import { patchLawnMaterial, buildCliffPlanting } from './landscape.js';
export { MOODS } from './environment.js';

function instanceRepeatedDetails(root) {
  const buckets = new Map();
  root.traverse(node => {
    if (!node.userData.v25Instance) return;
    node.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.children.length || mesh.isSkinnedMesh || mesh.isInstancedMesh ||
          mesh.matrixWorld.determinant() <= 0 || mesh.morphTargetInfluences || Array.isArray(mesh.material) ||
          mesh.material.transparent || mesh.material.transmission > 0) return;
      const key = [mesh.geometry.uuid, mesh.material.uuid, mesh.castShadow, mesh.receiveShadow,
        mesh.renderOrder, mesh.layers.mask].join('/');
      if (!buckets.has(key)) buckets.set(key, new Set());
      buckets.get(key).add(mesh);
    });
  });
  const toRoot = root.matrixWorld.clone().invert(), matrix = new THREE.Matrix4();
  for (const bucket of buckets.values()) {
    if (bucket.size < 2) continue;
    const first = bucket.values().next().value;
    const group = new THREE.InstancedMesh(first.geometry, first.material, bucket.size);
    group.name = 'v25 instances · ' + first.material.name;
    group.castShadow = first.castShadow;
    group.receiveShadow = first.receiveShadow;
    group.renderOrder = first.renderOrder;
    group.layers.mask = first.layers.mask;
    let i = 0;
    for (const mesh of bucket) {
      group.setMatrixAt(i++, matrix.multiplyMatrices(toRoot, mesh.matrixWorld));
      mesh.visible = false;
    }
    group.computeBoundingSphere();
    root.add(group);
  }
}

// Build the fixed v29 venue independently of the ceremony layout and camera UI.
export async function createVenueFoundation({ scene, renderer, assets, onProgress }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const { scene: root } = await new GLTFLoader().loadAsync(assets.model, onProgress);
  root.updateMatrixWorld(true);
  const lawns = [], stone = [], poolNormals = new Set();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const name = mesh.name + ' ' + mesh.parent.name;
    if (/原有圆台|草阶[1-7].*(石面|石材立面)/.test(name)) stone.push(mesh);
    if (mesh.userData.surface === 'shoreOverlay') {
      mesh.material.depthWrite = false;
      mesh.material.transparent = true;
      return;
    }
    if (mesh.userData.wifiGrass || /草阶.*缓坡草面|圆台周围/.test(name)) lawns.push(mesh);
    const ocean = mesh.userData.surface === 'ocean' || mesh.name === '海面';
    const pool = mesh.userData.surface === 'pool' || mesh.name.includes('倒影池水');
    const caster = mesh.userData.v25Instance || mesh.parent.userData.v25Instance ||
      /场界树木|园亭|绿篱|草阶|挡土墙|崖脚礁石|入口树|白色石门|火山岩|SKY Deck|雕塑白树|三角梅|凤凰木|原有圆台|中央水景/.test(mesh.name);
    mesh.castShadow = !pool && !ocean && Boolean(caster);
    mesh.receiveShadow = !ocean;
    for (const material of [].concat(mesh.material)) {
      if (material.map) material.map.anisotropy = anisotropy;
      if (/实拍短剪草坪/.test(material.name)) patchLawnMaterial(material);
      if (material.normalMap) material.normalMap.anisotropy = anisotropy;
      if (pool) {
        material.roughness = .05;
        material.metalness = .12;
        material.envMapIntensity = 1.65;
        if (material.normalMap) {
          material.normalMap.wrapS = material.normalMap.wrapT = THREE.RepeatWrapping;
          poolNormals.add(material.normalMap);
        }
      }
      if (mesh.name.includes('玻璃栏板')) {
        Object.assign(material, { transparent: true, opacity: .26, roughness: .05, depthWrite: false });
      }
    }
  });
  instanceRepeatedDetails(root);
  // Cliff-top bougainvillea band + frangipani/canopy trees on the bare stretches of cliff.
  const planting = buildCliffPlanting(root);
  root.add(planting);
  console.info('cliff planting', JSON.stringify(planting.userData.stats));
  scene.add(root);
  const time = { value: 0 };
  const grass = buildInstancedWiFiGrass(lawns, stone, time);
  for (const blades of grass) root.add(blades);
  const environment = await createEnvironment({ scene, renderer, root, assets, time });

  // An overlay can cover the grass under a temporary floor. Restore the exact
  // original transform of every blade when the overlay is removed.
  const originals = grass.map(blades => blades.instanceMatrix.array.slice());
  const point = new THREE.Vector3();
  let footprints = [];
  function setGroundCoverFootprints(meshes) {
    if (meshes.length === footprints.length && meshes.every((mesh, i) => footprints[i] === mesh)) return;
    footprints = meshes.slice();
    meshes.forEach(mesh => mesh.updateWorldMatrix(true, false));
    const covered = meshes.length ? stoneFootprints(meshes, .045) : null;
    grass.forEach((blades, group) => {
      const matrices = blades.instanceMatrix.array;
      matrices.set(originals[group]);
      if (covered) {
        for (let offset = 0; offset < matrices.length; offset += 16) {
          point.fromArray(matrices, offset + 12);
          if (covered(point)) matrices[offset + 13] -= 4;
        }
      }
      blades.instanceMatrix.needsUpdate = true;
    });
  }
  function setQuality(high) {
    environment.setQuality(high);
    for (const blades of grass) blades.visible = high;
  }
  function update(seconds) {
    time.value = seconds;
    for (const normal of poolNormals) normal.offset.set((seconds * .018) % 1, (-seconds * .012) % 1);
  }
  return { root, setMood: environment.setMood, setQuality, update, setGroundCoverFootprints };
}
