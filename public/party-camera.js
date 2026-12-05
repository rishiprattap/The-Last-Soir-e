const canvas = document.querySelector('canvas');
const stillContext = canvas.getContext('2d', {willReadFrequently: true});
const statusLine = document.querySelector('#status');
let photo, film = 'Original', frame = 'Instant print', loadId = 0;

let detector, loadingDetector, liveEyes, stillEyes;
let lastScan = -Infinity;
const trackingHint = document.querySelector('.glasses-hint');

async function prepareTracking() {
  if (!loadingDetector) {
    trackingHint.textContent = ' · Loading face tracking…';
    loadingDetector = (async () => {
      const {FilesetResolver, FaceLandmarker} = await import('/face-tracking/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks('/face-tracking/wasm');
      detector = await FaceLandmarker.createFromOptions(files, {
        baseOptions: {modelAssetPath:'/face-tracking/face_landmarker.task'},
        runningMode:'IMAGE', numFaces:1
      });
    })().catch(() => {
      loadingDetector = null;
      trackingHint.textContent = ' · Tracking unavailable. Tap DPS glasses to retry.';
    });
  }
  await loadingDetector;
  if (detector && film === 'DPS glasses' && !finder.open) render();
}

function findEyes(source) {
  if (!detector) return null;
  try {
    const points = detector.detect(source).faceLandmarks[0];
    trackingHint.textContent = points ? ' · Tracking face' : ' · Look toward the camera';
    if (!points) return null;
    const center = (a,b) => ({x:(points[a].x+points[b].x)/2, y:(points[a].y+points[b].y)/2});
    return [center(33,133), center(362,263)];
  } catch {
    trackingHint.textContent = ' · Face tracking unavailable';
    return null;
  }
}
const colorLooks = {
  'Mint film': [0.84, 13, 1.06, 12, 0.96, 9],
  'Blue hour': [0.83, 4, 0.93, 7, 1.16, 18],
  'Peach glow': [1.09, 17, 0.94, 13, 0.87, 15],
  'Faded film': [0.78, 32, 0.77, 30, 0.71, 36],
};
function choices(id, values, selected, select) {
  const group = document.getElementById(id);
  for (const value of values) {
    const button = document.createElement('button');
    button.textContent = value;
    if (id === 'filters') button.dataset.lens = value.split(' ')[0].toLowerCase();
    button.setAttribute('aria-pressed', String(value === selected));
    button.onclick = () => {
      for (const item of group.children) item.setAttribute('aria-pressed', String(item === button));
      select(value);
      if (finder.open) drawLive(); else render();
    };
    group.append(button);
  }
}
choices('filters', ['Original','DPS glasses','Disco pink','Amber flash','Silver grain', ...Object.keys(colorLooks)], film, value => {
  film = value;
  if (film === 'DPS glasses') { lastScan = -Infinity; void prepareTracking(); }
  document.body.classList.toggle('wearing-glasses', value === 'DPS glasses');
});
choices('frames', ['Instant print','Film strip','Star party','None'], frame, value => frame = value);

function render() {
  if (photo && film === 'DPS glasses' && detector && stillEyes === undefined) stillEyes = findEyes(photo);
  if (photo) drawFrame(stillContext, photo, photo.width, photo.height);
}

function drawFrame(ctx, source, sourceWidth, sourceHeight) {
  const w = 900, h = 1080;
  const ratio = ctx.canvas.width / w;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const instant = frame === 'Instant print';
  const x = instant ? 32 : 0, y = instant ? 32 : 0;
  const pw = w - 2*x, ph = instant ? h - 150 : h;
  ctx.fillStyle = '#fff1da';
  ctx.fillRect(0,0,w,h);
  const scale = Math.max(pw/sourceWidth, ph/sourceHeight);
  const sw = pw/scale, sh = ph/scale;
  ctx.drawImage(source,(sourceWidth-sw)/2,(sourceHeight-sh)/2,sw,sh,x,y,pw,ph);
  if (film !== 'Original' && film !== 'DPS glasses') {
    const tint = colorLooks[film];
    const pixels = ctx.getImageData(x*ratio,y*ratio,pw*ratio,ph*ratio);
    const d = pixels.data;
    for (let i=0; i<d.length; i+=4) {
      const r=d[i], g=d[i+1], b=d[i+2];
      if (tint) {
        d[i] = r*tint[0]+tint[1]; d[i+1] = g*tint[2]+tint[3]; d[i+2] = b*tint[4]+tint[5];
      } else if (film === 'Silver grain') {
        const gray = .299*r + .587*g + .114*b + ((Math.imul(i >>> 2, 2654435761) >>> 24)/12 - 10);
        d[i]=d[i+1]=d[i+2]=gray;
      } else if (film === 'Disco pink') {
        d[i]=r*1.12+20; d[i+1]=g*.82; d[i+2]=b*1.12+14;
      } else {
        d[i]=r*1.08+18; d[i+1]=g*.99+8; d[i+2]=b*.8+6;
      }
    }
    ctx.putImageData(pixels,x*ratio,y*ratio);
  }
  if (film === 'DPS glasses') {
    const eyes = source === video ? liveEyes : stillEyes;
    if (eyes) {
      const [left,right] = eyes.map(point => ({
        x:x + (point.x*sourceWidth - (sourceWidth-sw)/2)*scale,
        y:y + (point.y*sourceHeight - (sourceHeight-sh)/2)*scale
      })).sort((a,b) => a.x-b.x);
      const dx = right.x-left.x, dy = right.y-left.y;
      ctx.save();
      ctx.beginPath(); ctx.rect(x,y,pw,ph); ctx.clip();
      ctx.translate((left.x+right.x)/2,(left.y+right.y)/2);
      ctx.rotate(Math.atan2(dy,dx));
      const size = Math.hypot(dx,dy)/192;
      ctx.scale(size,size);
      drawGlasses(ctx);
      ctx.restore();
    }
  }
  if (instant) {
    ctx.fillStyle='#392138'; ctx.font='italic 55px Georgia'; ctx.fillText('The Last Soirée',36,h-45);
  } else if (frame === 'Film strip') {
    ctx.fillStyle='#20191b'; ctx.fillRect(0,0,50,h); ctx.fillRect(w-50,0,50,h);
    ctx.fillStyle='#ffe3af';
    for (let top=20;top<h;top+=68) {ctx.fillRect(12,top,25,36);ctx.fillRect(w-37,top,25,36);}
  } else if (frame === 'Star party') {
    for (const [cx,cy,s,color] of [[80,120,58,'#ffd889'],[165,65,27,'#ff9ad9'],[795,875,60,'#ff9ad9'],[825,986,32,'#a8fbe1'],[63,880,32,'#a8fbe1']]) {
      ctx.fillStyle=color;ctx.beginPath();
      for (let i=0;i<8;i++){const a=i*Math.PI/4, r=i%2?s*.23:s;ctx.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);}
      ctx.closePath();ctx.fill();
    }
  }
}
function drawGlasses(ctx) {
  ctx.save();
  const rim = ctx.createLinearGradient(0,-50,0,51);
  rim.addColorStop(0,'#414043');
  rim.addColorStop(.13,'#201f21');
  rim.addColorStop(.7,'#101012');
  rim.addColorStop(1,'#2c2a2c');
  const tint = ctx.createLinearGradient(-35,-46,30,46);
  tint.addColorStop(0,'#272123');
  tint.addColorStop(.55,'#191516');
  tint.addColorStop(1,'#201a1a');

  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.moveTo(-25,-30);
  ctx.quadraticCurveTo(0,-21,25,-30);
  ctx.lineTo(22,-2);
  ctx.quadraticCurveTo(0,-16,-22,-2);
  ctx.closePath();
  ctx.fill();

  for (const [center,label] of [[-96,'DPS'],[96,'26-27']]) {
    ctx.save();
    ctx.translate(center,0);
    // Mirror the silhouette so both inner corners slope toward the bridge.
    ctx.save();
    ctx.scale(center < 0 ? 1 : -1,1);
    ctx.beginPath();
    ctx.moveTo(-90,-32);
    ctx.bezierCurveTo(-87,-51,43,-54,73,-39);
    ctx.bezierCurveTo(91,-32,91,-16,85,7);
    ctx.bezierCurveTo(77,42,66,51,39,52);
    ctx.bezierCurveTo(-9,55,-65,51,-78,41);
    ctx.bezierCurveTo(-91,32,-96,-7,-90,-32);
    ctx.closePath();
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 11;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#f4f1ec';
    ctx.font = '400 34px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label,0,1);
    ctx.restore();
  }
  ctx.restore();
}
const finder = document.getElementById('finder');
const video = document.getElementById('live');
const shutter = document.getElementById('shutter');
const hint = document.getElementById('camera-status');
const preview = document.getElementById('viewfinder');
const previewContext = preview.getContext('2d', {willReadFrequently: true});
const effects = document.getElementById('effects');
const flip = document.getElementById('flip');
let facing = 'environment';
let session = 0;
let animation = 0;
let previousTime = -1;

