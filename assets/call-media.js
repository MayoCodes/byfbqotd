// Peer-to-peer mesh with perfect negotiation.
//
// Stability notes: when both people opened a connection at once, whoever lost
// the race threw an InvalidStateError and the pair never connected again; a
// failed ICE attempt also kept reusing that dead connection. This version
// follows the standard perfect-negotiation pattern instead: for every pair one
// side is polite and rolls its own offer back, the other side ignores the
// colliding offer, and a failed connection is rebuilt with a real ICE restart
// (fresh routes) rather than a re-offer on the same broken transport.
// Plain STUN first; /api/turn adds a relay when the deployment has TURN
// credentials configured, which is what gets strict school and campus
// networks connected.
export const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

const CANDIDATE_BUNDLE_MS = 120;
const FIRST_OFFER_DELAY_MS = 1200;
const MAX_RESTARTS = 8;
const VIDEO_PARAMS = { maxBitrate: 2500000, maxFramerate: 15, degradationPreference: 'maintain-resolution' };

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

function describe(description) {
  if (!description) return null;
  return { type: description.type, sdp: description.sdp };
}

function tune(sender, options) {
  if (!sender || typeof sender.setParameters !== 'function') return;
  try {
    const parameters = sender.getParameters();
    parameters.degradationPreference = options.degradationPreference;
    if (!parameters.encodings || !parameters.encodings.length) parameters.encodings = [{}];
    parameters.encodings[0].maxBitrate = options.maxBitrate;
    if (options.maxFramerate) parameters.encodings[0].maxFramerate = options.maxFramerate;
    const result = sender.setParameters(parameters);
    if (result && typeof result.catch === 'function') result.catch(() => { });
  } catch { }
}

