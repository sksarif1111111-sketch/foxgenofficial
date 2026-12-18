import { create } from "qrcode/lib/core/qrcode";

/** UPI payment link for an exact amount; the same text sits inside every UPI scanner the store shows. */
export function upiPayLink(input: { upiId: string; name?: string | null; amount?: number | null; note?: string | null }): string {
  const parts = [`pa=${input.upiId.trim().replace(/[^\w.@-]/g, "")}`];
  const name = input.name?.trim();
  if (name) parts.push(`pn=${encodeURIComponent(name.slice(0, 60))}`);
  if (typeof input.amount === "number" && Number.isFinite(input.amount) && input.amount > 0) parts.push(`am=${input.amount.toFixed(2)}`);
  parts.push("cu=INR");
  const note = input.note?.replace(/[^\w #-]/g, "").trim().slice(0, 40);
  if (note) parts.push(`tn=${encodeURIComponent(note)}`);
  return `upi://pay?${parts.join("&")}`;
}

/** Small marker so a changed UPI ID gives Telegram a new picture address instead of its stored copy. */
export function upiQrVersion(upiId: string): string {
  let h = 0;
  for (let i = 0; i < upiId.length; i++) h = (h * 31 + upiId.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function matrix(text: string) {
  const { modules } = create(text, { errorCorrectionLevel: "M" });
  return { size: modules.size, dark: (x: number, y: number) => modules.data[y * modules.size + x] === 1 };
}

/** Black-on-white scanner as an inline picture address for the website. */
export function qrSvgDataUrl(text: string, margin = 3): string {
  const m = matrix(text);
  const n = m.size + margin * 2;
  let path = "";
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark(x, y)) path += `M${x + margin} ${y + margin}h1v1h-1z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** The same scanner as a PNG picture (Telegram accepts photos, not SVG); no native image library needed. */
export function qrPng(text: string, scale = 10, margin = 4): Uint8Array {
  const m = matrix(text);
  const px = (m.size + margin * 2) * scale;
  const rowBytes = Math.ceil(px / 8);
  const raw = new Uint8Array((rowBytes + 1) * px).fill(0xff);
  for (let y = 0; y < px; y++) {
    const row = (rowBytes + 1) * y;
    raw[row] = 0;
    const my = Math.floor(y / scale) - margin;
    if (my < 0 || my >= m.size) continue;
    for (let x = 0; x < px; x++) {
      const mx = Math.floor(x / scale) - margin;
      if (mx >= 0 && mx < m.size && m.dark(mx, my)) { const at = row + 1 + (x >> 3); raw[at] = (raw[at] ?? 0) & ~(0x80 >> (x & 7)); }
    }
  }
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const z = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  z[0] = 0x78; z[1] = 0x01;
  let at = 2, a = 1, b = 0;
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * 65535, Math.min(raw.length, (i + 1) * 65535));
    z[at++] = i === blocks - 1 ? 1 : 0;
    z[at++] = part.length & 0xff; z[at++] = part.length >>> 8;
    z[at++] = ~part.length & 0xff; z[at++] = (~part.length >>> 8) & 0xff;
    z.set(part, at); at += part.length;
  }
  for (const v of raw) { a = (a + v) % 65521; b = (b + a) % 65521; }
  new DataView(z.buffer).setUint32(at, ((b << 16) | a) >>> 0);
  const head = new Uint8Array(13);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, px); hv.setUint32(4, px); head[8] = 1; head[9] = 0;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
