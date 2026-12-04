const canvas = document.getElementById('treeCanvas');
const zoom = document.getElementById('zoom');
const scaleText = document.getElementById('scaleText');
const video = document.getElementById('inputVideo');
const cameraToggle = document.getElementById('cameraToggle');
const statusText = document.getElementById('statusText');

const minScale = Number(zoom.min);
const maxScale = Number(zoom.max);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const handsAssets = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/';
const trackingGraceMs = 350;

let targetScale = 1;
let cameraSession = null;
let handsScript;

function setScale(value) {
  targetScale = Math.round(clamp(value, minScale, maxScale) * 100) / 100;
  const label = targetScale.toFixed(2) + '×';
  zoom.value = targetScale;
  if (scaleText.value !== label) scaleText.value = label;
}

function setManualScale(value) {
  if (cameraSession) cameraSession.anchor = null;
  setScale(value);
}

zoom.addEventListener('input', () => setManualScale(Number(zoom.value)));
document.getElementById('zoomOut').addEventListener('click', () => setManualScale(targetScale - 0.1));
document.getElementById('zoomIn').addEventListener('click', () => setManualScale(targetScale + 0.1));
document.getElementById('zoomReset').addEventListener('click', () => setManualScale(1));

canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
  const delta = clamp(event.deltaY * unit, -120, 120);
  setManualScale(targetScale - delta * 0.002);
}, { passive: false });

let drag = null;
canvas.addEventListener('pointerdown', (event) => {
  if (drag || event.button !== 0) return;
  drag = { id: event.pointerId, y: event.clientY, scale: targetScale };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  const distance = drag.y - event.clientY;
  setManualScale(drag.scale + distance * 1.5 / Math.max(250, canvas.clientHeight));
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, (event) => {
    if (drag?.id === event.pointerId) drag = null;
  });
}

const TAU = Math.PI * 2;
const evergreen = ['#284f3a', '#416c43', '#578550', '#739b5a', '#97ad65'];
const baubleColors = [
  ['#ffe1c5', '#e04c46', '#691d2b'],
  ['#fff6d0', '#dfab50', '#8d5721'],
  ['#f9ffff', '#bac9d5', '#596875'],
  ['#ffe5f6', '#c56b8a', '#6b355c'],
  ['#e5f5ff', '#6095aa', '#27485f'],
];

function canopyRadius(height, angle) {
  const tier = (height * 7.5) % 1;
  const profile = (1 - height) ** 0.84 * 0.90 + 0.032;
  const tips = 1 + 0.043 * Math.sin(angle * 7 + height * 18)
    + 0.026 * Math.cos(angle * 13 - height * 13);
  return profile * (1 + 0.115 * (1 - tier) ** 2) * tips;
}

function makeTree() {
  let seed = 20211216;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const sections = Array.from({ length: 61 }, (_, i) => {
    const height = i / 60;
    return Array.from({ length: 52 }, (_, j) => {
      const angle = TAU * j / 52;
      const radius = canopyRadius(height, angle) * 0.983;
      return [Math.cos(angle) * radius, -0.82 + height * 1.76, Math.sin(angle) * radius];
    });
  });

  const needles = evergreen.map(() => []);
  for (let i = 0; i < 6400; i += 1) {
    const height = 1 - random() ** 1.5;
    const angle = random() * TAU;
    const radius = canopyRadius(height, angle) * (0.9 + random() * 0.14);
    const y = -0.82 + height * 1.76;
    const branchLength = (0.012 + random() * 0.046) * (1 - height * 0.58);
    const angleOffset = (random() - 0.5) * 0.22;
    const nextRadius = radius + branchLength * 0.62;
    needles[Math.floor(random() * needles.length)].push([
      Math.cos(angle) * radius, y, Math.sin(angle) * radius,
      Math.cos(angle + angleOffset) * nextRadius, y - branchLength,
      Math.sin(angle + angleOffset) * nextRadius,
    ]);
  }

  const decorations = [];
  for (let ring = 0; ring < 11; ring += 1) {
    const count = 22 - ring;
    for (let i = 0; i < count; i += 1) {
      const height = 0.047 + ring * 0.079 + (random() - 0.5) * 0.048;
      const angle = (i + random() * 0.62) * TAU / count + ring * 1.8;
      const size = (0.019 + random() ** 2 * 0.039) * (1 - height * 0.48);
      const radius = canopyRadius(height, angle) + size * 0.52;
      const color = Math.min(baubleColors.length - 1, Math.floor(random() ** 1.42 * baubleColors.length));
      decorations.push({ position: [Math.cos(angle) * radius, height * 1.76 - 0.82, Math.sin(angle) * radius], size, color });
    }
  }

  for (let i = 0; i < 390; i += 1) {
    const height = 0.018 + i / 390 * 0.96;
    const angle = i / 390 * TAU * 7;
    const radius = canopyRadius(height, angle) + 0.012;
    decorations.push({
      position: [Math.cos(angle) * radius, height * 1.76 - 0.82, Math.sin(angle) * radius],
      size: 0.008 + random() * 0.008,
      color: baubleColors.length + (i % 9 === 0 ? 1 : 0),
      phase: random() * TAU,
    });
  }

  return { sections, needles, decorations };
}

