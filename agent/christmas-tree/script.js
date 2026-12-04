import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HandTracker } from './gesture.js';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = (t) => t * t * (3 - 2 * t);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ------------------------------------------------------------------ 设置 */

const SETTINGS_KEY = 'christmas-tree-settings-v5';
const PHOTOS_KEY = 'christmas-tree-photos-v5';
const MAX_PHOTOS = 16;
const small = Math.min(innerWidth, innerHeight) < 600;
const DEFAULTS = {
  text: 'Merry Christmas',
  font: 'classic',
  textSize: 1,
  textColor: '#f6e7b4',
  volume: 0.5,
  density: small ? 0.7 : 1,
  dust: 1,
  snowCount: 1,
  snowSize: 1,
  snowSpeed: 1,
  spin: 1,
  zoom: 1,
  lights: true,
  gifts: true,
  ribbon: true,
  meteors: true,
  aurora: true,
  fireworks: true,
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    const result = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) {
      if (typeof saved[key] === typeof DEFAULTS[key]) result[key] = saved[key];
    }
    return result;
  } catch {
    return { ...DEFAULTS };
  }
}

const settings = loadSettings();
let saveTimer = 0;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 存储不可用时忽略 */ }
  }, 300);
}

/* ------------------------------------------------------------------ 随机数 */

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ 渲染器 */

const canvas = $('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  $('sceneError').hidden = false;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color('#030304');
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
const LOOK_AT = new THREE.Vector3(0, 0.55, 0);

let composer;
let bloom;
if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.38, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}

scene.add(new THREE.AmbientLight('#fff1d6', 0.35));
const keyLight = new THREE.DirectionalLight('#ffe2a8', 2.2);
keyLight.position.set(4, 7, 9);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight('#ffb070', 1.2);
rimLight.position.set(-6, 3, -6);
scene.add(rimLight);
const innerLight = new THREE.PointLight('#ffb347', 6, 12, 1.6);
innerLight.position.set(0, -0.5, 2.5);
scene.add(innerLight);

/* ------------------------------------------------------------------ 纹理 */

function makeGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const size = 128;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const paint = sprite.getContext('2d');
  const gradient = paint.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.22, mid);
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(sprite);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const glowTexture = makeGlowTexture();

/* ------------------------------------------------------------------ 树形 */

const TREE_BOTTOM = -3.9;
const TREE_HEIGHT = 7.9;
const TREE_TOP = TREE_BOTTOM + TREE_HEIGHT;
const BASE_RADIUS = 3.25;

function radiusAt(h) {
  return BASE_RADIUS * Math.pow(1 - h, 1.05) * (1 + 0.055 * Math.sin(h * TAU * 4.5)) + 0.05;
}

function treePoint(random, surface) {
  const h = 1 - Math.sqrt(random()); // 下宽上窄，按面积均匀
  const angle = random() * TAU;
  const radius = radiusAt(h) * (surface + (1 - surface) * Math.sqrt(random()));
  return { x: Math.cos(angle) * radius, y: TREE_BOTTOM + h * TREE_HEIGHT, z: Math.sin(angle) * radius, h };
}

function scatterPoint(random) {
  const u = random();
  const radius = 2.2 + 6.6 * Math.cbrt(u);
  const theta = random() * TAU;
  const phi = Math.acos(2 * random() - 1);
  return {
    x: radius * Math.sin(phi) * Math.cos(theta) * 1.1,
    y: radius * Math.cos(phi) * 0.78 + 0.3,
    z: radius * Math.sin(phi) * Math.sin(theta),
  };
}

const particleGroup = new THREE.Group();
scene.add(particleGroup);

function makeCandyCaneGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, 0.62, 0),
    new THREE.Vector3(0.08, 0.9, 0), new THREE.Vector3(0.28, 1.0, 0), new THREE.Vector3(0.46, 0.88, 0),
    new THREE.Vector3(0.5, 0.66, 0),
  ]);
  const tubular = 80;
  const radial = 10;
  const geometry = new THREE.TubeGeometry(curve, tubular, 0.09, radial, false);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const red = new THREE.Color('#d0102a');
  const white = new THREE.Color('#fbf6ee');
  for (let v = 0; v < count; v += 1) {
    const ring = Math.floor(v / (radial + 1));
    const around = (v % (radial + 1)) / radial;
    const stripe = ((ring / tubular) * 10 + around) % 1 < 0.42;
    (stripe ? red : white).toArray(colors, v * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.center();
  return geometry;
}

function makeBellGeometry() {
  const profile = [[0, 1], [0.12, 0.98], [0.2, 0.9], [0.25, 0.7], [0.3, 0.45], [0.38, 0.2], [0.5, 0.05], [0.52, 0], [0.44, 0.02]];
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y - 0.5)), 24);
}

const geometries = {
  sphere: new THREE.SphereGeometry(1, 18, 14),
  cube: new THREE.BoxGeometry(1, 1, 1),
  candy: makeCandyCaneGeometry(),
  bell: makeBellGeometry(),
  miniStar: makeStarGeometry(),
};
const materials = {
  gold: new THREE.MeshStandardMaterial({ color: '#f0c25a', metalness: 0.95, roughness: 0.24, emissive: '#5c3a05', emissiveIntensity: 0.28 }),
  red: new THREE.MeshStandardMaterial({ color: '#c3122c', metalness: 0.35, roughness: 0.22, emissive: '#3c0007', emissiveIntensity: 0.4 }),
  cube: new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.65, roughness: 0.34, emissive: '#1a1204', emissiveIntensity: 0.5 }),
  hot: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.62) }),
  candy: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.3, emissive: '#200306', emissiveIntensity: 0.4 }),
  bell: new THREE.MeshStandardMaterial({ color: '#f5c95c', metalness: 0.95, roughness: 0.22, emissive: '#5c3a05', emissiveIntensity: 0.3, side: THREE.DoubleSide }),
  miniStar: new THREE.MeshStandardMaterial({ color: '#fff0c4', metalness: 1, roughness: 0.18, emissive: '#8a6a1a', emissiveIntensity: 0.45 }),
};

// 每个粒子：树位置 3、散开位置 3、延迟、尺寸、相位、自转速度
const STRIDE = 10;
const layers = [];
let glints = null;
let flakes = null;

function buildLayer({ count, geometry, material, surface, size, colors, tumble, hang, seed }) {
  const random = seeded(seed);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const data = new Float32Array(count * STRIDE);
  const color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const tree = treePoint(random, surface);
    const spread = scatterPoint(random);
    const o = i * STRIDE;
    data[o] = tree.x; data[o + 1] = tree.y; data[o + 2] = tree.z;
    data[o + 3] = spread.x; data[o + 4] = spread.y; data[o + 5] = spread.z;
    data[o + 6] = 0.65 * random() + 0.35 * tree.h;
    data[o + 7] = size[0] + Math.pow(random(), 1.8) * (size[1] - size[0]);
    data[o + 8] = random() * TAU;
    data[o + 9] = 0.3 + random() * 1.1;
    if (colors) mesh.setColorAt(i, color.set(colors[Math.floor(random() * colors.length)]));
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  particleGroup.add(mesh);
  return { mesh, data, count, tumble, hang };
}

const glintVertex = /* glsl */ `
  attribute vec3 aScatter;
  attribute vec4 aInfo; // delay, size, phase, brightness
  attribute vec3 aColor;
  uniform float uProgress;
  uniform float uTime;
  uniform float uScale;
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vRot;
  void main() {
    vRot = aInfo.z + uTime * 0.35;
    float t = clamp((uProgress - aInfo.x * 0.35) / 0.65, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec3 p = mix(position, aScatter, t);
    float sw = sin(3.14159265 * t) * 0.9;
    float c = cos(sw);
    float s = sin(sw);
    p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
    float drift = 0.12 * t + 0.015;
    p += vec3(sin(uTime * 0.6 + aInfo.z), cos(uTime * 0.5 + aInfo.z * 1.3), sin(uTime * 0.4 + aInfo.z * 0.7)) * drift;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vTwinkle = 0.55 + 0.45 * sin(uTime * (1.6 + aInfo.w) + aInfo.z * 6.0);
    gl_PointSize = aInfo.y * uScale * (0.75 + 0.25 * vTwinkle) / -mv.z;
    vColor = aColor * aInfo.w;
  }
`;
const glintFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    if (r > 0.5) discard;
    float core = smoothstep(0.5, 0.0, r);
    float a = core * core;
    gl_FragColor = vec4(vColor * vTwinkle * a * 1.35, a);
  }
