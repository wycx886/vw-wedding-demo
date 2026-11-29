import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

// Lighting and sky calibration from the AYANA SKY v29 foundation viewer.
const MOODS = {
  day: {
    label: '上午',
    elevation: 58.7,
    azimuth: 95,
    sunColor: 0xfff6e8,
    sunIntensity: 3.85,
    hemiSky: 0xd0e6ff,
    hemiGround: 0x4e5f32,
    hemiIntensity: 1.05,
    envIntensity: 0.75,
    bgIntensity: 1,
    bgRotationY: THREE.MathUtils.degToRad(95 - 54),
    exposure: 1.30,
    fogColor: 0xb6cfdf,
    fogDensity: 0.000042,
    waterColor: 0x11879c,
    waterSunColor: 0xfff4d6,
    lanternEmissive: 0.25,
    lanternLight: 0.0,
  },
  sunset: {
    label: '夕阳',
    elevation: 1.9,
    azimuth: -102,
    sunColor: 0xffa65c,
    sunIntensity: 1.75,
    hemiSky: 0xffdfc2,
    hemiGround: 0x735d52,
    hemiIntensity: 0.88,
    envIntensity: 0.75,
    bgIntensity: 1,
    bgRotationY: THREE.MathUtils.degToRad(-102 - 50.6),
    exposure: 0.98,
    fogColor: 0xc9967a,
    fogDensity: 0.000050,
    waterColor: 0x123247,
    waterSunColor: 0xffaa5c,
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
  const zenith = new THREE.Color(sunset ? 0x7188ae : 0x348ee6);
  const horizon = new THREE.Color(sunset ? 0xffb587 : 0xc2e7ff);
  const glow = new THREE.Color(sunset ? 0xffbb73 : 0xfff9df);
  const color = new THREE.Color();
  const { toHalfFloat, fromHalfFloat } = THREE.DataUtils;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const latitude = (v - 0.5) * Math.PI;
    const altitude = Math.sin(latitude);
    const skyMix = 1 - Math.exp(-Math.max(0, altitude) * (sunset ? 2.9 : 3.8));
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
      const halo = (sunset ? 0.48 : 0.16) * Math.exp(-distance * 8)
        + (sunset ? 1.8 : 3.6) * Math.exp(-distance * 490);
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

// Sample the same sky as the background for distant ocean reflections. This
// avoids rendering the high-poly wedding flowers a second time for every frame.
function createOcean(normals, time) {
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      time,
      normals: { value: normals },
      sky: { value: null },
      rotation: { value: 0 },
      intensity: { value: 1 },
      direction: { value: new THREE.Vector3() },
      base: { value: new THREE.Color() },
      sparkle: { value: new THREE.Color() },
    },
    vertexShader: `
      varying vec3 point;
      #include <fog_pars_vertex>
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vec4 mvPosition = viewMatrix * world;
        point = world.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 point;
      uniform float time, rotation, intensity;
      uniform sampler2D normals, sky;
      uniform vec3 direction, base, sparkle;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec2 uv = point.xz;
        vec2 ripple = texture2D(normals, uv / 103. + time * vec2(.013,.006)).rg
                    + texture2D(normals, uv.yx / 83. - time * vec2(.009,.015)).rg - 1.;
        vec3 eye = normalize(cameraPosition - point);
        vec3 normal = normalize(vec3(ripple.x * .40, 1., ripple.y * .40));
        vec3 reflection = reflect(-eye, normal);
        reflection.y = abs(reflection.y);
        float c = cos(rotation), s = sin(rotation);
        vec3 skyDir = vec3(c * reflection.x - s * reflection.z, reflection.y,
                           s * reflection.x + c * reflection.z);
        vec3 reflected = texture2D(sky, equirectUv(skyDir)).rgb * intensity;
        float fresnel = .13 + .83 * pow(1. - clamp(dot(eye, normal), 0., 1.), 5.);
        float highlight = pow(max(0., dot(reflection, direction)), 340.);
        gl_FragColor = vec4(mix(base * (.48 + max(0., normal.y) * .18), reflected, fresnel)
                             + 2. * highlight * sparkle, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(42000, 42000), material);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(-25, -31.02, 20);
  return ocean;
}

export async function createLighting({ scene, renderer, key, hemi, venue, time }) {
  const loader = new HDRLoader();
  const [clouds, twilight, normals] = await Promise.all([
    loader.loadAsync('./materials/sunset-clouds.hdr'),
    loader.loadAsync('./materials/twilight-sky.hdr'),
    new THREE.TextureLoader().loadAsync('./materials/ocean-normal.png'),
  ]);
  twilight.mapping = THREE.EquirectangularReflectionMapping;
  const skies = { day: buildDaylightSky(MOODS.day), sunset: buildDaylightSky(MOODS.sunset, clouds), twilight };
  clouds.dispose();

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(18000 * Math.tan(THREE.MathUtils.degToRad(.46)), 48, 24),
    new THREE.MeshBasicMaterial({ fog: false }),
  );
  const moon = createMoon();
  const ocean = createOcean(normals, time);
  scene.add(sun, moon, ocean);

  // Keep the short-range shadow camera centred on the wedding arrangements.
  key.target.position.set(.14, 0, 2);
  key.shadow.camera.far = 85;
  key.shadow.camera.updateProjectionMatrix();
  const lamps = [
    [-23, 2.8, 50.9], [-28.5, 2.8, 50.9], [-10.5, 2.8, 50.9], [.14, 2.2, -.28], [-11, 2.8, 5],
  ].map(position => {
    const lamp = new THREE.PointLight(0xffb45c, 0, 28, 1.5);
    lamp.position.fromArray(position);
    scene.add(lamp);
    return lamp;
  });
  const bulbs = new Set();
  venue.traverse(object => {
    if (!object.isMesh || !(object.userData.emissiveGroup === 'lantern' || /灯龛|灯球/.test(object.name))) return;
    for (const material of [].concat(object.material)) {
      if (!material.emissive) continue;
      material.emissive.setHex(0xffb554);
      bulbs.add(material);
    }
  });

  return function applyMood(name) {
    const mood = MOODS[name];
    if (!mood) return;
    const direction = sunDirFromAngles(mood.elevation, mood.azimuth);
    moon.visible = name === 'twilight';
    sun.visible = !moon.visible;
    sun.position.copy(direction).multiplyScalar(18000);
    sun.material.color.setHex(mood.sunColor).multiplyScalar(name === 'day' ? 18 : 12);

    key.position.copy(key.target.position).addScaledVector(direction, 40);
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

    const water = ocean.material.uniforms;
    water.sky.value = skies[name];
    water.direction.value.copy(direction);
    water.rotation.value = mood.bgRotationY;
    water.intensity.value = mood.bgIntensity;
    water.base.value.setHex(mood.waterColor);
    water.sparkle.value.setHex(mood.waterSunColor);
    for (const bulb of bulbs) bulb.emissiveIntensity = mood.lanternEmissive;
    for (const lamp of lamps) lamp.intensity = mood.lanternLight;
    renderer.shadowMap.needsUpdate = true;
  };
}