function makeLightSprite(colors, glow = false) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const paint = sprite.getContext('2d');
  const gradient = glow
    ? paint.createRadialGradient(32, 32, 0, 32, 32, 32)
    : paint.createRadialGradient(23, 22, 1, 35, 36, 28);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(glow ? 0.25 : 0.38, colors[1]);
  gradient.addColorStop(1, colors[2]);
  paint.fillStyle = gradient;
  paint.beginPath();
  paint.arc(32, 32, glow ? 32 : 29, 0, TAU);
  paint.fill();
  return sprite;
}

function startScene(context) {
  const { sections, needles, decorations } = makeTree();
  const sprites = baubleColors.map((colors) => makeLightSprite(colors));
  sprites.push(makeLightSprite(['#fffadf', '#ffcf72', '#ffc26700'], true));
  sprites.push(makeLightSprite(['#fff8ee', '#f5967b', '#f1805b00'], true));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let currentScale = 1;
  let lastTime = 0;
  let lastPaint = -Infinity;
  let width = 0;
  let height = 0;
  let dirty = true;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    dirty = true;
  }

  function draw(angle, time) {
    const centerX = width / 2;
    const centerY = (height - 22) / 2;
    const size = Math.min(width * 0.241, (height - 32) * 0.215) * currentScale;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);

    function project(x, y, z) {
      const depth = x * sin + z * cos;
      const scale = size * 4.7 / (4.7 - depth);
      return { x: centerX + (x * cos - z * sin) * scale * 0.84, y: centerY - (y + depth * 0.14) * scale, scale, depth };
    }

    function polygon(points, color) {
      context.fillStyle = color;
      context.beginPath();
      points.forEach((p) => context.lineTo(p.x, p.y));
      context.closePath();
      context.fill();
    }

    function box(x, y, z, w, h, d, colors) {
      const world = [
        [x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2],
        [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2],
        [x - w / 2, y + h, z - d / 2], [x + w / 2, y + h, z - d / 2],
        [x + w / 2, y + h, z + d / 2], [x - w / 2, y + h, z + d / 2],
      ];
      const vertices = world.map((p) => project(...p));
      const faces = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]];
      const shaded = faces.map((face, i) => {
        const points = face.map((v) => vertices[v]);
        return { points, color: colors[i % colors.length], depth: points.reduce((sum, p) => sum + p.depth, 0) / 4 };
      });
      shaded.sort((a, b) => a.depth - b.depth);
      for (const face of shaded) polygon(face.points, face.color);
    }

    context.clearRect(0, 0, width, height);
    const ground = centerY + size * 0.98;
    const shadow = context.createRadialGradient(centerX, ground, 0, centerX, ground, size * 1.52);
    shadow.addColorStop(0, '#00070bd9');
    shadow.addColorStop(1, '#00070b00');
    context.save();
    context.translate(0, ground * 0.77);
    context.scale(1, 0.23);
    context.fillStyle = shadow;
    context.fillRect(centerX - size * 1.52, ground - size * 1.52, size * 3.04, size * 3.04);
    context.restore();

    const pedestal = context.createLinearGradient(centerX - size, 0, centerX + size, 0);
    pedestal.addColorStop(0, '#671e32');
    pedestal.addColorStop(0.47, '#b33140');
    pedestal.addColorStop(0.83, '#7f2436');
    pedestal.addColorStop(1, '#4d1927');
    context.fillStyle = pedestal;
    context.beginPath();
    context.ellipse(centerX, ground - size * 0.035, size * 0.90, size * 0.13, 0, 0, Math.PI);
    context.lineTo(centerX - size * 0.90, ground - size * 0.16);
    context.ellipse(centerX, ground - size * 0.16, size * 0.90, size * 0.13, 0, Math.PI, TAU);
    context.closePath();
    context.fill();
    context.fillStyle = '#8b2b3b';
    context.beginPath();
    context.ellipse(centerX, ground - size * 0.16, size * 0.90, size * 0.13, 0, 0, TAU);
    context.fill();
    context.strokeStyle = '#e9a361';
    context.lineWidth = Math.max(0.8, size * 0.012);
    context.beginPath();
    context.ellipse(centerX, ground - size * 0.16, size * 0.90, size * 0.13, 0, 0, Math.PI);
    context.stroke();

    const left = [];
    const right = [];
    for (const ring of sections) {
      let min = { x: Infinity };
      let max = { x: -Infinity };
      for (const point of ring) {
        const p = project(...point);
        if (p.x < min.x) min = p;
        if (p.x > max.x) max = p;
      }
      left.push(min);
      right.push(max);
    }
    const foliage = context.createLinearGradient(centerX - size, 0, centerX + size, 0);
    foliage.addColorStop(0, '#122c22');
    foliage.addColorStop(0.36, '#31583a');
    foliage.addColorStop(0.63, '#213f2a');
    foliage.addColorStop(1, '#0c241c');
    polygon(left.concat(right.reverse()), foliage);

    context.lineCap = 'round';
    for (let group = 0; group < needles.length; group += 1) {
      context.lineWidth = Math.max(0.65, size * (0.013 - group * 0.00115));
      context.strokeStyle = evergreen[group];
      context.beginPath();
      for (const [x, y, z, endX, endY, endZ] of needles[group]) {
        if (x * sin + z * cos < -0.012) continue;
        const a = project(x, y, z);
        const b = project(endX, endY, endZ);
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
      }
      context.stroke();
    }

    const visible = [];
    for (const ornament of decorations) {
      const p = project(...ornament.position);
      if (p.depth >= -0.035) visible.push({ ornament, p });
    }
    visible.sort((a, b) => a.p.depth - b.p.depth);
    for (const { ornament, p } of visible) {
      const light = ornament.color >= baubleColors.length;
      const radius = Math.max(light ? 1.3 : 1.5, ornament.size * p.scale * (light ? 2 : 1));
      context.globalAlpha = light ? 0.76 + 0.23 * Math.sin(time * 0.0018 + ornament.phase) : 1;
      context.drawImage(sprites[ornament.color], p.x - radius, p.y - radius, radius * 2, radius * 2);
    }
    context.globalAlpha = 1;

    const cabin = project(0, -0.33, 0.72);
    if (cabin.depth > 0.1) {
      box(0, -0.39, 0.72, 0.26, 0.19, 0.15, ['#ddad73', '#8a3b30', '#b66042']);
      const roof = [
        [-0.16, -0.20, 0.81], [0, -0.072, 0.81], [0.16, -0.20, 0.81],
        [-0.16, -0.20, 0.63], [0, -0.072, 0.63], [0.16, -0.20, 0.63],
      ].map((p) => project(...p));
      const side = sin < 0 ? [0, 1, 4, 3] : [1, 2, 5, 4];
      polygon(side.map((i) => roof[i]), '#963440');
      polygon(roof.slice(0, 3), '#e3765e');
      const pane = (x1, y1, x2, y2, color) => polygon(
        [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(([x, y]) => project(x, y, 0.797)),
        color,
      );
      pane(-0.052, -0.335, 0.052, -0.245, '#65342a');
      pane(-0.039, -0.324, 0.039, -0.255, '#ffe4a0');
      pane(-0.004, -0.324, 0.004, -0.255, '#ad6940');
    }

    for (const [x, z, w, h, palette] of [
      [-0.68, 0.78, 0.22, 0.20, ['#dd9f48', '#a14f37', '#d5694b']],
      [-0.45, 0.87, 0.19, 0.14, ['#b8414a', '#7c2941', '#eb6b64']],
      [0.68, 0.78, 0.28, 0.23, ['#d8484d', '#8b293b', '#b34c56']],
    ]) {
      if (project(x, -0.97, z).depth < 0) continue;
      box(x, -0.97, z, w, h, w, palette);
      box(x, -0.969, z + w / 2, w * 0.17, h, 0.005, ['#e9bd70', '#c69352']);
      box(x, -0.97 + h, z, w * 0.17, 0.006, w, ['#d9a34e', '#edc275']);
    }

    const starY = centerY - size * 1.065;
    const starSize = Math.max(4, size * 0.118);
    context.fillStyle = '#fff1b7';
    context.shadowColor = '#ffb841';
    context.shadowBlur = starSize * 1.35;
    context.beginPath();
    for (let i = 0; i < 16; i += 1) {
      const direction = i * Math.PI / 8 - Math.PI / 2;
      const arm = i % 2 ? 0.27 : i % 4 ? 0.59 : 1;
      context.lineTo(centerX + Math.cos(direction) * starSize * arm, starY + Math.sin(direction) * starSize * arm);
    }
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
  }

  function animate(time) {
    const dt = lastTime ? Math.min(time - lastTime, 60) : 16;
    lastTime = time;
    const difference = targetScale - currentScale;
    if (difference !== 0) {
      currentScale = Math.abs(difference) < 0.001
        ? targetScale
        : currentScale + difference * (1 - Math.exp(-dt / 85));
      dirty = true;
    }
    if (width && height && time - lastPaint >= 30 && (dirty || !reducedMotion.matches)) {
      draw(reducedMotion.matches ? 0.29 : 0.29 + time * 0.00020, reducedMotion.matches ? 0 : time);
      lastPaint = time;
      dirty = false;
    }
    requestAnimationFrame(animate);
  }

  reducedMotion.addEventListener('change', () => { dirty = true; });
  new ResizeObserver(resize).observe(canvas);
  resize();
  requestAnimationFrame(animate);
}