`;

const flakeFragment = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vRot;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vRot);
    float s = sin(vRot);
    p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
    vec4 tex = texture2D(uMap, p);
    gl_FragColor = vec4(vColor * tex.rgb * tex.a * (0.7 + 0.3 * vTwinkle), tex.a);
  }
`;

function makeSnowflakeTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const p = c.getContext('2d');
  p.translate(size / 2, size / 2);
  p.strokeStyle = 'rgba(255,255,255,0.95)';
  p.lineCap = 'round';
  p.shadowColor = 'rgba(190,220,255,0.9)';
  p.shadowBlur = 6;
  for (let i = 0; i < 6; i += 1) {
    p.save();
    p.rotate((i * Math.PI) / 3);
    p.lineWidth = 5;
    p.beginPath();
    p.moveTo(0, 0);
    p.lineTo(0, -50);
    p.stroke();
    p.lineWidth = 3.5;
    for (const [y, l] of [[-22, 14], [-36, 10]]) {
      p.beginPath();
      p.moveTo(0, y); p.lineTo(-l, y - l);
      p.moveTo(0, y); p.lineTo(l, y - l);
      p.stroke();
    }
    p.restore();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const snowflakeTexture = makeSnowflakeTexture();

function cloudPoints(items, fragmentShader, extraUniforms = {}) {
  const n = items.length;
  const position = new Float32Array(n * 3);
  const scatter = new Float32Array(n * 3);
  const info = new Float32Array(n * 4);
  const colors = new Float32Array(n * 3);
  items.forEach((item, i) => {
    position.set([item.tree.x, item.tree.y, item.tree.z], i * 3);
    scatter.set([item.spread.x, item.spread.y, item.spread.z], i * 3);
    info.set([item.delay, item.size, item.phase, item.bright], i * 4);
    colors.set(item.color, i * 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    vertexShader: glintVertex,
    fragmentShader,
    uniforms: { uProgress: { value: 0 }, uTime: { value: 0 }, uScale: { value: 600 }, ...extraUniforms },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  particleGroup.add(points);
  return points;
}

const BULB_COLORS = [[1, 0.22, 0.18], [0.25, 1, 0.4], [0.3, 0.55, 1], [1, 0.78, 0.25], [1, 0.38, 0.78]];

function buildGlints(count, seed) {
  const random = seeded(seed);
  const palette = [[1, 0.78, 0.36], [1, 0.86, 0.5], [1, 0.95, 0.8], [1, 0.62, 0.28]];
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const tree = treePoint(random, 0.85);
    items.push({
      tree, spread: scatterPoint(random), delay: 0.65 * random() + 0.35 * tree.h,
      size: 0.05 + Math.pow(random(), 3) * 0.16, phase: random() * TAU, bright: 0.45 + random() * 0.65,
      color: palette[Math.floor(random() * palette.length)],
    });
  }
  // 绕树灯串：彩色时两股、跑马灯闪烁；关闭时为一股暖白光带
  const bulbs = settings.lights;
  const strands = bulbs ? 2 : 1;
  const perStrand = bulbs ? 170 : 300;
  for (let strand = 0; strand < strands; strand += 1) {
    for (let k = 0; k < perStrand; k += 1) {
      const h = 0.02 + (k / perStrand) * 0.95;
      const angle = h * TAU * 6.5 + strand * Math.PI;
      const radius = radiusAt(h) + 0.1;
      items.push({
        tree: { x: Math.cos(angle) * radius, y: TREE_BOTTOM + h * TREE_HEIGHT, z: Math.sin(angle) * radius, h },
        spread: scatterPoint(random),
        delay: 0.65 * random() + 0.35 * h,
        size: bulbs ? 0.24 : 0.07 + random() * 0.05,
        phase: bulbs ? k * 0.16 : random() * TAU,
        bright: bulbs ? 1.5 : 0.45 + random() * 0.65,
        color: bulbs ? BULB_COLORS[(k + strand * 2) % BULB_COLORS.length] : palette[2],
      });
    }
  }
  // 雪地上的金色光环
  if (settings.gifts) {
    for (let k = 0; k < 200; k += 1) {
      const angle = (k / 200) * TAU;
      const radius = 4.25 + (random() - 0.5) * 0.3;
      items.push({
        tree: { x: Math.cos(angle) * radius, y: GROUND_Y + 0.03, z: Math.sin(angle) * radius, h: 0 },
        spread: scatterPoint(random), delay: random() * 0.6,
        size: 0.06 + random() * 0.07, phase: random() * TAU, bright: 0.5 + random() * 0.5, color: palette[1],
      });
    }
  }
  return items.length ? cloudPoints(items, glintFragment) : null;
}

function buildFlakes(count, seed) {
  const random = seeded(seed);
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const tree = treePoint(random, 0.96);
    items.push({
      tree, spread: scatterPoint(random), delay: 0.65 * random() + 0.35 * tree.h,
      size: 0.36 + random() * 0.22, phase: random() * TAU, bright: 0.75 + random() * 0.35,
      color: random() < 0.5 ? [0.82, 0.92, 1] : [1, 1, 1],
    });
  }
  return count ? cloudPoints(items, flakeFragment, { uMap: { value: snowflakeTexture } }) : null;
}

function buildParticles() {
  for (const layer of layers) {
    particleGroup.remove(layer.mesh);
    layer.mesh.dispose();
  }
  layers.length = 0;
  for (const cloud of [glints, flakes]) {
    if (!cloud) continue;
    particleGroup.remove(cloud);
    cloud.geometry.dispose();
    cloud.material.dispose();
  }
  const d = settings.density;
  layers.push(
    buildLayer({ count: Math.round(720 * d), geometry: geometries.sphere, material: materials.gold, surface: 0.78, size: [0.06, 0.155], seed: 11 }),
    buildLayer({ count: Math.round(150 * d), geometry: geometries.sphere, material: materials.red, surface: 0.9, size: [0.08, 0.15], seed: 22 }),
    buildLayer({
      count: Math.round(640 * d), geometry: geometries.cube, material: materials.cube, surface: 0.55, size: [0.07, 0.16], seed: 33, tumble: true,
      colors: ['#e2a944', '#c9932f', '#f3dc9c', '#1f4b33', '#2b5d3e', '#163826'],
    }),
    buildLayer({ count: Math.round(48 * d), geometry: geometries.cube, material: materials.hot, surface: 0.88, size: [0.13, 0.24], seed: 44, tumble: true }),
    buildLayer({ count: Math.round(46 * d), geometry: geometries.candy, material: materials.candy, surface: 0.96, size: [0.13, 0.18], seed: 66, hang: true }),
    buildLayer({ count: Math.round(40 * d), geometry: geometries.bell, material: materials.bell, surface: 0.95, size: [0.2, 0.28], seed: 67, hang: true }),
    buildLayer({ count: Math.round(56 * d), geometry: geometries.miniStar, material: materials.miniStar, surface: 0.94, size: [0.17, 0.25], seed: 68, tumble: true }),
  );
  glints = buildGlints(Math.round(1000 * settings.dust), 55);
  flakes = buildFlakes(Math.round(60 * d), 56);
}

const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

function updateLayer(layer, progress, time) {
  const { data, count, mesh, tumble, hang } = layer;
  for (let i = 0; i < count; i += 1) {
    const o = i * STRIDE;
    let t = clamp((progress - data[o + 6] * 0.35) / 0.65, 0, 1);
    t = t * t * (3 - 2 * t);
    let x = data[o] + (data[o + 3] - data[o]) * t;
    let y = data[o + 1] + (data[o + 4] - data[o + 1]) * t;
    let z = data[o + 2] + (data[o + 5] - data[o + 2]) * t;
    const swirl = Math.sin(Math.PI * t) * 0.9;
    const c = Math.cos(swirl);
    const s = Math.sin(swirl);
    const rx = c * x - s * z;
    z = s * x + c * z;
    x = rx;
    const phase = data[o + 8];
    const drift = 0.12 * t + 0.015;
    _pos.set(
      x + Math.sin(time * 0.6 + phase) * drift,
      y + Math.cos(time * 0.5 + phase * 1.3) * drift,
      z + Math.sin(time * 0.4 + phase * 0.7) * drift,
    );
    const size = data[o + 7];
    _scale.set(size, size, size);
    if (hang) {
      // 挂饰：在树上朝外轻轻摆动，散开后翻滚
      const spin = data[o + 9];
      const facing = Math.atan2(data[o], data[o + 2]);
      const sway = Math.sin(time * 1.3 + phase) * 0.2;
      _quat.setFromEuler(_euler.set(
        sway * (1 - t) + (phase + time * spin) * t,
        facing * (1 - t) + (phase * 2 + time * spin * 0.7) * t,
        sway * 0.5 * (1 - t),
      ));
    } else if (tumble) {
      const spin = data[o + 9];
      _quat.setFromEuler(_euler.set(phase + time * spin, phase * 2 + time * spin * 0.7, phase * 0.5));
    } else {
      _quat.identity();
    }
    mesh.setMatrixAt(i, _matrix.compose(_pos, _quat, _scale));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/* ------------------------------------------------------------------ 树顶星 */

function makeStarGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 ? 0.24 : 0.58;
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2,
  });
  geometry.center();
  return geometry;
}

const star = new THREE.Mesh(
  makeStarGeometry(),
  new THREE.MeshStandardMaterial({ color: '#ffd36b', metalness: 0.8, roughness: 0.22, emissive: '#ffae2e', emissiveIntensity: 1.5 }),
);
const starHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture, color: new THREE.Color(1.1, 0.72, 0.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
starHalo.scale.setScalar(1.9);
const starRig = new THREE.Group();
starRig.add(star, starHalo);
particleGroup.add(starRig);

/* ------------------------------------------------------------------ 缎带、礼物、雪地 */

const GROUND_Y = TREE_BOTTOM - 0.22;

function makeRibbonGeometry() {
  const segments = 520;
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segments; i += 1) {
    const h = 0.04 + (i / segments) * 0.88;
    const angle = h * TAU * 3.2 + 1.2;
    const radius = radiusAt(h) + 0.17;
    const half = 0.12 * (1 - h * 0.55);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = TREE_BOTTOM + h * TREE_HEIGHT;
    positions.push(x, y - half, z, x, y + half, z);
    if (i < segments) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const ribbon = new THREE.Mesh(makeRibbonGeometry(), new THREE.MeshStandardMaterial({
  color: '#f3cf73', metalness: 0.85, roughness: 0.28, emissive: '#9a6a14', emissiveIntensity: 0.5,
  side: THREE.DoubleSide, transparent: true,
}));
particleGroup.add(ribbon);

const ground = new THREE.Mesh(new THREE.CircleGeometry(5.6, 64), new THREE.MeshBasicMaterial({
  map: makeGlowTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0.6)'),
  color: new THREE.Color(0.42, 0.44, 0.5),
  transparent: true,
  depthWrite: false,
}));
ground.rotation.x = -Math.PI / 2;
ground.position.y = GROUND_Y - 0.01;
particleGroup.add(ground);

const giftGroup = new THREE.Group();
particleGroup.add(giftGroup);
const gifts = [];
{
  const GIFT_STYLES = [
    ['#b3122c', '#f2c45a'], ['#1d5c3a', '#d8213b'], ['#d9a13b', '#a3101f'], ['#f1ece0', '#c41e3a'],
    ['#1c2f6b', '#e9c46a'], ['#6b1630', '#f0d080'], ['#2f7a4f', '#f4e7c3'], ['#c2185b', '#fafafa'],
    ['#c9ccd6', '#2a5bd7'], ['#8c1d18', '#2f7a4f'],
  ];
  const random = seeded(321);
  const cache = new Map();
  const material = (color, shiny) => {
    const key = color + shiny;
    if (!cache.has(key)) {
      cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: shiny ? 0.3 : 0.55, metalness: shiny ? 0.6 : 0.08 }));
    }
    return cache.get(key);
  };
  const loop = new THREE.TorusGeometry(0.5, 0.16, 8, 24);
  GIFT_STYLES.forEach(([boxColor, ribbonColor], k) => {
    const w = 0.5 + random() * 0.38;
    const h = 0.38 + random() * 0.36;
    const d = 0.5 + random() * 0.32;
    const gift = new THREE.Group();
    const body = new THREE.Mesh(geometries.cube, material(boxColor, false));
    body.scale.set(w, h, d);
    const bandA = new THREE.Mesh(geometries.cube, material(ribbonColor, true));
    bandA.scale.set(w * 1.02, h * 1.02, d * 0.18);
    const bandB = new THREE.Mesh(geometries.cube, material(ribbonColor, true));
    bandB.scale.set(w * 0.18, h * 1.02, d * 1.02);
    gift.add(body, bandA, bandB);
    for (const side of [-1, 1]) {
      const bow = new THREE.Mesh(loop, material(ribbonColor, true));
      bow.scale.setScalar(0.2);
      bow.position.set(side * 0.1, h / 2 + 0.08, 0);
      bow.rotation.set(0, 0, side * 0.8);
      gift.add(bow);
    }
    const angle = (k / GIFT_STYLES.length) * TAU + random() * 0.4;
    const radius = 3.05 + random() * 1.05;
    const spread = scatterPoint(random);
    gifts.push({
      gift,
      tree: new THREE.Vector3(Math.cos(angle) * radius, GROUND_Y + h / 2, Math.sin(angle) * radius),
      scatter: new THREE.Vector3(spread.x, spread.y, spread.z),
      delay: random(),
      phase: random() * TAU,
      yaw: random() * TAU,
      spin: 0.4 + random() * 0.6,
    });
    giftGroup.add(gift);
  });
}

