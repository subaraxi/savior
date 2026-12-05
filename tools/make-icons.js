// node tools/make-icons.js — draws the Savior icons (16, 32, 48, 128 px) into
// icons/. Plain Node, no packages. The design is simple and original: a blue
// rounded square with a white arrow going down into a tray ("save").
// The 128 px icon keeps its art in the middle 96x96, with 16 px of empty
// (transparent) border, as the Chrome Web Store asks.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const BLUE = [2, 132, 199], WHITE = [255, 255, 255];

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bit, RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// Shapes in a 0..1 box (the art area). Returns "blue", "white" or null.
function shapeAt(x, y) {
  const r = 0.2; // corner radius of the square
  const cx = Math.min(Math.max(x, r), 1 - r), cy = Math.min(Math.max(y, r), 1 - r);
  if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null;
  const inRect = (x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  // Arrow: a stem and a triangle head pointing down.
  if (inRect(0.42, 0.18, 0.58, 0.48)) return "white";
  if (y >= 0.44 && y <= 0.66 && Math.abs(x - 0.5) <= (0.66 - y) * (0.5 / 0.44) * 0.88 + 1e-9) return "white";
  // Tray: a U shape under the arrow.
  if (inRect(0.2, 0.7, 0.8, 0.8)) return "white";
  if (inRect(0.2, 0.56, 0.3, 0.8) || inRect(0.7, 0.56, 0.8, 0.8)) return "white";
  return "blue";
}

function draw(size, margin) {
  const rgba = Buffer.alloc(size * size * 4);
  const art = size - 2 * margin, SS = 8; // 8x8 samples per pixel, for smooth edges
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let a = 0, r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const s = shapeAt((px + (sx + 0.5) / SS - margin) / art, (py + (sy + 0.5) / SS - margin) / art);
      if (!s) continue;
      const c = s === "white" ? WHITE : BLUE;
      a++; r += c[0]; g += c[1]; b += c[2];
    }
    const i = (py * size + px) * 4;
    if (a) { rgba[i] = Math.round(r / a); rgba[i + 1] = Math.round(g / a); rgba[i + 2] = Math.round(b / a); }
    rgba[i + 3] = Math.round((a / (SS * SS)) * 255);
  }
  return png(size, rgba);
}

const dir = path.join(__dirname, "..", "icons");
fs.mkdirSync(dir, { recursive: true });
for (const [size, margin] of [[16, 1], [32, 2], [48, 3], [128, 16]]) {
  const file = path.join(dir, `icon${size}.png`);
  fs.writeFileSync(file, draw(size, margin));
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
}