const context = canvas.getContext('2d');
if (context) {
  startScene(context);
} else {
  document.getElementById('sceneError').hidden = false;
}

function setStatus(message) {
  if (statusText.textContent !== message) statusText.textContent = message;
}

function loadHands() {
  if (!handsScript) {
    handsScript = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('MediaPipe Hands could not be loaded'));
      };
      const timeout = setTimeout(fail, 12000);
      script.onload = () => {
        clearTimeout(timeout);
        if (typeof window.Hands === 'function') resolve(window.Hands);
        else fail();
      };
      script.onerror = fail;
      script.src = handsAssets + 'hands.js';
      document.head.append(script);
    }).catch((error) => {
      handsScript = null;
      throw error;
    });
  }
  return handsScript;
}

function withDeadline(operation, timeoutMs = 15000) {
  let timeout;
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error('Camera or hand model timed out')), timeoutMs);
  });
  return Promise.race([operation, deadline]).finally(() => clearTimeout(timeout));
}

function trackHand(session, landmarks) {
  const now = performance.now();
  const aspect = video.videoWidth / video.videoHeight;
  const distance = (first, second) => Math.hypot((first.x - second.x) * aspect, first.y - second.y);
  const palm = landmarks && (distance(landmarks[0], landmarks[9]) + distance(landmarks[5], landmarks[17])) / 2;
  if (!(palm > 0.025)) {
    if (now - session.lastHand > trackingGraceMs) {
      session.anchor = null;
      setStatus('摄像头已开启。请把一只手伸进画面。');
    }
    return;
  }

  if (now - session.lastHand > trackingGraceMs) session.anchor = null;
  session.lastHand = now;
  const ratio = distance(landmarks[4], landmarks[8]) / palm;
  if (!session.anchor) {
    session.anchor = { ratio, scale: targetScale };
    session.filteredRatio = ratio;
  }
  session.filteredRatio += (ratio - session.filteredRatio) * 0.4;
  if (Math.abs(session.filteredRatio - session.anchor.ratio) > 0.025) {
    setScale(session.anchor.scale + (session.filteredRatio - session.anchor.ratio) * 1.3);
  } else {
    setScale(session.anchor.scale);
  }
  setStatus('已识别手势。也可随时用手动控件调整。');
}

