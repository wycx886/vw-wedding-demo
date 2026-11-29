import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Water } from 'three/addons/objects/Water.js';

// Shared lighting and atmosphere for the AYANA SKY venue and its arrangements.
export const MOODS = {
  day: {
    label: '正午',
    elevation: 85,
    azimuth: 95,
    sunColor: 0xfffdfa,
    sunIntensity: 4.2,
    hemiSky: 0xc1ddfa,
    hemiGround: 0x656b4d,
    hemiIntensity: 0.90,
    envIntensity: 0.63,
    bgIntensity: 1,
    bgRotationY: THREE.MathUtils.degToRad(95 - 54),
    exposure: 1.02,
    fogColor: 0xa5cde4,
    fogDensity: 0.000030,
    waterColor: 0x11879c,
    waterSunColor: 0xfff4d6,
    shoreIntensity: 1,
    bloomStrength: 0.08,
    bloomThreshold: 1.35,
    lanternEmissive: 0.25,
    lanternLight: 0.0,
  },
  sunset: {
    label: '夕阳',
    elevation: 4.6,
    azimuth: -102,
    sunColor: 0xffb671,
    sunIntensity: 1.85,
    hemiSky: 0xffdfc2,
    hemiGround: 0x735d52,
    hemiIntensity: 0.88,
    envIntensity: 0.75,
    bgIntensity: 1,
    bgRotationY: THREE.MathUtils.degToRad(-102 - 50.6),
    exposure: 0.98,
    fogColor: 0xcfa488,
    fogDensity: 0.000050,
    waterColor: 0x123247,
    waterSunColor: 0xffb674,
    shoreIntensity: 0.34,
    bloomStrength: 0,
    bloomThreshold: 1.15,
    lanternEmissive: 3.4,
    lanternLight: 5.5,
  },
  twilight: {
    label: '傍晚',
    elevation: 7.5,
    azimuth: -101,
    sunColor: 0x7694d4,
    sunIntensity: 0.19,
    hemiSky: 0x355391,
    hemiGround: 0x151d26,
    hemiIntensity: 0.22,
    envIntensity: 0.065,
    bgIntensity: 0.045,
    bgRotationY: 4.55,
    exposure: 0.62,
    fogColor: 0x203452,
    fogDensity: 0.000060,
    waterColor: 0x071a2b,
    waterSunColor: 0x465675,
    shoreIntensity: 0.13,
    bloomStrength: 0.07,
    bloomThreshold: 1.05,
    lanternEmissive: 3.6,
    lanternLight: 6.0,
  },
};

function sunDirFromAngles(elevDeg, azimDeg) {
  const phi = THREE.MathUtils.degToRad(90 - elevDeg);
  const theta = THREE.MathUtils.degToRad(azimDeg);
  return new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
}

