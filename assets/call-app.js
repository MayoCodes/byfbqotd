import {
  validRoomId, newRoomId, roomFromLocation, callLink, cleanName,
  toPoint, makeStroke, sortStrokes, COLORS, WIDTHS
} from './call-model.js';
import {
  joinCall, watchMembers, heartbeat, leaveCall, watchSignals,
  sendSignal, watchStrokes, addStroke, deleteStrokes
} from './call-store.js';
import { createMesh } from './call-media.js';

const root = document.getElementById('call-root');
let room = roomFromLocation();
let name = localStorage.getItem('friprep-call-name') || '';
if (!room) {
  room = newRoomId();
  history.replaceState(null, '', '#r=' + room);
}
const shareLink = callLink(room);

root.innerHTML = `
<div class="call-gate" id="call-gate">
  <div class="call-gate-card">
    <p class="account-eyebrow">FRIPREP STUDY CALL</p>
    <h1>Join this study call</h1>
    <p class="call-gate-note">Send this link to anyone who should join:</p>
    <div class="call-link-row"><input id="call-link" readonly value="${shareLink}"><button id="call-copy" class="call-btn ghost" type="button">Copy link</button></div>
    <form id="call-form">
      <label class="account-field"><span>Your name</span><input id="call-name" maxlength="40" placeholder="e.g. Rayan" autocomplete="name" required value="${name.replace(/"/g, '&quot;')}"></label>
      <button class="account-primary" type="submit" id="call-join">Join call</button>
    </form>
    <p class="call-gate-help">Voice, screen sharing and the shared whiteboard run directly between browsers. Nothing is recorded.</p>
    <p class="account-error" id="call-gate-error" role="alert" hidden></p>
  </div>
</div>
<div class="call-layout" id="call-layout" hidden>
  <section class="call-stage">
    <div class="call-bar">
      <div class="call-bar-left"><strong>Study call</strong><span class="call-status" id="call-status">Connecting…</span></div>
      <div class="call-bar-right">
        <button type="button" id="call-share" class="call-btn">Share my screen</button>
        <button type="button" id="call-mic" class="call-btn">Microphone off</button>
        <button type="button" id="call-link-btn" class="call-btn ghost">Copy link</button>
        <button type="button" id="call-leave" class="call-btn danger">Leave</button>
      </div>
    </div>
    <div class="call-videos" id="call-videos"><p class="call-hint" id="call-hint">Nobody else is here yet. Share the link, or share your screen.</p></div>
    <div class="call-people" id="call-people"></div>
  </section>
  <aside class="call-board">
    <div class="call-board-bar">
      <span class="call-board-title">Shared whiteboard</span>
      <div class="call-board-tools">
        <button type="button" class="board-tool is-on" data-tool="pen">Pen</button>
        <button type="button" class="board-tool" data-tool="erase">Eraser</button>
        <span class="board-colors" id="board-colors"></span>
        <button type="button" class="board-tool" id="board-undo">Undo</button>
        <button type="button" class="board-tool" id="board-clear">Clear</button>
      </div>
    </div>
    <canvas id="board" aria-label="Shared whiteboard"></canvas>
    <p class="call-board-note" id="board-note">Everyone in the call draws on this board at the same time.</p>
  </aside>
</div>`;

const gate = document.getElementById('call-gate');
const gateError = document.getElementById('call-gate-error');
const layout = document.getElementById('call-layout');
const videos = document.getElementById('call-videos');
const hint = document.getElementById('call-hint');
const status = document.getElementById('call-status');
const people = document.getElementById('call-people');
const canvas = document.getElementById('board');
const boardNote = document.getElementById('board-note');
const ctx = canvas.getContext('2d');

let uid = '', mesh = null, screenStream = null, micStream = null;
let strokes = [], current = null, tool = 'pen', color = COLORS[0], width = WIDTHS[1];
let heartbeatTimer = null, unsubs = [];
const tiles = new Map();
const memberNames = new Map();

/* ---------- whiteboard ---------- */

document.getElementById('board-colors').innerHTML = COLORS
  .map((value, index) => `<button type="button" class="board-color${index === 0 ? ' is-on' : ''}" data-color="${value}" style="--swatch:${value}" aria-label="Colour ${index + 1}"></button>`)
  .join('');

function sizeBoard() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(rect.width * ratio));
  canvas.height = Math.max(1, Math.round(rect.height * ratio));
  paint();
}

