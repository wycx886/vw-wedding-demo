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
    // Merged from Claude's v27: the v29 sunset kept the sun 14° up in a pale blue
    // sky. The real SKY Deck sunset (官网 meetings-3) is a low sun on an orange
    // horizon, so the visible disc and its sea glitter sit 2.4° above the horizon
    // while the key light stays a little higher to keep golden light on the lawn.
    label: '夕阳',
    elevation: 7.5,
    discElevation: 2.4,
    azimuth: -102,
    sunColor: 0xff9a4d,
    discColor: 0xffb070,
    sunIntensity: 3.6,
    hemiSky: 0xffb784,
    hemiGround: 0x4a3f30,
    hemiIntensity: 1.1,
    envIntensity: 0.85,
    bgIntensity: 1,
    bgRotationY: THREE.MathUtils.degToRad(-102 - 50.6),
    exposure: 0.62,
    toneMapping: 'aces',
    fogColor: 0xe9a477,
    fogDensity: 0.000022,
    waterColor: 0x0d2a38,
    waterSunColor: 0xffb46a,
    shoreIntensity: 0.5,
    bloomStrength: 0,
    bloomThreshold: 1.15,
    lanternEmissive: 1.2,
    lanternLight: 1.2,
  },
  twilight: {
    // Merged from Claude's v27: blue hour instead of a near-black night. A graded
    // sky (deep blue zenith, a thin warm band where the sun has set) lights the
    // scene softly; the crescent moon and the warm lanterns stay as in v29.
    label: '傍晚',
    elevation: 7.5,
    discElevation: -2,
    azimuth: -101,
    sunColor: 0x7d97d8,
    sunIntensity: 0.3,
    hemiSky: 0x40609f,
    hemiGround: 0x10151e,
    hemiIntensity: 0.5,
    envIntensity: 0.9,
    bgIntensity: 1,
    bgRotationY: 0,
    exposure: 1.0,
    toneMapping: 'aces',
    fogColor: 0x1d2c4a,
    fogDensity: 0.000018,
    waterColor: 0x061626,
    waterSunColor: 0x2c3650,
    shoreIntensity: 0.25,
    bloomStrength: 0.3,
    bloomThreshold: 1.4,
    lanternEmissive: 5.0,
    lanternLight: 9.0,
  },
};

function sunDirFromAngles(elevDeg, azimDeg) {
  const phi = THREE.MathUtils.degToRad(90 - elevDeg);
  const theta = THREE.MathUtils.degToRad(azimDeg);
  return new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
}

const skyDistance = 18000;

// Art-directed angular diameters keep the discs legible from the lawn in a wide shot.
function skyDiscGeometry(diameterDegrees) {
  const radius = skyDistance * Math.sin(THREE.MathUtils.degToRad(diameterDegrees / 2));
  return new THREE.SphereGeometry(radius, 64, 40);
}

function createMoon() {
  const geometry = skyDiscGeometry(2.3);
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
  disc.position.copy(direction).multiplyScalar(skyDistance);
  disc.visible = false;
  return disc;
}