function updateDecor(progress, time) {
  const fade = 1 - smooth(clamp(progress * 1.8, 0, 1));
  ribbon.visible = settings.ribbon && fade > 0.01;
  ribbon.material.opacity = fade;
  ribbon.scale.setScalar(1 + (1 - fade) * 0.5);
  ground.visible = settings.gifts && fade > 0.01;
  ground.material.opacity = fade;
  giftGroup.visible = settings.gifts;
  if (!settings.gifts) return;
  for (const item of gifts) {
    const t = smooth(clamp((progress - item.delay * 0.35) / 0.65, 0, 1));
    _pos.lerpVectors(item.tree, item.scatter, t);
    const swirl = Math.sin(Math.PI * t) * 0.9;
    const c = Math.cos(swirl);
    const s = Math.sin(swirl);
    item.gift.position.set(c * _pos.x - s * _pos.z, _pos.y + Math.sin(time * 0.7 + item.phase) * 0.15 * t, s * _pos.x + c * _pos.z);
    item.gift.rotation.set((item.phase + time * item.spin) * t, item.yaw + time * item.spin * 0.6 * t, 0.3 * Math.sin(time + item.phase) * t);
    item.gift.scale.setScalar(1 - 0.3 * t);
  }
}

/* ------------------------------------------------------------------ 流星、极光、烟花 */

function makeMeteorTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const p = c.getContext('2d');
  const gradient = p.createLinearGradient(0, 0, 256, 0);
  gradient.addColorStop(0, 'rgba(255,255,255,0)');
  gradient.addColorStop(0.8, 'rgba(255,236,200,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,1)');
  p.fillStyle = gradient;
  for (let y = 0; y < 32; y += 1) {
    p.globalAlpha = Math.pow(1 - Math.abs(y - 15.5) / 16, 2);
    p.fillRect(0, y, 256, 1);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const meteorTexture = makeMeteorTexture();
const meteors = Array.from({ length: 3 }, (_, i) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: meteorTexture, color: new THREE.Color(1.6, 1.45, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, life: 0, duration: 1, wait: 1.2 + i * 2.6, speed: 24, length: 7, start: new THREE.Vector3(), dir: new THREE.Vector3() };
});

function updateMeteors(dt, calm) {
  for (const m of meteors) {
    if (!settings.meteors || calm) {
      m.mesh.visible = false;
      m.life = 0;
      continue;
    }
    if (m.life <= 0) {
      m.wait -= dt;
      if (m.wait > 0) continue;
      const tilt = 0.35 + Math.random() * 0.4;
      const angle = Math.random() < 0.5 ? Math.PI + tilt : -tilt;
      m.start.set(Math.random() * 44 - 22, 9 + Math.random() * 10, -30 - Math.random() * 8);
      m.dir.set(Math.cos(angle), Math.sin(angle), 0);
      m.duration = m.life = 1 + Math.random() * 0.7;
      m.speed = 20 + Math.random() * 10;
      m.length = 6 + Math.random() * 4;
      m.mesh.rotation.set(0, 0, angle);
      m.mesh.visible = true;
    }
    m.life -= dt;
    const travelled = m.speed * (m.duration - m.life);
    m.mesh.position.copy(m.start).addScaledVector(m.dir, travelled - m.length / 2);
    m.mesh.scale.set(m.length, 0.12, 1);
    m.mesh.material.opacity = Math.sin(Math.PI * clamp(1 - m.life / m.duration, 0, 1));
    if (m.life <= 0) {
      m.mesh.visible = false;
      m.wait = 2 + Math.random() * 5;
    }
  }
}

const aurora = new THREE.Mesh(new THREE.PlaneGeometry(170, 80), new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform float uTime;
    void main() {
      float x = vUv.x;
      float wave = sin(x * 7.0 + uTime * 0.12) * 0.06 + sin(x * 17.0 - uTime * 0.2) * 0.025;
      float d = vUv.y - (0.63 + wave);
      float band = exp(-d * d * 60.0);
      float tail = smoothstep(-0.05, 0.25, d) * exp(-max(d, 0.0) * 6.0);
      float rays = 0.7 + 0.3 * sin(x * 260.0 + sin(x * 23.0 + uTime * 0.35) * 5.0) * sin(x * 37.0 - uTime * 0.1);
      vec3 color = mix(vec3(0.12, 0.95, 0.55), vec3(0.55, 0.3, 1.0), smoothstep(0.0, 0.22, d));
      float edge = smoothstep(0.0, 0.25, x) * smoothstep(1.0, 0.75, x);
      gl_FragColor = vec4(color * (band * 0.9 + tail * 0.5) * rays * edge * 0.085, 1.0);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
}));
aurora.position.set(0, 6, -45);
scene.add(aurora);

const SPARKS = 220;
const BURSTS = 6;
const sparkPositions = new Float32Array(SPARKS * BURSTS * 3);
const sparkVelocity = new Float32Array(SPARKS * BURSTS * 3);
const sparkBase = new Float32Array(SPARKS * BURSTS * 3);
const sparkColors = new Float32Array(SPARKS * BURSTS * 3);
const burstLife = new Float32Array(BURSTS);
const sparkGeometry = new THREE.BufferGeometry();
sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3).setUsage(THREE.DynamicDrawUsage));
sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3).setUsage(THREE.DynamicDrawUsage));
const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({
  size: 0.26, map: glowTexture, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
sparks.frustumCulled = false;
sparks.visible = false;
scene.add(sparks);
const FIREWORK_COLORS = [[1, 0.75, 0.3], [1, 0.25, 0.25], [0.35, 1, 0.5], [0.45, 0.65, 1], [1, 0.45, 0.85], [1, 1, 1]];
let fireworkQueue = [];

function burst(center) {
  let slot = 0;
  for (let b = 1; b < BURSTS; b += 1) if (burstLife[b] < burstLife[slot]) slot = b;
  burstLife[slot] = 1;
  const colorA = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
  const colorB = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
  const speed = 3.6 + Math.random() * 1.8;
  for (let i = 0; i < SPARKS; i += 1) {
    const o = (slot * SPARKS + i) * 3;
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * TAU;
    const ring = Math.sqrt(1 - u * u);
    const v = speed * (0.78 + Math.random() * 0.3);
    sparkPositions.set([center.x, center.y, center.z], o);
    sparkVelocity.set([ring * Math.cos(theta) * v, u * v, ring * Math.sin(theta) * v], o);
    sparkBase.set(i % 3 ? colorA : colorB, o);
  }
}

function fireShow() {
  const now = elapsed;
  const top = new THREE.Vector3();
  starRig.getWorldPosition(top);
  fireworkQueue.push({ at: now, position: top });
  for (let i = 1; i <= 3; i += 1) {
    fireworkQueue.push({
      at: now + i * 0.45,
      position: new THREE.Vector3((Math.random() - 0.5) * 11, 2.5 + Math.random() * 4.5, -2 - Math.random() * 4),
    });
  }
}

function updateFireworks(dt) {
  const now = elapsed;
  fireworkQueue = fireworkQueue.filter((item) => {
    if (item.at > now) return true;
    burst(item.position);
    return false;
  });
  let alive = false;
  const drag = 1 - 1.1 * dt;
  for (let b = 0; b < BURSTS; b += 1) {
    if (burstLife[b] <= 0) continue;
    alive = true;
    burstLife[b] = Math.max(0, burstLife[b] - dt / 2.4);
    const fade = Math.pow(burstLife[b], 1.2) * 2.4;
    for (let i = 0; i < SPARKS; i += 1) {
      const o = (b * SPARKS + i) * 3;
      sparkVelocity[o + 1] -= 1.8 * dt;
      for (let a = 0; a < 3; a += 1) {
        sparkVelocity[o + a] *= drag;
        sparkPositions[o + a] += sparkVelocity[o + a] * dt;
      }
      const twinkle = 0.6 + 0.4 * Math.sin(now * 30 + i);
      for (let a = 0; a < 3; a += 1) sparkColors[o + a] = sparkBase[o + a] * fade * twinkle;
    }
  }
  sparks.visible = alive;
  if (alive) {
    sparkGeometry.attributes.position.needsUpdate = true;
    sparkGeometry.attributes.color.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ 雪花 & 背景星尘 */

const SNOW_MAX = 1600;
const snowGeometry = new THREE.BufferGeometry();
const snowPositions = new Float32Array(SNOW_MAX * 3);
const snowSpeeds = new Float32Array(SNOW_MAX);
{
  const random = seeded(77);
  for (let i = 0; i < SNOW_MAX; i += 1) {
    snowPositions.set([(random() - 0.5) * 30, -7 + random() * 16, (random() - 0.5) * 18 - 2], i * 3);
    snowSpeeds[i] = 0.5 + random();
  }
}
snowGeometry.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3).setUsage(THREE.DynamicDrawUsage));
const snowMaterial = new THREE.PointsMaterial({
  map: makeGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.8)'),
  color: new THREE.Color(0.78, 0.8, 0.85),
  size: 0.1,
  transparent: true,
  depthWrite: false,
});
const snow = new THREE.Points(snowGeometry, snowMaterial);
snow.frustumCulled = false;
scene.add(snow);

{
  const random = seeded(99);
  const count = 700;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions.set([(random() - 0.5) * 90, (random() - 0.5) * 55, -22 - random() * 30], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({
    map: glowTexture, color: new THREE.Color(0.55, 0.5, 0.42), size: 0.22, transparent: true, depthWrite: false,
  })));
}