function paintStroke(stroke) {
  const scaleX = canvas.width / 10000, scaleY = canvas.height / 10000;
  const points = stroke.points || [];
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.strokeStyle = stroke.tool === 'erase' ? '#fffdf9' : stroke.color;
  ctx.lineWidth = Math.max(1, stroke.width * (canvas.width / 900));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.moveTo(points[0] * scaleX, points[1] * scaleY);
  for (let index = 2; index < points.length; index += 2) ctx.lineTo(points[index] * scaleX, points[index + 1] * scaleY);
  ctx.stroke();
}

function paint() {
  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  sortStrokes(strokes).forEach(paintStroke);
  if (current && current.points.length >= 2) paintStroke(current);
}

function localPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return toPoint(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
}

canvas.addEventListener('pointerdown', event => {
  try { canvas.setPointerCapture(event.pointerId); } catch { }
  current = { tool, color, width, points: [...localPoint(event)] };
  paint();
});
canvas.addEventListener('pointermove', event => {
  if (!current) return;
  const point = localPoint(event);
  const points = current.points, lastX = points[points.length - 2], lastY = points[points.length - 1];
  if (Math.abs(point[0] - lastX) + Math.abs(point[1] - lastY) < 4) return;
  current.points.push(point[0], point[1]);
  paint();
});
function finishStroke() {
  if (!current) return;
  const finished = current;
  current = null;
  if (finished.points.length >= 4 && uid) addStroke(room, uid, makeStroke(finished)).catch(error => {
    boardNote.textContent = 'The board could not save that stroke (' + (error?.code || error?.message || 'unknown error') + '). Check your connection.';
  });
  paint();
}
canvas.addEventListener('pointerup', finishStroke);
canvas.addEventListener('pointercancel', finishStroke);
window.addEventListener('resize', sizeBoard);

document.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => {
  tool = button.dataset.tool;
  document.querySelectorAll('[data-tool]').forEach(other => other.classList.toggle('is-on', other === button));
}));
document.querySelectorAll('[data-color]').forEach(button => button.addEventListener('click', () => {
  color = button.dataset.color;
  tool = 'pen';
  document.querySelectorAll('[data-color]').forEach(other => other.classList.toggle('is-on', other === button));
  document.querySelectorAll('[data-tool]').forEach(other => other.classList.toggle('is-on', other.dataset.tool === 'pen'));
}));

document.getElementById('board-undo').addEventListener('click', async () => {
  const mine = sortStrokes(strokes).filter(stroke => stroke.by === uid);
  if (!mine.length) return;
  await deleteStrokes(room, [mine[mine.length - 1].id]).catch(() => { });
});

document.getElementById('board-clear').addEventListener('click', async () => {
  if (!strokes.length || !confirm('Clear the whiteboard for everyone?')) return;
  await deleteStrokes(room, strokes.map(stroke => stroke.id)).catch(() => { });
});

/* ---------- videos ---------- */

function tile(id, label) {
  if (tiles.has(id)) { tiles.get(id).label.textContent = label; return tiles.get(id); }
  const wrapper = document.createElement('div');
  wrapper.className = 'call-tile';
  const video = document.createElement('video');
  video.autoplay = true;
  video.playsInline = true;
  video.muted = id === 'self';
  const caption = document.createElement('span');
  caption.className = 'call-tile-label';
  caption.textContent = label;
  wrapper.append(video, caption);
  videos.append(wrapper);
  const entry = { wrapper, video, label: caption, audio: null };
  tiles.set(id, entry);
  return entry;
}

function dropTile(id) {
  const entry = tiles.get(id);
  if (!entry) return;
  entry.video.srcObject = null;
  entry.wrapper.remove();
  tiles.delete(id);
  if (![...tiles.keys()].some(key => key !== 'self')) hint.hidden = false;
}

function showStream(id, label, stream) {
  const entry = tile(id, label);
  if (entry.video.srcObject !== stream) entry.video.srcObject = stream;
  if (id !== 'self' && !entry.audio) {
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.srcObject = stream;
    audio.hidden = true;
    videos.append(audio);
    entry.audio = audio;
  }
  entry.video.play?.().catch(() => { });
  hint.hidden = true;
}

/* ---------- call ---------- */

function setStatus(text) { status.textContent = text; }

function describing(state) {
  if (state === 'connected') return 'connected';
  if (state === 'failed' || state === 'disconnected') return 'reconnecting…';
  return 'connecting…';
}

function renderPeople(members) {
  const fresh = members.filter(member => Date.now() - member.seenAtMs < 90000);
  people.textContent = fresh.length
    ? fresh.map(member => member.id === uid ? `${member.name} (you)` : member.name).join(' · ')
    : '';
}

function startPeer(peerId) {
  if (peerId === uid || !mesh) return;
  mesh.ensure(peerId);
  if (uid < peerId) mesh.offer(peerId).catch(error => console.warn('Call offer failed', error));
}

