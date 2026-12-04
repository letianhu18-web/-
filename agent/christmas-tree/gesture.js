// 摄像头 + MediaPipe Hands 手势识别
// 识别四种状态：fist（握拳）、open（张开手掌）、pinch（拇指食指捏合）、none

const HANDS_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/';
const FRAME_INTERVAL = 1000 / 24;

let handsScript = null;

function loadHands() {
  if (!handsScript) {
    handsScript = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('MediaPipe Hands could not be loaded'));
      };
      const timeout = setTimeout(fail, 15000);
      script.onload = () => {
        clearTimeout(timeout);
        if (typeof window.Hands === 'function') resolve(window.Hands);
        else fail();
      };
      script.onerror = fail;
      script.src = HANDS_CDN + 'hands.js';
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

// 手指：[指尖, 掌指关节]
const FINGERS = [[8, 5], [12, 9], [16, 13], [20, 17]];
const EXTENDED = [1.6, 1.6, 1.55, 1.45];
const CURLED = 1.3;
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export function classifyHand(landmarks, aspect) {
  const dist = (a, b) => Math.hypot((landmarks[a].x - landmarks[b].x) * aspect, landmarks[a].y - landmarks[b].y);
  const palm = (dist(0, 9) + dist(5, 17)) / 2;
  if (!(palm > 0.02)) return null;

  const ratios = FINGERS.map(([tip, base]) => dist(0, tip) / Math.max(1e-4, dist(0, base)));
  const extended = ratios.map((ratio, i) => ratio > EXTENDED[i]);
  const curledCount = ratios.filter((ratio) => ratio < CURLED).length;
  const pinchGap = dist(4, 8) / palm;
  const othersOut = extended.slice(1).filter(Boolean).length;

  let gesture = 'none';
  if (pinchGap < 0.32 && othersOut >= 2) gesture = 'pinch';
  else if (curledCount === 4 || (curledCount === 3 && !extended.some(Boolean))) gesture = 'fist';
  else if (extended.every(Boolean) && pinchGap > 0.5) gesture = 'open';

  // 画面已镜像，x 取 1 - x 与用户看到的方向一致
  return { gesture, x: 1 - landmarks[9].x, y: landmarks[9].y };
}

export class HandTracker {
  constructor({ video, overlay, onStatus, onHand, onStop }) {
    this.video = video;
    this.overlay = overlay;
    this.onStatus = onStatus;
    this.onHand = onHand;
    this.onStop = onStop;
    this.session = null;
  }

  get active() {
    return Boolean(this.session);
  }

  async start() {
    if (this.session) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onStatus('当前页面无法访问摄像头，请使用 HTTPS 打开，也可以用按钮和键盘操作。');
      return;
    }

    const session = { lastFrame: -Infinity, videoTime: -1, frame: 0 };
    this.session = session;
    this.onStatus('请在浏览器中允许使用摄像头。');

    let stage = 'permission';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: { ideal: 'user' } },
      });
      if (this.session !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      session.stream = stream;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (this.session === session) this.stop('摄像头连接已中断，可以重新开启。');
        }, { once: true });
      }

      stage = 'preview';
      this.video.srcObject = stream;
      await withDeadline(this.video.play());
      if (this.session !== session) return;
      this.onStatus('摄像头已开启，正在加载手势识别…');

      stage = 'tracking';
      const Hands = await loadHands();
      if (this.session !== session) return;
      session.hands = new Hands({ locateFile: (file) => HANDS_CDN + file });
      session.hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 0,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.55,
      });
      session.hands.onResults((results) => {
        if (this.session !== session) return;
        const landmarks = results.multiHandLandmarks?.[0];
        this.drawLandmarks(landmarks);
        const aspect = this.video.videoWidth / this.video.videoHeight || 4 / 3;
        this.onHand(landmarks ? classifyHand(landmarks, aspect) : null);
      });
      this.onStatus('手势识别已就绪：握拳聚合，张开手掌散开，捏合抓取照片。');
      this.loop(session);
    } catch (error) {
      if (this.session !== session) return;
      const permissionMessage = {
        NotAllowedError: '摄像头权限未获准。可以用按钮操作，或授权后重试。',
        NotFoundError: '找不到摄像头。可以用按钮和键盘操作。',
        NotReadableError: '摄像头可能正被其他应用占用，关闭后可重试。',
      };
      const message = {
        permission: permissionMessage[error.name] || '无法打开摄像头。可以用按钮和键盘操作。',
        preview: '摄像头画面无法播放，可以重新开启摄像头。',
        tracking: '手势识别加载失败（需要能访问 jsDelivr）。可以用按钮操作，或稍后重试。',
      };
      this.stop(message[stage]);
    }
  }

  async loop(session) {
    const schedule = () => {
      if (this.session === session) session.frame = requestAnimationFrame(() => this.loop(session));
    };
    if (this.session !== session) return;
    const now = performance.now();
    if (this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
        this.video.currentTime === session.videoTime || now - session.lastFrame < FRAME_INTERVAL) {
      schedule();
      return;
    }
    session.videoTime = this.video.currentTime;
    session.lastFrame = now;
    try {
      session.pending = session.hands.send({ image: this.video });
      await withDeadline(session.pending);
      session.pending = null;
      schedule();
    } catch {
      if (this.session === session) this.stop('手势识别中断，可以重新开启摄像头。');
    }
  }

  drawLandmarks(landmarks) {
    const canvas = this.overlay;
    const width = this.video.videoWidth || 640;
    const height = this.video.videoHeight || 480;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const paint = canvas.getContext('2d');
    paint.clearRect(0, 0, width, height);
    if (!landmarks) return;
    paint.strokeStyle = 'rgba(255, 214, 120, 0.85)';
    paint.lineWidth = Math.max(2, width / 220);
    paint.beginPath();
    for (const [a, b] of BONES) {
      paint.moveTo(landmarks[a].x * width, landmarks[a].y * height);
      paint.lineTo(landmarks[b].x * width, landmarks[b].y * height);
    }
    paint.stroke();
    paint.fillStyle = '#fff3c4';
    for (const point of landmarks) {
      paint.beginPath();
      paint.arc(point.x * width, point.y * height, Math.max(2.5, width / 160), 0, Math.PI * 2);
      paint.fill();
    }
  }

  stop(message = '摄像头已关闭。可以用按钮和键盘操作。') {
    const session = this.session;
    if (!session) return;
    this.session = null;
    cancelAnimationFrame(session.frame);
    session.stream?.getTracks().forEach((track) => track.stop());
    this.video.pause();
    this.video.srcObject = null;
    this.overlay.getContext('2d').clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (session.hands) {
      const close = () => Promise.resolve().then(() => session.hands.close()).catch(() => {});
      if (session.pending) session.pending.then(close, close);
      else close();
    }
    this.onStop(message);
  }
}
