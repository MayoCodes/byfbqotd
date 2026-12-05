// Peer-to-peer mesh: everyone shares one screen track and one microphone track.
// Each connection opens its transceivers up front so sharing later never needs
// a renegotiation round trip.
// Plain STUN first: it is enough whenever both browsers can reach each other.
// /api/turn adds a relay when the deployment has TURN credentials configured,
// which is what gets strict school and campus networks connected.
export const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

export async function loadIceServers(fetchImpl = globalThis.fetch) {
  try {
    const response = await fetchImpl('/api/turn', { headers: { accept: 'application/json' } });
    if (!response.ok) return { servers: ICE_SERVERS, relay: false };
    const data = await response.json();
    if (!Array.isArray(data.iceServers) || !data.iceServers.length) return { servers: ICE_SERVERS, relay: false };
    return { servers: data.iceServers, relay: data.relay === true };
  } catch {
    return { servers: ICE_SERVERS, relay: false };
  }
}

export function createMesh({ send, onStream, onState, onClose, iceServers = ICE_SERVERS }) {
  const peers = new Map();
  let mic = null, screen = null;

  function ensure(uid) {
    if (peers.has(uid)) return peers.get(uid);
    const pc = new RTCPeerConnection({ iceServers });
    const entry = { pc, stream: new MediaStream(), pending: [], audio: null, video: null };
    entry.audio = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
    entry.video = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
    pc.ontrack = event => {
      entry.stream.addTrack(event.track);
      onStream(uid, entry.stream);
    };
    pc.onicecandidate = event => { if (event.candidate) send(uid, 'ice', JSON.stringify(event.candidate)); };
    pc.onconnectionstatechange = async () => {
      onState(uid, pc.connectionState);
      if (pc.connectionState !== 'failed') return;
      const kinds = new Set();
      try {
        (await pc.getStats()).forEach(report => {
          if (report.type === 'local-candidate') kinds.add('local:' + report.candidateType);
          if (report.type === 'remote-candidate') kinds.add('remote:' + report.candidateType);
          if (report.type === 'candidate-pair' && report.state !== 'succeeded') kinds.add('pair:' + report.state);
        });
      } catch { }
      console.warn('[call] connection failed for', uid.slice(0, 6), [...kinds].join(',') || 'no candidates');
    };
    peers.set(uid, entry);
    if (mic) entry.audio.replaceTrack(mic).catch(() => { });
    if (screen) entry.video.replaceTrack(screen).catch(() => { });
    return entry;
  }

  async function flush(entry) {
    const pending = entry.pending.splice(0);
    for (const candidate of pending) { try { await entry.pc.addIceCandidate(candidate); } catch { } }
  }

  async function offer(uid) {
    const entry = ensure(uid);
    if (entry.pc.signalingState !== 'stable' || entry.pc.localDescription) return;
    const description = await entry.pc.createOffer();
    await entry.pc.setLocalDescription(description);
    send(uid, 'offer', JSON.stringify(entry.pc.localDescription));
  }

  // A failed ICE attempt gets one restart from the offering side, which fixes
  // most connections that failed only because candidates expired.
  async function reoffer(uid) {
    const entry = ensure(uid);
    if (!entry.pc.localDescription) return;
    const description = await entry.pc.createOffer({ iceRestart: true });
    await entry.pc.setLocalDescription(description);
    send(uid, 'offer', JSON.stringify(entry.pc.localDescription));
  }

  async function signal(uid, kind, payload) {
    const entry = ensure(uid);
    let data;
    try { data = JSON.parse(payload); } catch { return; }
    if (kind === 'offer') {
      await entry.pc.setRemoteDescription(data);
      await flush(entry);
      const answer = await entry.pc.createAnswer();
      await entry.pc.setLocalDescription(answer);
      send(uid, 'answer', JSON.stringify(entry.pc.localDescription));
    } else if (kind === 'answer') {
      if (entry.pc.signalingState === 'have-local-offer') {
        await entry.pc.setRemoteDescription(data);
        await flush(entry);
      }
    } else if (kind === 'ice') {
      if (entry.pc.remoteDescription) { try { await entry.pc.addIceCandidate(data); } catch { } }
      else entry.pending.push(data);
    }
  }

  async function apply(entry) {
    await entry.audio.replaceTrack(mic).catch(() => { });
    await entry.video.replaceTrack(screen).catch(() => { });
  }

  function setMic(track) { mic = track; peers.forEach(apply); }
  function setScreen(track) { screen = track; peers.forEach(apply); }

  function close(uid) {
    const entry = peers.get(uid);
    if (!entry) return;
    peers.delete(uid);
    try { entry.pc.close(); } catch { }
    onClose(uid);
  }

  function closeAll() { [...peers.keys()].forEach(close); }

  return { ensure, offer, reoffer, signal, setMic, setScreen, close, closeAll };
}