/* ------------------------------------------------------------------ 照片 */

const PHOTO_W = 1;
const PHOTO_H = 1.18;
const photoGeometry = new THREE.PlaneGeometry(PHOTO_W, PHOTO_H);
const photoGroup = new THREE.Group();
scene.add(photoGroup);
let photos = []; // { mesh, tree, scatter, phase, user }
let userPhotoUrls = [];

function polaroid(image, caption) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 604;
  const paint = c.getContext('2d');
  paint.fillStyle = '#f3ead8';
  paint.fillRect(0, 0, c.width, c.height);
  const box = 460;
  const iw = image.width || image.videoWidth;
  const ih = image.height || image.videoHeight;
  const scale = Math.max(box / iw, box / ih);
  const sw = box / scale;
  const sh = box / scale;
  paint.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 26, 26, box, box);
  paint.strokeStyle = 'rgba(0,0,0,0.12)';
  paint.lineWidth = 2;
  paint.strokeRect(26, 26, box, box);
  paint.fillStyle = '#7b5a2e';
  paint.font = 'italic 34px Georgia, "Times New Roman", serif';
  paint.textAlign = 'center';
  paint.fillText(caption, c.width / 2, 556);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  return texture;
}

// 默认占位照片：用画布画的小插画
function placeholderArt(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 460;
  const p = c.getContext('2d');
  const sky = p.createLinearGradient(0, 0, 0, 460);
  sky.addColorStop(0, ['#14213d', '#3b0f1c', '#0f2a24'][kind]);
  sky.addColorStop(1, ['#3d5a80', '#8c2f39', '#2f6b4f'][kind]);
  p.fillStyle = sky;
  p.fillRect(0, 0, 460, 460);
  const random = seeded(kind * 13 + 5);
  p.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 70; i += 1) {
    p.beginPath();
    p.arc(random() * 460, random() * 460, 1 + random() * 2.6, 0, TAU);
    p.fill();
  }
  if (kind === 0) {
    // 雪人
    p.fillStyle = '#f7f7f2';
    p.fillRect(0, 380, 460, 80);
    for (const [y, r] of [[330, 78], [228, 56], [150, 40]]) {
      p.beginPath(); p.arc(230, y, r, 0, TAU); p.fill();
    }
    p.fillStyle = '#222';
    p.beginPath(); p.arc(216, 142, 5, 0, TAU); p.arc(244, 142, 5, 0, TAU); p.fill();
    p.fillStyle = '#e8792b';
    p.beginPath(); p.moveTo(230, 152); p.lineTo(272, 160); p.lineTo(230, 162); p.fill();
    p.fillStyle = '#c0283b';
    p.fillRect(186, 182, 88, 16);
    p.fillRect(250, 182, 18, 54);
    p.fillStyle = '#1d1d1d';
    p.fillRect(196, 96, 68, 14);
    p.fillRect(208, 50, 44, 50);
  } else if (kind === 1) {
    // 礼物盒
    p.fillStyle = '#d4a23c';
    p.fillRect(110, 200, 240, 190);
    p.fillStyle = '#f3d27a';
    p.fillRect(95, 165, 270, 50);
    p.fillStyle = '#b3172f';
    p.fillRect(212, 165, 36, 225);
    p.beginPath();
    p.ellipse(196, 150, 46, 24, -0.5, 0, TAU);
    p.ellipse(264, 150, 46, 24, 0.5, 0, TAU);
    p.fill();
    p.fillStyle = '#8a0f22';
    p.beginPath(); p.arc(230, 160, 16, 0, TAU); p.fill();
  } else {
    // 雪夜小屋
    p.fillStyle = '#f2f2ec';
    p.beginPath(); p.moveTo(0, 360); p.quadraticCurveTo(230, 320, 460, 370); p.lineTo(460, 460); p.lineTo(0, 460); p.fill();
    p.fillStyle = '#6d3b22';
    p.fillRect(150, 240, 170, 120);
    p.fillStyle = '#efefe8';
    p.beginPath(); p.moveTo(128, 250); p.lineTo(235, 160); p.lineTo(342, 250); p.fill();
    p.fillStyle = '#ffcf6e';
    p.fillRect(176, 270, 44, 40);
    p.fillRect(254, 270, 44, 40);
    for (const x of [60, 400]) {
      p.fillStyle = '#1c4a32';
      p.beginPath(); p.moveTo(x, 150); p.lineTo(x - 46, 360); p.lineTo(x + 46, 360); p.fill();
    }
  }
  return c;
}

function photoSlots(count) {
  const slots = [];
  const random = seeded(2024);
  for (let k = 0; k < count; k += 1) {
    const h = 0.14 + 0.6 * ((k * 0.618 + 0.3) % 1);
    const angle = k * 2.39996 + 0.6;
    const radius = radiusAt(h) + 0.32;
    const tree = new THREE.Vector3(Math.cos(angle) * radius, TREE_BOTTOM + h * TREE_HEIGHT, Math.sin(angle) * radius);
    const r = 3.2 + random() * 3.4;
    const a = angle + (random() - 0.5) * 0.8;
    const scatter = new THREE.Vector3(Math.cos(a) * r * 1.1, (random() - 0.45) * 6.5, Math.sin(a) * r);
    slots.push({ tree, scatter, phase: random() * TAU });
  }
  return slots;
}

function clearPhotoMeshes() {
  for (const photo of photos) {
    photoGroup.remove(photo.mesh);
    photo.mesh.material.map.dispose();
    photo.mesh.material.dispose();
  }
  photos = [];
  grabbed = -1;
}

function addPhotoMesh(texture, user) {
  const material = new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color(0.8, 0.8, 0.8) });
  const mesh = new THREE.Mesh(photoGeometry, material);
  mesh.scale.setScalar(0.001);
  photoGroup.add(mesh);
  photos.push({ mesh, user });
}

function layoutPhotos() {
  const slots = photoSlots(photos.length);
  photos.forEach((photo, k) => Object.assign(photo, slots[k]));
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function rebuildPhotos() {
  clearPhotoMeshes();
  if (userPhotoUrls.length) {
    for (const url of userPhotoUrls) {
      try {
        addPhotoMesh(polaroid(await loadImage(url), 'Merry Christmas'), true);
      } catch { /* 损坏的图片跳过 */ }
    }
  } else {
    ['Let it snow', 'A gift for you', 'Home for Xmas'].forEach((caption, kind) => {
      addPhotoMesh(polaroid(placeholderArt(kind), caption), false);
    });
  }
  layoutPhotos();
  updateModeUi();
}

function loadStoredPhotos() {
  try {
    const stored = JSON.parse(localStorage.getItem(PHOTOS_KEY) || '[]');
    userPhotoUrls = Array.isArray(stored) ? stored.filter((url) => typeof url === 'string').slice(0, MAX_PHOTOS) : [];
  } catch {
    userPhotoUrls = [];
  }
}

function storePhotos() {
  try {
    localStorage.setItem(PHOTOS_KEY, JSON.stringify(userPhotoUrls));
    return true;
  } catch {
    return false;
  }
}

async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, 720 / Math.max(image.width, image.height));
    const c = document.createElement('canvas');
    c.width = Math.round(image.width * scale);
    c.height = Math.round(image.height * scale);
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ------------------------------------------------------------------ 状态 */

let mode = 'tree'; // tree | scatter
let grabbed = -1;
let progress = 0;
let yaw = 0;
let yawVelocity = 0;
let handYawVelocity = 0;
let tilt = 0.08;
let tiltTarget = 0.08;
let zoom = settings.zoom;
let handText = '摄像头未开启';
let statusOverride = '';
let statusTimer = 0;

const modeButtons = document.querySelectorAll('[data-action]');
const statusEl = $('status');