function drawLive() {
  if (video.readyState < 2 || !video.videoWidth || !finder.open) return;
  const now = performance.now();
  if (film === 'DPS glasses' && detector && now-lastScan >= 65) {
    liveEyes = findEyes(video);
    lastScan = now;
  }
  drawFrame(previewContext, video, video.videoWidth, video.videoHeight);
}

function animatePreview(time) {
  if (!finder.open || !video.srcObject) return;
  if (previousTime < 0 || time - previousTime >= 32) {
    drawLive();
    previousTime = time;
  }
  animation = requestAnimationFrame(animatePreview);
}

function closeCamera() {
  session++;
  cancelAnimationFrame(animation);
  document.getElementById('editor-effects').append(effects);
  previewContext.clearRect(0, 0, 900, 1080);
  render();
  if (video.srcObject) video.srcObject.getTracks().forEach(track => track.stop());
  video.srcObject = null;
  shutter.disabled = true;
  flip.disabled = true;
  if (finder.open) finder.close();
}

async function openCamera(switching = false) {
  const attempt = ++session;
  liveEyes = null;
  lastScan = -Infinity;
  const oldTrack = video.srcObject?.getVideoTracks()[0];
  const settings = oldTrack?.getSettings() ?? {};
  const current = settings.facingMode || facing;
  const target = switching && current === 'environment' ? 'user' : switching ? 'environment' : facing;
  cancelAnimationFrame(animation);
  video.srcObject?.getTracks().forEach(track => track.stop());
  video.srcObject = null;
  shutter.disabled = flip.disabled = true;
  ++loadId;
  document.getElementById('live-effects').append(effects);
  if (!finder.open) finder.showModal();
  document.getElementById('retry').hidden = true;
  hint.textContent = 'Allow camera access to take a photo.';
  try {
    const media = navigator.mediaDevices;
    const acquire = video => media.getUserMedia({audio: false, video});
    let stream;
    let changed = true;
    try {
      stream = await acquire({facingMode: switching ? {exact: target} : {ideal: target}});
    } catch (error) {
      if (!switching || attempt !== session || error.name === 'NotAllowedError') throw error;
      const devices = await media.enumerateDevices();
      if (attempt !== session) return;
      const alternate = devices.find(d => d.kind === 'videoinput' && settings.deviceId && d.deviceId !== settings.deviceId);
      if (alternate) {
        try { stream = await acquire({deviceId: {exact: alternate.deviceId}}); } catch {}
      }
      if (!stream && attempt === session) {
        changed = false;
        stream = await acquire({facingMode: {ideal: current}});
      }
      if (!stream) return;
    }
    if (attempt !== session) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    facing = stream.getVideoTracks()[0].getSettings().facingMode || (changed ? target : current);
    video.srcObject = stream;
    await video.play();
    if (attempt !== session) return;
    previousTime = -1;
    animatePreview(performance.now());
    shutter.disabled = flip.disabled = false;
    hint.textContent = changed ? 'Shutter captures and uploads your photo.' : 'Only one camera available. Shutter captures and uploads.';
    shutter.focus();
  } catch (error) {
    if (attempt !== session) return;
    if (video.srcObject) video.srcObject.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    document.getElementById('retry').hidden = false;
    hint.textContent = error.name === 'NotAllowedError'
      ? 'Camera access is blocked. Allow it in your browser settings, then tap Enable camera.'
      : 'Camera unavailable. Connect a camera or use Choose photo.';
  }
}
flip.onclick = () => openCamera(true);
document.getElementById('shoot').onclick = () => openCamera();
document.getElementById('retry').onclick = () => openCamera();

