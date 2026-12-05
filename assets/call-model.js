// Pure helpers for the study call: room ids, share links and whiteboard strokes.
const ROOM = /^[a-z0-9]{10,40}$/;
export const POINT_SCALE = 10000;
export const MAX_POINTS = 800;
export const COLORS = ['#49352f', '#946346', '#5f7a3f', '#3c6e8f'];
export const WIDTHS = [3, 6, 12];

export function validRoomId(id) { return typeof id === 'string' && ROOM.test(id); }

export function newRoomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
}

export function roomFromLocation(location = globalThis.location) {
  const hash = (location.hash || '').replace(/^#/, '');
  const fromHash = new URLSearchParams(hash).get('r');
  if (validRoomId(fromHash)) return fromHash;
  const fromQuery = new URLSearchParams(location.search || '').get('r');
  return validRoomId(fromQuery) ? fromQuery : '';
}

export function callLink(roomId, origin) { return (origin || globalThis.location.origin) + '/call#r=' + roomId; }

export function cleanName(value) { return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 40); }

// Points are stored as normalised integers so every screen draws the same board.
export function toPoint(x, y, width, height) {
  const clamp = n => Math.max(0, Math.min(POINT_SCALE, Math.round(n)));
  return [clamp((x / Math.max(1, width)) * POINT_SCALE), clamp((y / Math.max(1, height)) * POINT_SCALE)];
}

export function makeStroke({ tool, color, width, points }) {
  return {
    tool: tool === 'erase' ? 'erase' : 'pen',
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : COLORS[0],
    width: WIDTHS.includes(width) ? width : WIDTHS[1],
    points: points.slice(0, MAX_POINTS)
  };
}

export function sortStrokes(list) {
  return list.slice().sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
}
