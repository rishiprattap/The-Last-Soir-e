const canvas = document.querySelector('canvas');
const stillContext = canvas.getContext('2d', {willReadFrequently: true});
const statusLine = document.querySelector('#status');
let photo, film = 'Original', frame = 'Instant print', loadId = 0;

let detector, loadingDetector, liveFace, stillFace;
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

function findFace(source) {
  if (!detector) return null;
  try {
    const points = detector.detect(source).faceLandmarks[0];
    trackingHint.textContent = points ? ' · Tracking face' : ' · Look toward the camera';
    if (!points) return null;
    return [33,133,362,263,168,127,356,10,152].map(index => points[index]);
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
  if (photo && film === 'DPS glasses' && detector && stillFace === undefined) stillFace = findFace(photo);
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
    const face = source === video ? liveFace : stillFace;
    if (face) {
      const landmarks = face.map(p => [
        x + (p.x*sourceWidth - (sourceWidth-sw)/2)*scale,
        y + (p.y*sourceHeight - (sourceHeight-sh)/2)*scale,
        p.z*sourceWidth*scale
      ]);
      ctx.save();
      ctx.beginPath(); ctx.rect(x,y,pw,ph); ctx.clip();
      drawGlasses(ctx, landmarks);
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
// Model coordinates use one unit per 1/192 of the nominal pupil distance.
function drawGlasses(ctx, [outerL,innerL,innerR,outerR,bridge,templeL,templeR,brow,chin]) {
  const delta = (a,b) => a.map((v,i) => v-b[i]);
  const mid = (a,b) => a.map((v,i) => (v+b[i])/2);
  const unit = v => v.map(n => n/(Math.hypot(...v) || 1));
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const left = mid(outerL,innerL), right = mid(innerR,outerR);
  const across = unit(delta(right,left));
  const back = unit(cross(across,delta(chin,brow)));
  const down = cross(back,across);
  const pupilWidth = Math.hypot(...delta(right,left));
  if (pupilWidth < 1) return;
  const size = pupilWidth/192;
  const halfWidth = Math.max(174,Math.min(222,Math.hypot(...delta(templeR,templeL))*.51/size));
  const eyeMid = mid(left,right);
  // The nose supports the bridge; pupil height keeps the lens centres over the eyes.
  const origin = [eyeMid[0]*.55+bridge[0]*.45, eyeMid[1]*.8+bridge[1]*.2, bridge[2]];
  function project(x,y,z) {
    return origin.map((v,i) => v + size*(across[i]*x + down[i]*y + back[i]*z));
  }
  function polygon(points,color) {
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath(); ctx.fillStyle=color; ctx.fill();
  }
  const surfaces = [];
  function surface(points,color) {
    surfaces.push({points,color,depth:points.reduce((s,p)=>s+p[2],0)/points.length});
  }
  // The temple pieces extend behind the face. Only the exposed side is visible in profile.
  for (const side of [-1,1]) {
    if (side*across[2] > .08) continue;
    const arm = [[halfWidth-3,-25,20],[halfWidth+6,-24,49],[halfWidth+6,-18,135],
      [halfWidth+2,-4,155],[halfWidth-1,-8,131],[halfWidth-3,-13,48],[halfWidth-3,-12,20]];
    polygon(arm.map(([x,y,z])=>project(side*x,y,z)),'#19181a');
  }
  const lensCenters = [];
  for (const side of [-1,1]) {
    const inner=13, radius=(halfWidth-inner)/2, center=inner+radius;
    // Wrap each lens back at its outer hinge. Build front bevels and solid rim sidewalls.
    const lensPoint=(u,v,z)=>project(side*(center+u*radius),v*49,z+(u+1)*10);
    const contour=(sx,sy,z)=>Array.from({length:48},(_,i)=>{
      const angle=i*Math.PI/24;
      const rounded=n=>Math.sign(n)*Math.pow(Math.abs(n),.52);
      return lensPoint(rounded(Math.cos(angle))*sx, rounded(Math.sin(angle))*sy,z);
    });
    const rear=contour(1,1,12), edge=contour(1,1,1), bevel=contour(.96,.94,-2), inside=contour(.89,.79,0);
    for(let i=0;i<edge.length;i++){
      const k=(i+1)%edge.length;
      surface([rear[i],rear[k],edge[k],edge[i]],'#121214');
      surface([edge[i],edge[k],bevel[k],bevel[i]],i>=24?'#4a484a':'#252426');
      surface([bevel[i],bevel[k],inside[k],inside[i]],'#222124');
    }
    const top=lensPoint(0,-1,0), bottom=lensPoint(0,1,0);
    const glass=ctx.createLinearGradient(top[0],top[1],bottom[0],bottom[1]);
    glass.addColorStop(0,'#322d30');glass.addColorStop(.32,'#211d20');glass.addColorStop(1,'#171517');
    surface(inside,glass);
    lensCenters.push({side,center,radius});
  }
  const bridgeShape=[[-18,-28],[0,-22],[18,-28],[18,-6],[0,-12],[-18,-6]];
  surface(bridgeShape.map(([x,y])=>project(x,y,-1)),'#242326');
  surfaces.sort((a,b)=>b.depth-a.depth);
  for(const item of surfaces) polygon(item.points,item.color);
  for(const {side,center,radius} of lensCenters) {
    const p=project(side*center,0,9), px=project(side*center+1,0,9+side*10/radius), py=project(side*center,1,9);
    ctx.save();
    ctx.transform(px[0]-p[0],px[1]-p[1],py[0]-p[0],py[1]-p[1],p[0],p[1]);
    ctx.fillStyle = '#f4f1ec';
    ctx.font = 'bold 37px "Barlow Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';
    ctx.scale(0.84, 1);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(side<0?'DPS':'26-27',0,1);
    ctx.restore();
  }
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
    liveFace = findFace(video);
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
  liveFace = null;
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
  stillFace = undefined;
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