function updateModeUi() {
  for (const button of modeButtons) {
    const action = button.dataset.action;
    const pressed = action === 'grab' ? grabbed >= 0 : grabbed < 0 && action === mode;
    button.setAttribute('aria-pressed', String(pressed));
  }
  renderStatus();
}

function renderStatus() {
  const modeName = grabbed >= 0 ? `抓取照片 ${grabbed + 1}/${photos.length}` : mode === 'tree' ? '聚合（圣诞树）' : '散开（星河）';
  const text = statusOverride || `状态：${modeName} · ${handText}`;
  if (statusEl.textContent !== text) statusEl.textContent = text;
}

function flash(message, ms = 3200) {
  statusOverride = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusOverride = ''; renderStatus(); }, ms);
  renderStatus();
}

function setMode(next) {
  if (grabbed >= 0) releasePhoto();
  mode = next;
  updateModeUi();
}

function closestPhoto() {
  let best = -1;
  let bestDistance = Infinity;
  photos.forEach((photo, k) => {
    const distance = photo.mesh.position.distanceTo(camera.position);
    if (distance < bestDistance) { bestDistance = distance; best = k; }
  });
  return best;
}

function grabPhoto(index) {
  if (!photos.length) {
    flash('还没有照片，请先点「上传照片」。');
    return;
  }
  if (mode === 'tree') mode = 'scatter';
  if (grabbed >= 0) {
    const previous = photos[grabbed];
    previous.mesh.renderOrder = 0;
    previous.mesh.material.depthTest = true;
    previous.mesh.material.transparent = false;
  }
  grabbed = index ?? (grabbed >= 0 ? (grabbed + 1) % photos.length : closestPhoto());
  const photo = photos[grabbed];
  photo.mesh.renderOrder = 10;
  photo.mesh.material.depthTest = false;
  photo.mesh.material.transparent = true;
  updateModeUi();
}

function releasePhoto() {
  if (grabbed < 0) return;
  const photo = photos[grabbed];
  if (photo) {
    photo.mesh.renderOrder = 0;
    photo.mesh.material.depthTest = true;
    photo.mesh.material.transparent = false;
  }
  grabbed = -1;
  updateModeUi();
}

function runAction(action) {
  if (action === 'tree') setMode('tree');
  else if (action === 'scatter') setMode('scatter');
  else if (action === 'grab') {
    if (grabbed >= 0 && photos.length < 2) releasePhoto();
    else grabPhoto();
  }
}

for (const button of modeButtons) {
  button.addEventListener('click', () => runAction(button.dataset.action));
}

/* ------------------------------------------------------------------ 文字 */

const greeting = $('greeting');
function applyGreeting() {
  greeting.textContent = settings.text.trim() || ' ';
  greeting.className = `greeting font-${settings.font}`;
  document.documentElement.style.setProperty('--greet-color', settings.textColor);
  document.documentElement.style.setProperty('--greet-size', String(settings.textSize));
}

/* ------------------------------------------------------------------ 音乐 */

const NOTE = { C3: 130.81, D3: 146.83, F3: 174.61, G2: 98, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99 };
// 《Jingle Bells》副歌（James Lord Pierpont，1857，公有领域）
const PART_A = [['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5]];
const MELODY = [...PART_A, ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
  ...PART_A, ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4], [null, 4]];
const BASS = ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'D3', 'G2', 'C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G2', 'C3', null];
const BEAT = 0.36;

class MusicBox {
  constructor() {
    this.context = null;
    this.playing = false;
    this.volume = settings.volume;
  }

  ensure() {
    if (this.context) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.volume * 0.32;
    this.master.connect(this.context.destination);
  }

  bell(frequency, time, gain, length) {
    const ctx = this.context;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(gain, time + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + length);
    envelope.connect(this.master);
    for (const [ratio, level] of [[1, 1], [2, 0.28], [4.01, 0.12]]) {
      const osc = ctx.createOscillator();
      const partial = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency * ratio;
      partial.gain.value = level;
      osc.connect(partial).connect(envelope);
      osc.start(time);
      osc.stop(time + length + 0.05);
    }
  }

  tick() {
    const ctx = this.context;
    while (this.nextTime < ctx.currentTime + 0.4) {
      const [note, beats] = MELODY[this.index];
      if (note) this.bell(NOTE[note], this.nextTime, 0.5, Math.max(0.9, beats * BEAT * 1.6));
      if (this.beat % 4 === 0) {
        const bass = BASS[Math.floor(this.beat / 4) % BASS.length];
        if (bass) this.bell(NOTE[bass], this.nextTime, 0.32, 1.6);
      }
      this.nextTime += beats * BEAT;
      this.beat += beats;
      this.index += 1;
      if (this.index >= MELODY.length) { this.index = 0; this.beat = 0; }
    }
  }

  play() {
    this.ensure();
    this.context.resume();
    this.index = 0;
    this.beat = 0;
    this.nextTime = this.context.currentTime + 0.1;
    this.playing = true;
    this.tick();
    this.timer = setInterval(() => this.tick(), 80);
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    if (this.master) {
      const now = this.context.currentTime;
      this.master.gain.setTargetAtTime(0.0001, now, 0.08);
      setTimeout(() => {
        if (!this.playing && this.master) {
          this.master.disconnect();
          this.master = this.context.createGain();
          this.master.gain.value = this.volume * 0.32;
          this.master.connect(this.context.destination);
        }
      }, 600);
    }
  }

  setVolume(volume) {
    this.volume = volume;
    if (this.master) this.master.gain.setTargetAtTime(volume * 0.32, this.context.currentTime, 0.05);
  }
}

const musicBox = new MusicBox();
const customAudio = $('customAudio');
const musicToggle = $('musicToggle');
let musicPlaying = false;
let customAudioUrl = '';
customAudio.volume = settings.volume;

function setMusic(playing) {
  musicPlaying = playing;
  if (customAudioUrl) {
    musicBox.stop();
    if (playing) customAudio.play().catch(() => { musicPlaying = false; musicToggle.textContent = '▶ 播放'; });
    else customAudio.pause();
  } else if (playing) {
    musicBox.play();
  } else {
    musicBox.stop();
  }
  musicToggle.textContent = playing ? '❚❚ 暂停' : '▶ 播放';
}

musicToggle.addEventListener('click', () => setMusic(!musicPlaying));
$('musicUpload').addEventListener('click', () => $('musicInput').click());
$('musicInput').addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const wasPlaying = musicPlaying;
  if (wasPlaying) setMusic(false);
  if (customAudioUrl) URL.revokeObjectURL(customAudioUrl);
  customAudioUrl = URL.createObjectURL(file);
  customAudio.src = customAudioUrl;
  $('musicName').textContent = `当前：${file.name}`;
  setMusic(true);
});

/* ------------------------------------------------------------------ 设置面板绑定 */

const inputs = document.querySelectorAll('[data-key]');
function syncInputs() {
  for (const input of inputs) {
    if (input.type === 'checkbox') input.checked = settings[input.dataset.key];
    else input.value = settings[input.dataset.key];
  }
}

function applySetting(key) {
  if (key === 'text' || key === 'font' || key === 'textSize' || key === 'textColor') applyGreeting();
  else if (key === 'volume') { musicBox.setVolume(settings.volume); customAudio.volume = settings.volume; }
  else if (key === 'density' || key === 'dust' || key === 'lights' || key === 'gifts') buildParticles();
  else if (key === 'snowSize') snowMaterial.size = 0.1 * settings.snowSize;
  else if (key === 'zoom') zoom = settings.zoom;
}

for (const input of inputs) {
  const key = input.dataset.key;
  const checkbox = input.type === 'checkbox';
  const rebuild = key === 'density' || key === 'dust' || checkbox;
  input.addEventListener(rebuild ? 'change' : 'input', () => {
    if (checkbox) settings[key] = input.checked;
    else settings[key] = typeof DEFAULTS[key] === 'number' ? Number(input.value) : input.value;
    applySetting(key);
    saveSettings();
  });
}