// Build one panorama per daytime preset so sky fill and planar reflections
// agree in every viewing direction. The mesh supplies the solar disc.
function buildDaylightSky(mood, sunsetMap, daylightClouds) {
  const sunset = Boolean(sunsetMap);
  const width = 768, height = 384;
  const pixels = new Uint16Array(width * height * 4);
  const sun = sunDirFromAngles(mood.discElevation ?? mood.elevation, mood.azimuth - THREE.MathUtils.radToDeg(mood.bgRotationY));
  const zenith = new THREE.Color(sunset ? 0x2a4e86 : 0x2477bd);
  const horizon = new THREE.Color(sunset ? 0xf2a36a : 0xa4d1eb);
  const warmHorizon = new THREE.Color(0xff7c3c);
  const cloudWhite = new THREE.Color(sunset ? 0xffb98e : 0xfaf4ec);
  const cloudLight = new THREE.Color();
  const glow = new THREE.Color(sunset ? 0xffb366 : 0xfffdf8);
  const color = new THREE.Color();
  const { toHalfFloat, fromHalfFloat } = THREE.DataUtils;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const latitude = (v - 0.5) * Math.PI;
    const altitude = Math.sin(latitude);
    // From the lawn the top of the sea-facing frame is only about 10° high.
    // Confine the warm horizon to its first few degrees, leaving blue above.
    const skyMix = sunset
      ? THREE.MathUtils.smoothstep(altitude, 0.004, 0.22)
      : 1 - Math.exp(-Math.max(0, altitude) * 6.2);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const lon = (u - 0.5) * 2 * Math.PI;
      const alignment = altitude * sun.y + Math.cos(latitude) * (Math.cos(lon) * sun.x + Math.sin(lon) * sun.z);
      const distance = Math.max(0, 1 - alignment);
      color.lerpColors(horizon, zenith, skyMix);
      if (sunset) {
        // Keep the peach airlight low on the sunward side of the horizon.
        color.lerp(warmHorizon, 0.85 * Math.exp(-distance * 2.2) * (1 - skyMix));
        const { width: w, height: h, data } = sunsetMap.image;
        const index = 4 * (Math.floor((1 - v) * h) * w + Math.floor(u * w));
        const sample = fromHalfFloat(data[index + 1]);
        color.multiplyScalar(0.95 + 0.15 * sample / (1.5 + sample));
        // The daylight panorama captures individual cloud edges. Blue sky
        // scatters more blue than red; the two channels converge in cloud.
        const photo = daylightClouds.image;
        const k = 4 * (Math.floor((1 - v) * photo.height) * photo.width + Math.floor(u * photo.width));
        const red = fromHalfFloat(photo.data[k]);
        const green = fromHalfFloat(photo.data[k + 1]);
        const blue = fromHalfFloat(photo.data[k + 2]);
        const coverage = THREE.MathUtils.smoothstep(red / Math.max(0.001, blue), 0.72, 1.01);
        const density = coverage * skyMix * 0.42;
        const light = 0.64 + 0.72 * green / (green + 0.85);
        color.lerp(cloudLight.copy(cloudWhite).multiplyScalar(light), density);
      }
      const halo = sunset
        ? 0.55 * Math.exp(-distance * 18) + 2.2 * Math.exp(-distance * 540)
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

// Blue hour (merged from Claude's v27): deep-blue zenith, periwinkle mid sky and a
// thin warm band toward the point where the sun has set. Used as background,
// environment light and sea reflection, like the daylight panoramas.
function buildBlueHourSky(mood) {
  const width = 512, height = 256;
  const pixels = new Uint16Array(width * height * 4);
  const sun = sunDirFromAngles(0, mood.azimuth - THREE.MathUtils.radToDeg(mood.bgRotationY));
  const zenith = new THREE.Color(0x0d1838), mid = new THREE.Color(0x2c4380);
  const horizon = new THREE.Color(0xc77a5e), glow = new THREE.Color(0xf09a5c);
  const below = new THREE.Color(0x141c33), color = new THREE.Color();
  const { toHalfFloat } = THREE.DataUtils;
  for (let y = 0; y < height; y++) {
    const latitude = ((y + 0.5) / height - 0.5) * Math.PI;
    const h = Math.sin(latitude);
    for (let x = 0; x < width; x++) {
      const lon = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
      if (h < 0) color.lerpColors(horizon, below, THREE.MathUtils.smoothstep(-h, 0, 0.25)).multiplyScalar(0.5);
      else {
        color.lerpColors(horizon, mid, THREE.MathUtils.smoothstep(h, 0, 0.16));
        color.lerp(zenith, THREE.MathUtils.smoothstep(h, 0.16, 0.7));
        const facing = Math.max(0, Math.cos(lon) * sun.x + Math.sin(lon) * sun.z) / Math.max(1e-5, Math.hypot(sun.x, sun.z));
        const g = Math.pow(facing, 5) * Math.exp(-h * 14) * 0.9;
        color.r += glow.r * g; color.g += glow.g * g; color.b += glow.b * g;
      }
      const i = 4 * (y * width + x);
      pixels[i] = toHalfFloat(color.r); pixels[i + 1] = toHalfFloat(color.g);
      pixels[i + 2] = toHalfFloat(color.b); pixels[i + 3] = toHalfFloat(1);
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// The cliff-top cameras see the sea from tens of metres to the horizon.
// Express wavelengths and propagation speeds in venue metres and seconds.
function configureOceanSurface(ocean, overlay, time) {
  const mat = ocean.material;
  const uniforms = mat.uniforms;
  const bounds = overlay?.userData.shoreBounds;
  const shoreMap = overlay?.material.map;
  const hasShore = shoreMap && bounds?.length === 4;
  uniforms.time = time;
  uniforms.skyMap = { value: null };
  uniforms.skyRotation = { value: new THREE.Vector2(1, 0) };
  uniforms.skyIntensity = { value: 1 };
  uniforms.planarReflection = { value: true };
  uniforms.shoreIntensity = { value: 1 };
  if (hasShore) {
    uniforms.shoreTexture = { value: shoreMap };
    uniforms.shoreBounds = { value: new THREE.Vector4(...bounds) };
    mat.defines.HAS_SHORE = 1;
  }
  mat.fragmentShader = /* glsl */ `
    uniform sampler2D normalSampler, skyMap, mirrorSampler;
    uniform vec2 skyRotation;
    uniform vec3 sunDirection, sunColor, waterColor;
    uniform float time, skyIntensity;
    uniform bool planarReflection;
    #ifdef HAS_SHORE
      uniform sampler2D shoreTexture;
      uniform vec4 shoreBounds;
      uniform float shoreIntensity;
    #endif
    varying vec4 mirrorCoord, worldPosition;
    #include <common>
    #include <fog_pars_fragment>
    #include <logdepthbuf_pars_fragment>

    // Smooth, non-repeating drift breaks up the regular wind bands baked
    // into the venue normal map. The field varies over patches of open sea.
    vec2 windCell(vec2 cell) {
      vec3 h = fract(cell.xyx * vec3(.1031, .1030, .0973));
      h += dot(h, h.yzx + 33.33);
      return fract((h.xx + h.yz) * h.zy);
    }

    vec2 windField(vec2 point) {
      vec2 cell = floor(point), f = fract(point);
      vec2 w = f * f * (3.0 - 2.0 * f);
      return mix(mix(windCell(cell), windCell(cell + vec2(1, 0)), w.x),
                 mix(windCell(cell + vec2(0, 1)), windCell(cell + vec2(1, 1)), w.x), w.y) - .5;
    }

    vec2 swellSlope(vec2 p, float bend) {
      // A directional spectrum spreads the energy across independent wave
      // trains. Neighbouring crests group and break up as the periods diverge.
      vec2 slope = vec2(0.0);
      for (int i = 0; i < 16; i++) {
        float j = float(i);
        float band = fract(.231 + j * .75487767);
        float azimuth = .24 + 1.94 * (fract(.432 + j * .61803399) - .5);
        vec2 dir = vec2(cos(azimuth), sin(azimuth));
        float k = .116 * exp2(4.35 * band);
        float phase = k * dot(p, dir) - time * sqrt(9.81 * k)
                    + 6.283 * fract(.18 + j * .41421356)
                    + bend * (.45 + band);
        float resolved = 1.0 - smoothstep(.7, 3.1, fwidth(phase));
        float weight = .020 * (1.0 - .32 * band);
        slope += dir * (weight * (cos(phase) + .13 * cos(2.0 * phase)) * resolved);
      }
      return slope;
    }

    void main() {
      #include <logdepthbuf_fragment>
      vec2 p = worldPosition.xz;
      float pixelWidth = max(length(dFdx(p)), length(dFdy(p)));
      float bend = sin(dot(p, vec2(.029, .048))) + .46 * sin(dot(p, vec2(-.058, .017)));
      vec2 gust = windField(p * .016 + vec2(-.008, .003) * time);
      vec2 brokenCrests = p + 29.0 * gust + 5.0 * windField(p * .074 + .37 * gust);
      vec2 slope = swellSlope(brokenCrests, bend) * (.84 + .45 * gust.x);
      // The venue's band-limited normal map carries wind chop as well as
      // fine ripples. Independently drifting and rotated bands avoid tiling.
      vec2 chopUV = vec2(.8 * brokenCrests.x + .6 * brokenCrests.y,
                        -.6 * brokenCrests.x + .8 * brokenCrests.y) / vec2(104.0, 71.0);
      vec2 chop = texture2D(normalSampler, chopUV - time * vec2(.014, .005)).rg * 2.0 - 1.0;
      slope += vec2(.8 * chop.x - .6 * chop.y, .6 * chop.x + .8 * chop.y) * .98;
      vec2 offshore = texture2D(normalSampler, brokenCrests / vec2(470.0, 326.0) - time * vec2(.008, .002)).rg * 2.0 - 1.0;
      slope += .42 * offshore;
      // Short crests follow the onshore breeze, with longer correlation
      // along the crest. Filter along the projected pixel footprint so wind
      // detail survives at the very shallow cliff-top viewing angle.
      vec2 rippleUV = vec2((brokenCrests.y - .12 * brokenCrests.x) / 44.0,
                           (brokenCrests.x + .12 * brokenCrests.y) / 17.0);
      rippleUV += vec2(.016 * bend, .029 * sin(dot(p, vec2(.094, -.078))));
      vec2 fine = texture2D(normalSampler, rippleUV - time * vec2(.007, .045)).rg * 2.0 - 1.0;
      vec2 ripple = vec2(fine.y - .12 * fine.x, fine.x + .12 * fine.y);
      slope += 1.13 * ripple;
      vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
      vec3 V = normalize(cameraPosition - worldPosition.xyz);
      vec3 reflected = reflect(-V, N);
      // Average the unresolved facets inside the reflected sky cone. This
      // softens broad colour patches while leaving small facets visible.
      reflected.y = mix(.13 + .40 * V.y, max(.012, reflected.y), .63);
      reflected.xz = vec2(dot(reflected.xz, vec2(skyRotation.x, -skyRotation.y)),
                          dot(reflected.xz, skyRotation.yx));
      vec3 sky = texture2D(skyMap, equirectUv(normalize(reflected))).rgb * skyIntensity;
      // Preserve the actual cliff reflection at close range. At sea use the
      // directional sky reflection, which also works without a mirror pass.
      if (planarReflection) {
        float distanceToEye = length(cameraPosition - worldPosition.xyz);
        vec2 projected = mirrorCoord.xy / mirrorCoord.w + N.xz * (.009 + 1.3 / distanceToEye);
        vec3 coastline = texture2D(mirrorSampler, projected).rgb;
        sky = mix(sky, coastline, .66 * (1.0 - smoothstep(60.0, 240.0, distanceToEye)));
      }
      float facing = clamp(dot(V, N), .0, 1.0);
      float fresnel = .022 + .978 * pow(1.0 - facing, 5.0);
      // Subpixel facets average out at the horizon. Retain some water body
      // colour even at grazing angles so the horizon has a readable edge.
      fresnel = .54 * fresnel + .035;
      float sunlit = max(dot(N, sunDirection), 0.0);
      vec3 body = waterColor * (.69 + .38 * sunlit + .26 * dot(slope, normalize(V.xz + vec2(.0001))));
      vec3 water = mix(body, sky, fresnel);
      float facet = dot(ripple, .76 * sunDirection.xz + .40 * V.xz);
      water *= 1.0 + clamp(1.85 * facet, -.22, .25);
      water += (.10 * sky + .12 * body) * smoothstep(.045, .16, facet);

      // Rough microfacet sun glitter. Broaden the lobe as fine ripples fall
      // below a pixel so that distant highlights blend instead of flickering.
      vec3 H = normalize(V + sunDirection);
      float rough = mix(.070, .135, smoothstep(.35, 5.0, pixelWidth));
      float a2 = rough * rough;
      float ndh = max(dot(N, H), 0.0);
      float d = 1.0 + (a2 - 1.0) * ndh * ndh;
      float distribution = a2 / (PI * d * d);
      float glintFresnel = .022 + .978 * pow(1.0 - max(dot(V,H), 0.0), 5.0);
      vec3 glint = sunColor * (distribution * glintFresnel * sunlit / max(.19, facing + sunlit));
      #ifdef HAS_SHORE
        vec2 extent = shoreBounds.zw - shoreBounds.xy;
        vec2 surge = vec2(1.05, .24) * sin(p.x * .29 + p.y * .073 - time * 1.05 + .5 * bend);
        vec2 shoreUV = (vec2(p.x - shoreBounds.x, shoreBounds.w + p.y) + surge) / extent;
        if (all(greaterThanEqual(shoreUV, vec2(0.0))) && all(lessThanEqual(shoreUV, vec2(1.0)))) {
          vec4 shore = texture2D(shoreTexture, shoreUV);
          vec3 shallows = mix(shore.rgb, sky, .55 * fresnel);
          water = mix(water, shallows, shore.a * shoreIntensity);
        }
      #endif
      gl_FragColor = vec4(water + glint, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `;
  mat.needsUpdate = true;
}

// Both quality settings share the same animated sea and traced surf. The
// lightweight path samples the current sky directly and skips planar captures.
function createVenueWater(root, normals, time, anisotropy) {
  let overlay;
  root.traverse(object => {
    if (!object.isMesh) return;
    if (object.userData.surface === 'shoreOverlay') {
      overlay = object;
      overlay.visible = false;
    }
    if (object.userData.surface === 'ocean' || object.name === '海面') object.visible = false;
  });
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  normals.anisotropy = Math.min(16, anisotropy);
  const ocean = new Water(new THREE.PlaneGeometry(42000, 42000), {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: normals,
    fog: true,
  });
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(-25, -31.02, 20);
  ocean.name = 'AYANA SKY · 海面';
  configureOceanSurface(ocean, overlay, time);
  const uniforms = ocean.material.uniforms;
  const capture = ocean.onBeforeRender;
  const lastView = new THREE.Matrix4(), lastProjection = new THREE.Matrix4();
  let lastBackground, lastCapture = -Infinity;
  ocean.onBeforeRender = function(renderer, scene, camera) {
    if (!uniforms.planarReflection.value || scene.overrideMaterial) return;
    const now = performance.now();
    if (lastBackground === scene.background && lastView.equals(camera.matrixWorld)
        && lastProjection.equals(camera.projectionMatrix) && now - lastCapture < 280) return;
    capture.call(ocean, renderer, scene, camera);
    lastView.copy(camera.matrixWorld);
    lastProjection.copy(camera.projectionMatrix);
    lastBackground = scene.background;
    lastCapture = now;
  };
  root.add(ocean);
  function setQuality(high) {
    uniforms.planarReflection.value = high;
    lastCapture = -Infinity;
  }
  return { uniforms, setQuality };
}

export async function createEnvironment({ scene, renderer, root, assets, time }) {
  const loader = new HDRLoader();
  const [clouds, twilight, normals] = await Promise.all([
    loader.loadAsync(assets.sunsetSky),
    loader.loadAsync(assets.twilightSky),
    new THREE.TextureLoader().loadAsync(assets.waterNormals),
  ]);
  twilight.mapping = THREE.EquirectangularReflectionMapping;
  const skies = { day: buildDaylightSky(MOODS.day), sunset: buildDaylightSky(MOODS.sunset, clouds, twilight), twilight: buildBlueHourSky(MOODS.twilight) };
  twilight.dispose();
  clouds.dispose();

  const sun = new THREE.Mesh(
    skyDiscGeometry(1.8),
    new THREE.MeshBasicMaterial({ fog: false }),
  );
  const moon = createMoon();
  const { uniforms: water, setQuality } = createVenueWater(root, normals, time, renderer.capabilities.getMaxAnisotropy());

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
    const disc = sunDirFromAngles(mood.discElevation ?? mood.elevation, mood.azimuth);
    renderer.toneMapping = mood.toneMapping === 'aces' ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
    moon.visible = name === 'twilight';
    sun.visible = !moon.visible;
    sun.position.copy(disc).multiplyScalar(skyDistance);
    sun.material.color.setHex(mood.discColor ?? mood.sunColor).multiplyScalar(name === 'day' ? 18 : 12);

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

    water.sunDirection.value.copy(disc);
    water.sunColor.value.setHex(mood.waterSunColor);
    water.waterColor.value.setHex(mood.waterColor);
    water.skyMap.value = skies[name];
    water.skyRotation.value.set(Math.cos(mood.bgRotationY), Math.sin(mood.bgRotationY));
    water.skyIntensity.value = mood.bgIntensity;
    water.shoreIntensity.value = mood.shoreIntensity;
    for (const bulb of bulbs) bulb.emissiveIntensity = mood.lanternEmissive;
    for (const lamp of lamps) lamp.intensity = mood.lanternLight;
    renderer.shadowMap.needsUpdate = true;
  }

  setMood('day');
  setQuality(true);
  return { setMood, setQuality };
}
