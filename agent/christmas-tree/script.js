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

function makeParticles() {
  const groups = Array.from({ length: 5 }, () => []);
  for (let layer = 0; layer < 56; layer += 1) {
    const height = layer / 55;
    const radius = 0.89 * (1 - height) + 0.025;
    const count = Math.floor(14 + radius * 82);
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      const color = r > radius * 0.8 && Math.random() < 0.075 ? 3 : Math.floor(Math.random() * 3);
      groups[color].push([Math.cos(angle) * r, height * 1.76 - 0.78, Math.sin(angle) * r, Math.random()]);
    }
  }
  for (let i = 0; i < 140; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * 0.105;
    groups[4].push([Math.cos(angle) * r, Math.random() * 0.31 - 1.02, Math.sin(angle) * r, Math.random()]);
  }
  return groups;
}

function startScene(context) {
  const colors = ['#368568', '#63d5a0', '#b1f8c8', '#ffdb85', '#b9895d'];
  const particles = makeParticles();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let currentScale = 1;
  let lastTime = 0;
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

  function draw(angle) {
    const centerX = width / 2;
    const centerY = (height - 28) / 2;
    const radius = Math.min(width * 0.265, (height - 32) * 0.213) * currentScale;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';

    for (let group = 0; group < particles.length; group += 1) {
      context.fillStyle = colors[group];
      context.globalAlpha = group === 3 ? 0.83 : 0.67;
      context.beginPath();
      for (const [x, y, z, seed] of particles[group]) {
        const depth = x * sin + z * cos;
        const perspective = 3.9 / (3.9 - depth);
        const px = centerX + (x * cos - z * sin) * radius * perspective;
        const py = centerY - (y + depth * 0.20) * radius * perspective;
        const size = Math.max(0.65, radius * (0.005 + seed * 0.005) * perspective) * (group === 3 ? 1.6 : 1);
        context.moveTo(px + size, py);
        context.arc(px, py, size, 0, Math.PI * 2);
      }
      context.fill();
    }

    const starY = centerY - radius * 1.10;
    const starSize = Math.max(4, radius * 0.097);
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
    context.fillStyle = '#ffdf8c';
    context.shadowColor = '#ffd169';
    context.shadowBlur = starSize * 1.4;
    context.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const point = i * Math.PI / 5 - Math.PI / 2;
      const size = i % 2 ? starSize * 0.46 : starSize;
      context.lineTo(centerX + Math.cos(point) * size, starY + Math.sin(point) * size);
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
    if (width && height && (dirty || !reducedMotion.matches)) {
      draw(reducedMotion.matches ? 0 : time * 0.00022);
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
    await withDeadline(session.pending);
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