function createMoon() {
  const distance = 18000;
  const radius = distance * Math.tan(THREE.MathUtils.degToRad(0.52));
  const geometry = new THREE.SphereGeometry(radius, 64, 40);
  const normals = geometry.attributes.normal;
  const colors = new Float32Array(normals.count * 3);
  const normal = new THREE.Vector3();
  const sunlight = new THREE.Vector3(0.62, 0.32, -0.72).normalize();
  const direction = sunDirFromAngles(MOODS.twilight.elevation, MOODS.twilight.azimuth);
  for (let i = 0; i < normals.count; i++) {
    normal.fromBufferAttribute(normals, i);
    const lit = Math.max(0, normal.dot(sunlight));
    colors.set([0.035 + 3.2 * lit, 0.045 + 3.0 * lit, 0.065 + 2.6 * lit], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const disc = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  disc.position.copy(direction).multiplyScalar(distance);
  disc.visible = false;
  return disc;
}

// Build one panorama per daytime preset so sky fill and planar reflections
// agree in every viewing direction. The mesh supplies the solar disc.
function buildDaylightSky(mood, cloudMap) {
  const sunset = Boolean(cloudMap);
  const width = 768, height = 384;
  const pixels = new Uint16Array(width * height * 4);
  const sun = sunDirFromAngles(mood.elevation, mood.azimuth - THREE.MathUtils.radToDeg(mood.bgRotationY));
  const zenith = new THREE.Color(sunset ? 0x7188ae : 0x2477bd);
  const horizon = new THREE.Color(sunset ? 0xffc198 : 0xa4d1eb);
  const glow = new THREE.Color(sunset ? 0xffc382 : 0xfffdf8);
  const color = new THREE.Color();
  const { toHalfFloat, fromHalfFloat } = THREE.DataUtils;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const latitude = (v - 0.5) * Math.PI;
    const altitude = Math.sin(latitude);
    const skyMix = 1 - Math.exp(-Math.max(0, altitude) * (sunset ? 2.9 : 6.2));
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const lon = (u - 0.5) * 2 * Math.PI;
      const alignment = altitude * sun.y + Math.cos(latitude) * (Math.cos(lon) * sun.x + Math.sin(lon) * sun.z);
      const distance = Math.max(0, 1 - alignment);
      color.lerpColors(horizon, zenith, skyMix);
      if (cloudMap) {
        // Retain a little photographed cloud detail with a bounded contrast.
        const { width: w, height: h, data } = cloudMap.image;
        const index = 4 * (Math.floor((1 - v) * h) * w + Math.floor(u * w));
        const sample = fromHalfFloat(data[index + 1]);
        color.multiplyScalar(0.70 + 0.58 * sample / (1.8 + sample));
      }
      const halo = sunset
        ? 0.48 * Math.exp(-distance * 8) + 1.8 * Math.exp(-distance * 490)
        : 0.12 * Math.exp(-distance * 16) + 2.4 * Math.exp(-distance * 760);
      color.r += halo * glow.r;
      color.g += halo * glow.g;
      color.b += halo * glow.b;
      const i = 4 * (y * width + x);
      pixels[i] = toHalfFloat(color.r);
      pixels[i + 1] = toHalfFloat(color.g);
      pixels[i + 2] = toHalfFloat(color.b);
      pixels[i + 3] = toHalfFloat(1);
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function blendNearshoreWater(ocean, overlay) {
  const mat = ocean.material;
  mat.uniforms.daylightWater = { value: 1 };
  mat.uniforms.shoreIntensity = { value: 1 };
  mat.fragmentShader = mat.fragmentShader.replace('uniform vec3 waterColor;',
    'uniform vec3 waterColor;\nuniform float daylightWater;').replace('vec3 albedo = mix(', `
    float dayBody = daylightWater * smoothstep(0.022, 0.14, eyeDirection.y);
    vec3 sunlitWater = waterColor * (0.62 + 0.38 * max(dot(surfaceNormal, sunDirection), 0.0));
    scatter = mix(scatter, sunlitWater, 0.70 * dayBody);
    diffuseLight *= mix(vec3(1.0), vec3(0.08, 0.71, 0.97), dayBody);
    reflectance *= 1.0 - 0.40 * dayBody;
    vec3 albedo = mix(`);
  const bounds = overlay?.userData.shoreBounds;
  const map = overlay?.material.map;
  if (!map || !Array.isArray(bounds) || bounds.length !== 4) return;
  mat.uniforms.shoreTexture = { value: map };
  mat.uniforms.shoreBounds = { value: new THREE.Vector4(...bounds) };
  mat.fragmentShader = mat.fragmentShader.replace('uniform vec3 waterColor;', `
    uniform vec3 waterColor;
    uniform sampler2D shoreTexture;
    uniform vec4 shoreBounds;
    uniform float shoreIntensity;
  `).replace('vec3 outgoingLight = albedo;', `
    vec2 shoreUV = vec2((worldPosition.x - shoreBounds.x) / (shoreBounds.z - shoreBounds.x),
                         (shoreBounds.w + worldPosition.z) / (shoreBounds.w - shoreBounds.y));
    if (all(greaterThanEqual(shoreUV, vec2(0.0))) && all(lessThanEqual(shoreUV, vec2(1.0)))) {
      vec4 shore = texture2D(shoreTexture, shoreUV);
      float amount = shore.a * shoreIntensity;
      // Ripple normals, the planar reflection and the sun glint remain visible
      // over the shallow-water colour. Foam already follows the traced shoreline.
      vec3 shallowSurface = mix(shore.rgb, reflectionSample, reflectance) + specularLight * reflectance;
      albedo = mix(albedo, shallowSurface, amount);
    }
    vec3 outgoingLight = albedo;
  `);
  mat.needsUpdate = true;
}

// The v29 venue's high-quality mode renders one Water.js surface. Its GLB
// shoreline supplies both the colour of the shallows and the mapped surf.
function createVenueWater(root, normals, time) {
  let baseOcean, overlay;
  root.traverse(object => {
    if (!object.isMesh) return;
    if (object.userData.surface === 'shoreOverlay') {
      overlay = object;
      overlay.material.depthWrite = false;
      overlay.material.transparent = true;
    }
    if (object.userData.surface === 'ocean' || object.name === '海面') baseOcean = object;
  });
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  const ocean = new Water(new THREE.PlaneGeometry(42000, 42000), {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: normals,
    sunDirection: new THREE.Vector3(),
    sunColor: MOODS.day.waterSunColor,
    waterColor: MOODS.day.waterColor,
    distortionScale: 1.8,
    fog: true,
  });
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(-25, -31.02, 20);
  ocean.name = 'AYANA SKY · 海面';
  ocean.material.uniforms.time = { get value() { return time.value * .35; } };
  blendNearshoreWater(ocean, overlay);
  root.add(ocean);

  function setQuality(high) {
    // Older venue exports can lack a static sea. Keep their reflective sea visible.
    ocean.visible = high || !baseOcean;
    if (baseOcean) baseOcean.visible = !ocean.visible;
    if (overlay) overlay.visible = !ocean.visible;
  }
  return { uniforms: ocean.material.uniforms, overlay, setQuality };
}

export async function createEnvironment({ scene, renderer, root, assets, time }) {
  const loader = new HDRLoader();
  const [clouds, twilight, normals] = await Promise.all([
    loader.loadAsync(assets.sunsetSky),
    loader.loadAsync(assets.twilightSky),
    new THREE.TextureLoader().loadAsync(assets.waterNormals),
  ]);
  twilight.mapping = THREE.EquirectangularReflectionMapping;
  const skies = { day: buildDaylightSky(MOODS.day), sunset: buildDaylightSky(MOODS.sunset, clouds), twilight };
  clouds.dispose();

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(18000 * Math.tan(THREE.MathUtils.degToRad(.46)), 48, 24),
    new THREE.MeshBasicMaterial({ fog: false }),
  );
  const moon = createMoon();
  const { uniforms: water, overlay, setQuality } = createVenueWater(root, normals, time);

  const key = new THREE.DirectionalLight();
  key.target.position.set(-10, 0, 26);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 280 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00018;
  key.shadow.normalBias = 0.02;
  const hemi = new THREE.HemisphereLight();
  scene.add(key, key.target, hemi, sun, moon);

  const lamps = [
    [-23, 2.8, 50.9], [-28.5, 2.8, 50.9], [-10.5, 2.8, 50.9], [.14, 2.2, -.28], [-11, 2.8, 5],
  ].map(position => {
    const lamp = new THREE.PointLight(0xffb45c, 0, 28, 1.5);
    lamp.position.fromArray(position);
    scene.add(lamp);
    return lamp;
  });
  const bulbs = new Set();
  root.traverse(object => {
    if (!object.isMesh || !(object.userData.emissiveGroup === 'lantern' || /灯龛|灯球/.test(object.name))) return;
    for (const material of [].concat(object.material)) {
      if (!material.emissive) continue;
      material.emissive.setHex(0xffb554);
      bulbs.add(material);
    }
  });

  function setMood(name) {
    if (!Object.hasOwn(MOODS, name)) return;
    const mood = MOODS[name];
    const direction = sunDirFromAngles(mood.elevation, mood.azimuth);
    moon.visible = name === 'twilight';
    sun.visible = !moon.visible;
    sun.scale.setScalar(name === 'day' ? .267 / .46 : 1);
    sun.position.copy(direction).multiplyScalar(18000);
    sun.material.color.setHex(mood.sunColor).multiplyScalar(name === 'day' ? 18 : 12);

    key.position.copy(key.target.position).addScaledVector(direction, 145);
    key.color.setHex(mood.sunColor);
    key.intensity = mood.sunIntensity;
    hemi.color.setHex(mood.hemiSky);
    hemi.groundColor.setHex(mood.hemiGround);
    hemi.intensity = mood.hemiIntensity;
    scene.environment = scene.background = skies[name];
    scene.environmentRotation.y = scene.backgroundRotation.y = mood.bgRotationY;
    scene.backgroundIntensity = mood.bgIntensity;
    scene.environmentIntensity = mood.envIntensity;
    renderer.toneMappingExposure = mood.exposure;
    scene.fog = new THREE.FogExp2(mood.fogColor, mood.fogDensity);

    water.sunDirection.value.copy(direction);
    water.sunColor.value.setHex(mood.waterSunColor);
    water.waterColor.value.setHex(mood.waterColor);
    water.daylightWater.value = name === 'day' ? 1 : 0;
    water.shoreIntensity.value = mood.shoreIntensity;
    if (overlay) overlay.material.opacity = mood.shoreIntensity;
    for (const bulb of bulbs) bulb.emissiveIntensity = mood.lanternEmissive;
    for (const lamp of lamps) lamp.intensity = mood.lanternLight;
    renderer.shadowMap.needsUpdate = true;
  }

  setMood('day');
  setQuality(true);
  return { setMood, setQuality };
}