async function connect() {
  uid = await joinCall(room, name);
  mesh = createMesh({
    send: (to, kind, payload) => sendSignal(room, uid, to, kind, payload).catch(() => { }),
    onStream: (peerId, stream) => showStream(peerId, memberNames.get(peerId) || 'Guest', stream),
    onState: (peerId, state) => {
      if (state === 'connected') setStatus('In call');
      if (state === 'failed') {
        setStatus('Direct connection failed — retrying…');
        // Only the offering side restarts, so the two peers never collide.
        setTimeout(() => { if (uid < peerId) mesh.reoffer(peerId).catch(() => { }); }, 3000);
      }
    },
    onClose: peerId => dropTile(peerId)
  });
  unsubs.push(watchSignals(room, uid, (from, kind, payload) => { mesh.signal(from, kind, payload).catch(error => console.warn('Call signal failed', error)); }));
  unsubs.push(watchMembers(room, members => {
    const fresh = members.filter(member => Date.now() - member.seenAtMs < 90000);
    memberNames.clear();
    fresh.forEach(member => memberNames.set(member.id, member.name));
    renderPeople(members);
    fresh.filter(member => member.id !== uid).forEach(member => startPeer(member.id));
    [...tiles.keys()].filter(id => id !== 'self').forEach(id => {
      if (!fresh.some(member => member.id === id)) dropTile(id);
    });
  }));
  unsubs.push(watchStrokes(room, list => { strokes = list; paint(); }));
  heartbeatTimer = setInterval(() => heartbeat(room, uid, name), 20000);
}

/* ---------- controls ---------- */

document.getElementById('call-link').addEventListener('focus', event => event.target.select());
document.getElementById('call-copy').addEventListener('click', copyLink);
document.getElementById('call-link-btn').addEventListener('click', copyLink);
async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareLink);
    document.getElementById('call-copy').textContent = 'Copied';
    setTimeout(() => { document.getElementById('call-copy').textContent = 'Copy link'; }, 1600);
  } catch { window.prompt('Copy this link', shareLink); }
}

document.getElementById('call-form').addEventListener('submit', async event => {
  event.preventDefault();
  const value = cleanName(document.getElementById('call-name').value);
  if (!value) return;
  name = value;
  localStorage.setItem('friprep-call-name', name);
  const button = document.getElementById('call-join');
  button.disabled = true;
  button.textContent = 'Joining…';
  gateError.hidden = true;
  try {
    await connect();
    gate.hidden = true;
    layout.hidden = false;
    sizeBoard();
    setStatus('In call');
  } catch (error) {
    gateError.hidden = false;
    gateError.textContent = error.message || 'The call could not start.';
    button.disabled = false;
    button.textContent = 'Join call';
  }
});

const shareButton = document.getElementById('call-share');
shareButton.addEventListener('click', async () => {
  if (screenStream) { stopScreen(); return; }
  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
  } catch (error) {
    if (error.name !== 'NotAllowedError') setStatus('Screen sharing is not available here.');
    return;
  }
  const track = screenStream.getVideoTracks()[0];
  track.addEventListener('ended', stopScreen);
  mesh?.setScreen(track);
  showStream('self', name + ' (your screen)', screenStream);
  shareButton.textContent = 'Stop sharing';
  shareButton.classList.add('is-on');
});

function stopScreen() {
  screenStream?.getTracks().forEach(track => track.stop());
  screenStream = null;
  mesh?.setScreen(null);
  dropTile('self');
  shareButton.textContent = 'Share my screen';
  shareButton.classList.remove('is-on');
}

const micButton = document.getElementById('call-mic');
micButton.addEventListener('click', async () => {
  if (micStream) {
    micStream.getTracks().forEach(track => track.stop());
    micStream = null;
    mesh?.setMic(null);
    micButton.textContent = 'Microphone off';
    micButton.classList.remove('is-on');
    return;
  }
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch { setStatus('Microphone blocked. Allow it in your browser settings.'); return; }
  mesh?.setMic(micStream.getAudioTracks()[0]);
  micButton.textContent = 'Microphone on';
  micButton.classList.add('is-on');
});

document.getElementById('call-leave').addEventListener('click', async () => {
  clearInterval(heartbeatTimer);
  unsubs.forEach(unsubscribe => { try { unsubscribe(); } catch { } });
  stopScreen();
  micStream?.getTracks().forEach(track => track.stop());
  mesh?.closeAll();
  await leaveCall(room, uid).catch(() => { });
  location.href = '/dashboard';
});

window.addEventListener('pagehide', () => { if (uid) leaveCall(room, uid); });

sizeBoard();
if (validRoomId(room)) document.getElementById('call-link').value = shareLink;