export function createMesh({
  selfId = '', send, onStream, onState, onClose, iceServers = ICE_SERVERS, logger = console
} = {}) {
  const peers = new Map();
  let mic = null;
  let screen = null;

  // One side of every pair is polite. Both roles are derived from the two ids,
  // so the two browsers always agree without an extra round trip.
  const politeFor = uid => !selfId || selfId > uid;

  function deliver(uid, kind, value) {
    try {
      Promise.resolve(send(uid, kind, JSON.stringify(value))).catch(() => { });
    } catch { }
  }

  function queueCandidate(uid, entry, candidate) {
    entry.outgoing.push(typeof candidate.toJSON === 'function' ? candidate.toJSON() : candidate);
    if (entry.bundleTimer) return;
    entry.bundleTimer = setTimeout(() => {
      entry.bundleTimer = null;
      const batch = entry.outgoing.splice(0);
      if (batch.length) deliver(uid, 'ice-batch', batch);
    }, CANDIDATE_BUNDLE_MS);
  }

  async function flushIncoming(entry) {
    if (!entry.pc.remoteDescription) return;
    const pending = entry.incoming.splice(0);
    for (const candidate of pending) {
      try { await entry.pc.addIceCandidate(candidate); } catch { }
    }
  }

  function ensure(uid) {
    if (peers.has(uid)) return peers.get(uid);
    const pc = new RTCPeerConnection({
      iceServers,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceCandidatePoolSize: 2
    });
    const entry = {
      pc,
      stream: new MediaStream(),
      incoming: [],
      outgoing: [],
      makingOffer: false,
      ignoreOffer: false,
      settingAnswer: false,
      restarts: 0,
      restartTimer: null,
      bundleTimer: null,
      firstOfferTimer: null
    };
    // Both transceivers exist before any negotiation, so turning the
    // microphone or the screen on later only swaps a track and never needs a
    // fresh round of offers.
    entry.audio = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
    entry.video = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;

    pc.onnegotiationneeded = () => { negotiate(uid).catch(() => { }); };
    pc.onicecandidate = event => { if (event.candidate) queueCandidate(uid, entry, event.candidate); };
    pc.ontrack = event => {
      entry.stream.addTrack(event.track);
      event.track.addEventListener('unmute', () => onStream?.(uid, entry.stream));
      onStream?.(uid, entry.stream);
    };
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      onState?.(uid, state);
      if (state === 'connected') entry.restarts = 0;
      if (state === 'failed') scheduleRestart(uid);
    };
    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') entry.restarts = 0;
      if (state === 'failed') scheduleRestart(uid);
    };

    peers.set(uid, entry);
    if (mic) entry.audio.replaceTrack(mic).catch(() => { });
    if (screen) {
      entry.video.replaceTrack(screen).catch(() => { });
      tune(entry.video, VIDEO_PARAMS);
    }
    // Safety net: if negotiationneeded never fires (older browsers do miss it
    // on transceivers), one side still starts the conversation on its own.
    entry.firstOfferTimer = setTimeout(() => {
      entry.firstOfferTimer = null;
      if (peers.get(uid) !== entry || pc.localDescription) return;
      negotiate(uid).catch(() => { });
    }, FIRST_OFFER_DELAY_MS);
    return entry;
  }

  async function negotiate(uid) {
    const entry = peers.get(uid);
    if (!entry || entry.makingOffer) return;
    const pc = entry.pc;
    if (pc.signalingState !== 'stable') return;
    entry.makingOffer = true;
    try {
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      deliver(uid, 'offer', describe(pc.localDescription));
    } catch (error) {
      logger?.warn?.('Call negotiation failed', error);
    } finally {
      entry.makingOffer = false;
    }
  }

  async function handleOffer(uid, description) {
    const entry = ensure(uid);
    const pc = entry.pc;
    const readyForOffer = !entry.makingOffer && (pc.signalingState === 'stable' || entry.settingAnswer);
    // Glare: both sides offered at once. The polite side rolls back and accepts
    // the other offer; the impolite side drops it and keeps its own.
    entry.ignoreOffer = !politeFor(uid) && !readyForOffer;
    if (entry.ignoreOffer) return;
    try {
      entry.settingAnswer = false;
      await pc.setRemoteDescription(description);
      entry.restarts = 0;
      await flushIncoming(entry);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      deliver(uid, 'answer', describe(pc.localDescription));
    } catch (error) {
      logger?.warn?.('Call could not accept an offer', error);
    }
  }

  async function handleAnswer(uid, description) {
    const entry = peers.get(uid);
    if (!entry) return;
    const pc = entry.pc;
    entry.settingAnswer = false;
    // An answer for an offer that has already been replaced is stale.
    if (pc.signalingState !== 'have-local-offer') return;
    try {
      await pc.setRemoteDescription(description);
      await flushIncoming(entry);
    } catch (error) {
      logger?.warn?.('Call could not accept an answer', error);
    }
  }

  async function handleCandidate(uid, candidate) {
    const entry = peers.get(uid);
    // Never build a connection out of a stray candidate from a peer that left.
    if (!entry || !candidate) return;
    if (!entry.pc.remoteDescription) { entry.incoming.push(candidate); return; }
    try {
      await entry.pc.addIceCandidate(candidate);
    } catch {
      if (entry.ignoreOffer) return;
      // Candidates that arrive before their description are common; retry once
      // instead of throwing the route away.
      setTimeout(() => { entry.pc.addIceCandidate(candidate).catch(() => { }); }, 400);
    }
  }

  async function signal(uid, kind, payload) {
    let data;
    try { data = typeof payload === 'string' ? JSON.parse(payload) : payload; } catch { return; }
    if (!data) return;
    if (kind === 'offer') return handleOffer(uid, data);
    if (kind === 'answer') return handleAnswer(uid, data);
    if (kind === 'ice') return handleCandidate(uid, data);
    if (kind === 'ice-batch' && Array.isArray(data)) {
      for (const candidate of data) await handleCandidate(uid, candidate);
    }
  }

  // Rebuilding a broken connection means new routes, not another offer on the
  // same dead transport, so ask ICE for a fresh generation and back off
  // between attempts instead of hammering the signalling channel.
  function scheduleRestart(uid) {
    const entry = peers.get(uid);
    if (!entry || entry.restartTimer) return;
    entry.restarts += 1;
    if (entry.restarts > MAX_RESTARTS) {
      onState?.(uid, 'failed');
      return;
    }
    const delay = Math.min(10000, 500 * 2 ** (entry.restarts - 1));
    entry.restartTimer = setTimeout(() => {
      entry.restartTimer = null;
      const pc = entry.pc;
      if (pc.connectionState === 'connected' || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') return;
      if (pc.signalingState !== 'stable') { scheduleRestart(uid); return; }
      try { pc.restartIce(); } catch { }
      negotiate(uid).catch(() => { });
    }, delay);
  }

  // Called when the tab comes back to the foreground or the network returns:
  // anything not currently connected gets a fresh restart budget.
  function refresh() {
    peers.forEach((entry, uid) => {
      const state = entry.pc.connectionState;
      if (state === 'connected') return;
      entry.restarts = Math.min(entry.restarts, MAX_RESTARTS - 2);
      scheduleRestart(uid);
    });
  }

  function setMic(track) {
    mic = track || null;
    peers.forEach(entry => { entry.audio.replaceTrack(mic).catch(() => { }); });
  }

  function setScreen(track) {
    screen = track || null;
    peers.forEach(entry => {
      entry.video.replaceTrack(screen).catch(() => { });
      if (screen) tune(entry.video, VIDEO_PARAMS);
    });
  }

  function close(uid) {
    const entry = peers.get(uid);
    if (!entry) return;
    peers.delete(uid);
    [entry.restartTimer, entry.bundleTimer, entry.firstOfferTimer].forEach(timer => {
      if (timer) clearTimeout(timer);
    });
    try { entry.pc.close(); } catch { }
    onClose?.(uid);
  }

  function closeAll() { [...peers.keys()].forEach(close); }
  function ids() { return [...peers.keys()]; }
  function has(uid) { return peers.has(uid); }

  return { ensure, offer: uid => negotiate(uid), reoffer: uid => { const entry = peers.get(uid); if (entry) { entry.restarts = 0; scheduleRestart(uid); } }, signal, setMic, setScreen, refresh, close, closeAll, ids, has };
}
