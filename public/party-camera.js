const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const statusLine = document.querySelector('#status');
let photo, film = 'Original', frame = 'Instant print', loadId = 0;

function choices(id, values, selected, select) {
  const group = document.getElementById(id);
  for (const value of values) {
    const button = document.createElement('button');
    button.textContent = value;
    button.setAttribute('aria-pressed', String(value === selected));
    button.onclick = () => {
      for (const item of group.children) item.setAttribute('aria-pressed', String(item === button));
      select(value);
      render();
    };
    group.append(button);
  }
}
choices('filters', ['Original','Disco pink','Amber flash','Silver grain'], film, value => film = value);
choices('frames', ['Instant print','Film strip','Star party','None'], frame, value => frame = value);

function render() {
  if (!photo) return;
  const w = canvas.width, h = canvas.height;
  const instant = frame === 'Instant print';
  const x = instant ? 32 : 0, y = instant ? 32 : 0;
  const pw = w - 2*x, ph = instant ? h - 150 : h;
  ctx.fillStyle = '#fff1da';
  ctx.fillRect(0,0,w,h);
  const scale = Math.max(pw/photo.width, ph/photo.height);
  const sw = pw/scale, sh = ph/scale;
  ctx.drawImage(photo,(photo.width-sw)/2,(photo.height-sh)/2,sw,sh,x,y,pw,ph);
  if (film !== 'Original') {
    const pixels = ctx.getImageData(x,y,pw,ph);
    const d = pixels.data;
    for (let i=0; i<d.length; i+=4) {
      const r=d[i], g=d[i+1], b=d[i+2];
      if (film === 'Silver grain') {
        const gray = .299*r + .587*g + .114*b + ((Math.imul(i >>> 2, 2654435761) >>> 24)/12 - 10);
        d[i]=d[i+1]=d[i+2]=gray;
      } else if (film === 'Disco pink') {
        d[i]=r*1.12+20; d[i+1]=g*.82; d[i+2]=b*1.12+14;
      } else {
        d[i]=r*1.08+18; d[i+1]=g*.99+8; d[i+2]=b*.8+6;
      }
    }
    ctx.putImageData(pixels,x,y);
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
const finder = document.getElementById('finder');
const video = document.getElementById('live');
const shutter = document.getElementById('shutter');
const hint = document.getElementById('camera-status');
let session = 0;

function closeCamera() {
  session++;
  if (video.srcObject) video.srcObject.getTracks().forEach(track => track.stop());
  video.srcObject = null;
  shutter.disabled = true;
  if (finder.open) finder.close();
}

document.getElementById('shoot').onclick = async () => {
  const attempt = ++session;
  ++loadId;
  finder.showModal();
  hint.textContent = 'Allow camera access to take a photo.';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: { ideal: 'environment' } }
    });
    if (attempt !== session) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    video.srcObject = stream;
    await video.play();
    if (attempt !== session) return;
    shutter.disabled = false;
    hint.textContent = 'Press the shutter to take your photo.';
    shutter.focus();
  } catch (error) {
    if (attempt !== session) return;
    closeCamera();
    statusLine.textContent = error.name === 'NotAllowedError'
      ? 'Camera access is blocked. Allow it in your browser settings, then tap Take a photo again.'
      : 'Camera unavailable. Connect a camera or use Choose photo.';
    document.getElementById('camera-error').textContent = statusLine.textContent;
  }
};

function editPhoto(image) {
  photo = image;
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
};
document.getElementById('close-camera').onclick = closeCamera;
finder.addEventListener('cancel', event => { event.preventDefault(); closeCamera(); });
window.addEventListener('pagehide', closeCamera);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && finder.open && video.srcObject) closeCamera();
});

const input = document.getElementById('library');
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
    if (attempt === loadId) statusLine.textContent = 'Could not open that photo. Try a JPEG or PNG.';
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