$('resetBtn').addEventListener('click', () => {
  Object.assign(settings, DEFAULTS);
  syncInputs();
  applyGreeting();
  buildParticles();
  applySetting('volume');
  applySetting('snowSize');
  zoom = settings.zoom;
  yaw = 0;
  yawVelocity = 0;
  tiltTarget = 0.08;
  setMode('tree');
  saveSettings();
});

function setZoom(value) {
  settings.zoom = Math.round(clamp(value, 0.6, 1.8) * 100) / 100;
  zoom = settings.zoom;
  $('zoom').value = settings.zoom;
  saveSettings();
}

for (const button of document.querySelectorAll('[data-dir]')) {
  button.addEventListener('click', () => {
    const dir = button.dataset.dir;
    if (dir === 'left') yawVelocity -= 1.6;
    else if (dir === 'right') yawVelocity += 1.6;
    else if (dir === 'up') tiltTarget = clamp(tiltTarget + 0.12, -0.3, 0.55);
    else if (dir === 'down') tiltTarget = clamp(tiltTarget - 0.12, -0.3, 0.55);
    else { tiltTarget = 0.08; yawVelocity = 0; setZoom(1); }
  });
}

$('fireworksBtn').addEventListener('click', () => fireShow());
$('photoUpload').addEventListener('click', () => $('photoInput').click());
$('photoInput').addEventListener('change', async (event) => {
  const files = [...(event.target.files || [])].filter((file) => file.type.startsWith('image/'));
  event.target.value = '';
  if (!files.length) return;
  flash('正在处理照片…');
  for (const file of files) {
    try {
      userPhotoUrls.push(await shrinkImage(file));
    } catch { /* 无法读取的图片跳过 */ }
  }
  const dropped = Math.max(0, userPhotoUrls.length - MAX_PHOTOS);
  userPhotoUrls = userPhotoUrls.slice(-MAX_PHOTOS);
  const stored = storePhotos();
  await rebuildPhotos();
  flash(stored
    ? `已添加照片，共 ${userPhotoUrls.length} 张${dropped ? `（最多保留 ${MAX_PHOTOS} 张）` : ''}。捏合手势或按 X 抓取。`
    : '照片已添加，但浏览器存储空间不足，刷新后不会保留。');
});

$('photoClear').addEventListener('click', async () => {
  if (!userPhotoUrls.length) {
    flash('现在显示的是示例照片，上传后会替换。');
    return;
  }
  if (!confirm('确定清空所有上传的照片吗？')) return;
  userPhotoUrls = [];
  storePhotos();
  await rebuildPhotos();
  flash('照片已清空，恢复示例照片。');
});

/* ------------------------------------------------------------------ 界面：隐藏 / 全屏 / 面板 */

const dockSettings = $('dockSettings');
function setPanel(open) {
  document.body.classList.toggle('panel-open', open);
  dockSettings.setAttribute('aria-pressed', String(open));
}
setPanel(innerWidth > 900);
dockSettings.addEventListener('click', () => setPanel(!document.body.classList.contains('panel-open')));

function setUiHidden(hidden) {
  document.body.classList.toggle('ui-hidden', hidden);
  $('showUiBtn').hidden = !hidden;
}
$('hideUiBtn').addEventListener('click', () => setUiHidden(true));
$('showUiBtn').addEventListener('click', () => setUiHidden(false));

const fullscreenBtn = $('fullscreenBtn');
if (!document.fullscreenEnabled) fullscreenBtn.hidden = true;
fullscreenBtn.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
});
document.addEventListener('fullscreenchange', () => {
  fullscreenBtn.textContent = document.fullscreenElement ? '⛶ 退出全屏' : '⛶ 全屏显示';
});

addEventListener('keydown', (event) => {
  if (event.target.closest('input, select, textarea') || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === ' ') runAction('tree');
  else if (key === 'z') runAction('scatter');
  else if (key === 'x') runAction('grab');
  else if (key === 'b') fireShow();
  else if (key === 'h') setUiHidden(!document.body.classList.contains('ui-hidden'));
  else if (key === 'f' && document.fullscreenEnabled) fullscreenBtn.click();
  else if (key === 'escape') { if (grabbed >= 0) releasePhoto(); else setUiHidden(false); }
  else if (key === 'arrowleft') yawVelocity -= 1.2;
  else if (key === 'arrowright') yawVelocity += 1.2;
  else if (key === 'arrowup') tiltTarget = clamp(tiltTarget + 0.08, -0.3, 0.55);
  else if (key === 'arrowdown') tiltTarget = clamp(tiltTarget - 0.08, -0.3, 0.55);
  else return;
  if (event.target === document.body || event.target === canvas) event.preventDefault();
});

/* ------------------------------------------------------------------ 指针：拖动旋转、双指缩放、点击照片 */

const pointers = new Map();
let pinchStart = null;
let dragMoved = false;
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
  dragMoved = pointers.size > 1;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: settings.zoom };
  }
});

canvas.addEventListener('pointermove', (event) => {
  const pointer = pointers.get(event.pointerId);
  if (!pointer) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  if (Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) > 6) {
    dragMoved = true;
    canvas.classList.add('dragging');
  }
  if (pointers.size === 2 && pinchStart) {
    const [a, b] = [...pointers.values()];
    setZoom(pinchStart.zoom * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinchStart.distance));
  } else if (pointers.size === 1 && dragMoved) {
    yaw += dx * 0.006;
    yawVelocity = dx * 0.35;
    tiltTarget = clamp(tiltTarget + dy * 0.003, -0.3, 0.55);
  }
});

function endPointer(event) {
  if (!pointers.has(event.pointerId)) return;
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStart = null;
  if (pointers.size) return;
  canvas.classList.remove('dragging');
  if (event.type !== 'pointerup' || dragMoved) return;
  // 点击：选中照片
  const rect = canvas.getBoundingClientRect();
  pointerNdc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(photos.map((photo) => photo.mesh), false);
  const hit = hits.length ? photos.findIndex((photo) => photo.mesh === hits[0].object) : -1;
  if (grabbed >= 0 && (hit === grabbed || hit < 0)) releasePhoto();
  else if (hit >= 0) grabPhoto(hit);
}
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, endPointer);

canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
  setZoom(settings.zoom - clamp(event.deltaY * unit, -120, 120) * 0.0018);
}, { passive: false });

/* ------------------------------------------------------------------ 手势 */

const GESTURE_NAMES = { fist: '✊ 握拳', open: '🖐 张开手掌', pinch: '👌 捏合', none: '已识别到手' };
const gestureState = { candidate: 'none', frames: 0, stable: 'none', lastSeen: -Infinity, x: 0.5, y: 0.5 };
const cameraToggle = $('cameraToggle');
const dockCamera = $('dockCamera');
const camBox = $('camBox');

const tracker = new HandTracker({
  video: $('camVideo'),
  overlay: $('camOverlay'),
  onStatus: (message) => { handText = '等待手势'; flash(message, 4200); },
  onHand: handleHand,
  onStop: (message) => {
    camBox.hidden = true;
    cameraToggle.textContent = '开启摄像头';
    dockCamera.setAttribute('aria-pressed', 'false');
    handText = '摄像头未开启';
    gestureState.stable = 'none';
    handYawVelocity = 0;
    flash(message, 4200);
  },
});