function stopCamera(message = '摄像头已关闭。可以手动缩放。') {
  const session = cameraSession;
  if (!session) return;

  cameraSession = null;
  cancelAnimationFrame(session.frame);
  session.stream?.getTracks().forEach((track) => track.stop());
  video.pause();
  video.srcObject = null;
  video.hidden = true;
  cameraToggle.textContent = '开启摄像头';
  setStatus(message);

  if (session.hands) {
    const close = () => Promise.resolve().then(() => session.hands.close()).catch(() => {});
    if (session.pending) session.pending.then(close, close);
    else close();
  }
}

async function runTracking(session) {
  const schedule = () => {
    if (cameraSession === session) session.frame = requestAnimationFrame(() => runTracking(session));
  };
  if (cameraSession !== session) return;
  const now = performance.now();
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.currentTime === session.videoTime || now - session.lastFrame < 1000 / 24) {
    schedule();
    return;
  }
  session.videoTime = video.currentTime;
  session.lastFrame = now;

  try {
    session.pending = session.hands.send({ image: video });
    // The first send also downloads and compiles the WASM model (several MB),
    // which can take well over 15 s on a slow phone connection.
    await withDeadline(session.pending, session.warm ? 15000 : 60000);
    session.warm = true;
    session.pending = null;
    schedule();
  } catch {
    if (cameraSession === session) {
      stopCamera('手势识别中断。可手动缩放，或重新开启摄像头。');
    }
  }
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus('当前页面无法访问摄像头。请使用 HTTPS 或本机预览，也可手动缩放。');
    return;
  }

  const session = { lastHand: -Infinity, lastFrame: -Infinity, frame: 0 };
  cameraSession = session;
  cameraToggle.textContent = '取消开启';
  setStatus('请在浏览器中允许使用摄像头。');

  let stage = 'permission';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: { ideal: 'user' } },
    });
    if (cameraSession !== session) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    session.stream = stream;
    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (cameraSession === session) stopCamera('摄像头连接已中断，可以重新开启。');
      }, { once: true });
    }

    stage = 'preview';
    video.srcObject = stream;
    video.hidden = false;
    await withDeadline(video.play());
    if (cameraSession !== session) return;
    cameraToggle.textContent = '关闭摄像头';
    setStatus('摄像头已开启，正在加载手势识别…');

    stage = 'tracking';
    const Hands = await loadHands();
    if (cameraSession !== session) return;
    session.hands = new Hands({ locateFile: (file) => handsAssets + file });
    session.hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 0,
      minDetectionConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });
    session.hands.onResults((results) => {
      if (cameraSession === session && !drag) trackHand(session, results.multiHandLandmarks?.[0]);
    });
    runTracking(session);
  } catch (error) {
    if (cameraSession !== session) return;
    const permissionMessage = {
      NotAllowedError: '摄像头权限未获准。可手动缩放，或授权后重试。',
      NotFoundError: '找不到摄像头。可以手动缩放。',
      NotReadableError: '摄像头可能正被其他应用占用。关闭占用后可重试。',
    };
    const message = {
      permission: permissionMessage[error.name] || '无法打开摄像头。可以手动缩放。',
      preview: '摄像头画面无法播放。可手动缩放，或重新开启摄像头。',
      tracking: '手势识别加载失败。可手动缩放，或重新开启摄像头。',
    };
    stopCamera(message[stage]);
  }
}

cameraToggle.addEventListener('click', () => {
  if (cameraSession) stopCamera();
  else startCamera();
});
window.addEventListener('pagehide', () => stopCamera());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopCamera();
});
