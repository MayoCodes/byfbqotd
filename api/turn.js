// Short-lived TURN credentials for the study call. The relay is optional: with
// no Cloudflare config the call page still gets plain STUN servers, which work
// whenever both browsers can reach each other directly.
const STUN = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const token = process.env.CLOUDFLARE_TURN_KEY_API_TOKEN;
  // A fixed relay account (Metered, Xirsys, self-hosted coturn) only needs
  // three settings, so accept those before asking Cloudflare for short-lived ones.
  const fixedUrls = (process.env.TURN_URLS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (fixedUrls.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    response.status(200).json({
      iceServers: [...STUN, { urls: fixedUrls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL }],
      relay: true
    });
    return;
  }
  if (!keyId || !token) {
    response.status(200).json({ iceServers: STUN, relay: false });
    return;
  }
  try {
    const upstream = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 86400 })
    });
    if (!upstream.ok) throw Error('TURN request failed with ' + upstream.status);
    const data = await upstream.json();
    const relay = Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers];
    response.status(200).json({ iceServers: [...STUN, ...relay], relay: true });
  } catch (error) {
    response.status(200).json({ iceServers: STUN, relay: false, error: String(error.message || error) });
  }
}