function handleHand(hand) {
  const now = performance.now();
  if (!hand) {
    if (now - gestureState.lastSeen > 400) {
      gestureState.stable = 'none';
      gestureState.candidate = 'none';
      handText = '请把手伸进画面';
      renderStatus();
    }
    return;
  }
  gestureState.lastSeen = now;
  gestureState.x += (hand.x - gestureState.x) * 0.35;
  gestureState.y += (hand.y - gestureState.y) * 0.35;
  if (hand.gesture === gestureState.candidate) gestureState.frames += 1;
  else { gestureState.candidate = hand.gesture; gestureState.frames = 1; }

  if (gestureState.frames >= 4 && gestureState.stable !== gestureState.candidate) {
    gestureState.stable = gestureState.candidate;
    if (gestureState.stable === 'fist') setMode('tree');
    else if (gestureState.stable === 'open') setMode('scatter');
    else if (gestureState.stable === 'pinch') grabPhoto();
  }
  handText = GESTURE_NAMES[gestureState.stable];
  renderStatus();
}

function toggleCamera() {
  if (tracker.active) {
    tracker.stop();
    return;
  }
  camBox.hidden = false;
  cameraToggle.textContent = '关闭摄像头';
  dockCamera.setAttribute('aria-pressed', 'true');
  tracker.start();
}
cameraToggle.addEventListener('click', toggleCamera);
dockCamera.addEventListener('click', toggleCamera);
addEventListener('pagehide', () => tracker.stop());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) tracker.stop();
});

/* ------------------------------------------------------------------ 动画 */

let width = 0;
let height = 0;
let baseDistance = 15;

function resize() {
  width = innerWidth;
  height = innerHeight;
  if (!renderer) return;
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  bloom.resolution.set(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  // 让整棵树（含文字）在横屏、竖屏都完整可见
  const fitHeight = 7.7 / Math.tan(halfFov);
  const fitWidth = 4.7 / (Math.tan(halfFov) * camera.aspect);
  baseDistance = Math.max(fitHeight, fitWidth) * 1.04;
}

const _target = new THREE.Vector3();
const _world = new THREE.Vector3();
const _outward = new THREE.Vector3();
const _look = new THREE.Object3D();
const _q = new THREE.Quaternion();
const _forward = new THREE.Vector3();
const _starWorld = new THREE.Vector3();
let lastTime = performance.now();
let elapsed = 0;
let prevProgress = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const calm = reducedMotion.matches;
  elapsed += calm ? dt * 0.25 : dt;
  const time = elapsed;

  // 聚合 / 散开进度
  const goal = mode === 'scatter' ? 1 : 0;
  progress += clamp(goal - progress, -dt / 1.7, dt / 1.7);
  const spreadT = smooth(progress);
  if (prevProgress > 0 && progress === 0 && mode === 'tree' && settings.fireworks && !calm) fireShow();
  prevProgress = progress;

  // 旋转：自动 + 惯性 + 手势
  if (gestureState.stable === 'open' && performance.now() - gestureState.lastSeen < 400) {
    const offset = gestureState.x - 0.5;
    handYawVelocity = Math.abs(offset) > 0.08 ? (offset - Math.sign(offset) * 0.08) * 4.5 : 0;
    tiltTarget = clamp(0.08 + (gestureState.y - 0.5) * 0.6, -0.3, 0.55);
  } else {
    handYawVelocity *= 1 - damp(4, dt);
  }
  const autoSpin = calm ? 0 : (0.2 - 0.08 * spreadT) * settings.spin;
  yawVelocity *= 1 - damp(2.2, dt);
  yaw += (autoSpin + yawVelocity + handYawVelocity) * dt;
  particleGroup.rotation.y = yaw;
  tilt += (tiltTarget - tilt) * damp(3, dt);

  // 镜头
  const distance = (baseDistance + spreadT * 1.5) / zoom;
  camera.position.set(0, LOOK_AT.y + Math.sin(tilt) * distance, Math.cos(tilt) * distance);
  camera.lookAt(LOOK_AT);
  camera.updateMatrixWorld();

  // 粒子
  for (const layer of layers) updateLayer(layer, progress, time);
  const pointScale = renderer ? renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) : 600;
  if (glints) {
    glints.material.uniforms.uProgress.value = progress;
    glints.material.uniforms.uTime.value = time;
    glints.material.uniforms.uScale.value = pointScale;
  }
  if (flakes) {
    flakes.material.uniforms.uProgress.value = progress;
    flakes.material.uniforms.uTime.value = time;
    flakes.material.uniforms.uScale.value = pointScale;
  }

  // 树顶星
  starRig.position.set(0, TREE_TOP + 0.38 + spreadT * 1.1, 0);
  starRig.scale.setScalar(1 - spreadT * 0.3);
  star.rotation.y = time * 0.9;
  starHalo.material.opacity = 0.85 + 0.15 * Math.sin(time * 2.3);
  particleGroup.updateMatrixWorld();

  // 照片
  const photoT = smooth(clamp((progress - 0.15) / 0.75, 0, 1));
  const follow = damp(5.5, dt);
  camera.getWorldDirection(_forward);
  photos.forEach((photo, k) => {
    const mesh = photo.mesh;
    let scale;
    if (k === grabbed) {
      const away = 5;
      _target.copy(camera.position).addScaledVector(_forward, away);
      const viewHeight = 2 * away * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      scale = Math.min(0.64 * viewHeight / PHOTO_H, 0.84 * viewHeight * camera.aspect / PHOTO_W);
      _q.copy(camera.quaternion);
    } else {
      _world.lerpVectors(photo.tree, photo.scatter, photoT);
      _world.y += Math.sin(time * 0.8 + photo.phase) * 0.12 * photoT;
      _target.copy(_world).applyMatrix4(particleGroup.matrixWorld);
      _outward.set(_target.x, 0, _target.z).normalize();
      _look.position.copy(_target);
      _look.lookAt(_target.x + _outward.x, _target.y, _target.z + _outward.z);
      _q.copy(_look.quaternion).slerp(camera.quaternion, photoT);
      _look.quaternion.setFromAxisAngle(_forward, Math.sin(time * 0.7 + photo.phase) * 0.18 * photoT);
      _q.premultiply(_look.quaternion);
      scale = 0.78 + photoT * 0.35;
    }
    mesh.position.lerp(_target, follow);
    mesh.quaternion.slerp(_q, follow);
    mesh.scale.setScalar(mesh.scale.x + (scale - mesh.scale.x) * follow);
  });

  // 装饰、流星、极光、烟花
  updateDecor(progress, time);
  updateMeteors(dt, calm);
  aurora.visible = settings.aurora;
  aurora.material.uniforms.uTime.value = time;
  updateFireworks(dt);

  // 雪花
  const snowCount = Math.round(900 * settings.snowCount);
  snowGeometry.setDrawRange(0, Math.min(SNOW_MAX, snowCount));
  const fall = 0.9 * settings.snowSpeed * dt * (calm ? 0.3 : 1);
  for (let i = 0; i < snowCount && i < SNOW_MAX; i += 1) {
    const o = i * 3;
    snowPositions[o + 1] -= fall * snowSpeeds[i];
    snowPositions[o] += Math.sin(time * 0.7 + i) * 0.004;
    if (snowPositions[o + 1] < -8) snowPositions[o + 1] = 9;
  }
  snowGeometry.attributes.position.needsUpdate = true;

  // 祝福文字跟随树顶星
  _starWorld.set(0, TREE_TOP + 0.38 + spreadT * 1.1, 0).project(camera);
  const sx = (_starWorld.x * 0.5 + 0.5) * width;
  const sy = (-_starWorld.y * 0.5 + 0.5) * height;
  greeting.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%) translateY(-0.9vh)`;
  greeting.style.opacity = grabbed >= 0 ? '0.35' : '1';

  if (bloom) {
    const bloomGoal = grabbed >= 0 ? 0.42 : 0.62;
    bloom.strength += (bloomGoal - bloom.strength) * damp(4, dt);
    composer.render(dt);
  }
}

/* ------------------------------------------------------------------ 启动 */

syncInputs();
applyGreeting();
applySetting('snowSize');
loadStoredPhotos();
updateModeUi();
if (renderer) {
  buildParticles();
  rebuildPhotos();
  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
  if (settings.fireworks && !reducedMotion.matches) setTimeout(fireShow, 1400);
}