function editPhoto(image) {
  if (finder.open) closeCamera();
  document.body.classList.remove('camera-first');
  photo = image;
  stillEyes = undefined;
  render();
  document.getElementById('empty').style.display = 'none';
  document.getElementById('save').disabled = false;
  document.getElementById('camera-error').textContent = '';
  statusLine.textContent = 'Choose a look, then save your shot.';
}

shutter.onclick = () => {
  if (!video.videoWidth || !video.videoHeight) return;
  const shot = document.createElement('canvas');
  shot.width = video.videoWidth;
  shot.height = video.videoHeight;
  shot.getContext('2d').drawImage(video, 0, 0);
  closeCamera();
  editPhoto(shot);
  uploadCapture();
};
function leaveFinder() {
  closeCamera();
  if (!photo) window.location.assign('/verify');
}
document.getElementById('close-camera').onclick = leaveFinder;
finder.addEventListener('cancel', event => { event.preventDefault(); leaveFinder(); });
window.addEventListener('pagehide', closeCamera);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && finder.open && video.srcObject) {
    closeCamera();
    if (!photo) document.body.classList.add('camera-first');
  } else if (!document.hidden && !finder.open && !photo) openCamera();
});

const input = document.getElementById('library');
document.getElementById('pick-live').onclick = () => input.click();
document.getElementById('choose').onclick = () => input.click();
input.onchange = async () => {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  const attempt = ++loadId;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (attempt === loadId) editPhoto(image);
  } catch {
    if (attempt === loadId) (finder.open ? hint : statusLine).textContent = 'Could not open that photo. Try a JPEG or PNG.';
  } finally {
    URL.revokeObjectURL(url);
  }
};
document.getElementById('save').onclick=()=>canvas.toBlob(blob=>{
  if (!blob) {statusLine.textContent='Export failed. Please try again.';return;}
  const url=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=url;link.download='Last-Soiree-'+Date.now()+'.jpg';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  statusLine.textContent='Photo exported. You can take another shot.';
},'image/jpeg',.93);
window.addEventListener('pageshow', event => { if (event.persisted && !photo && !finder.open) openCamera(); });
openCamera();

function uploadCapture() {
  const id = crypto.randomUUID();
  const line = document.createElement('p');
  const uploads = document.getElementById('uploads');
  for (const old of uploads.querySelectorAll('[data-complete]')) old.remove();
  uploads.append(line);
  line.textContent = 'Uploading photo…';
  canvas.toBlob(blob => {
    if (!blob) {
      line.textContent = 'Could not prepare this photo for upload.';
      return;
    }
    async function send() {
      line.textContent = 'Uploading photo…';
      try {
        const response = await fetch('/api/party-photos', {
          method: 'POST',
          headers: {'Content-Type': 'image/jpeg', 'X-Photo-Id': id},
          body: blob
        });
        if (!response.ok) throw new Error('Upload failed');
        line.dataset.complete = 'true';
        line.textContent = 'Photo saved to The Last Soirée.';
      } catch {
        line.textContent = 'Photo upload failed. ';
        const retry = document.createElement('button');
        retry.textContent = 'Retry upload';
        retry.onclick = send;
        line.append(retry);
      }
    }
    void send();
  }, 'image/jpeg', .86);
}
