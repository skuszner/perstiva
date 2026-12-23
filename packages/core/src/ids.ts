/** Random UUID v4. `crypto.randomUUID` is missing on plain-HTTP origins (e.g. testing over LAN). */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  return format(b);
}

/** Stable UUID derived from a name, so catalogue ids are identical on every client and server. */
export function stableId(name: string): string {
  const b = new Uint8Array(16);
  for (let word = 0; word < 4; word++) {
    let h = (0x811c9dc5 ^ (word * 0x9e3779b1)) >>> 0;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    b.set([h >>> 24, (h >>> 16) & 255, (h >>> 8) & 255, h & 255], word * 4);
  }
  b[6] = (b[6]! & 0x0f) | 0x80; // version 8: custom scheme
  b[8] = (b[8]! & 0x3f) | 0x80;
  return format(b);
}

function format(b: Uint8Array): string {
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
