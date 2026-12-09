/**
 * Photo validation for field visits: the type is decided by the file's magic bytes (never by its name or the
 * client's Content-Type) and metadata that can carry personal data (EXIF, XMP, text chunks, comments) is removed.
 */
export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export class InvalidImageError extends Error {}

export function sniffImage(buf: Buffer): ImageMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** JPEG: drops APP1..APP15 (EXIF, XMP, ICC kept out too) and COM segments; keeps APP0 (JFIF) and image data. */
function stripJpeg(buf: Buffer): Buffer {
  const out: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new InvalidImageError("JPEG corrupto");
    const marker = buf[i + 1];
    if (marker === 0xff) { i += 1; continue; } // fill byte
    if (marker === 0xd9) { out.push(buf.subarray(i, i + 2)); return Buffer.concat(out); }
    if (marker >= 0xd0 && marker <= 0xd7) { out.push(buf.subarray(i, i + 2)); i += 2; continue; }
    if (i + 4 > buf.length) throw new InvalidImageError("JPEG truncado");
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) throw new InvalidImageError("JPEG truncado");
    const end = i + 2 + len;
    if (marker === 0xda) { out.push(buf.subarray(i)); return Buffer.concat(out); } // start of scan: rest is image data
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) out.push(buf.subarray(i, end));
    i = end;
  }
  throw new InvalidImageError("JPEG sin datos de imagen");
}

const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function stripPng(buf: Buffer): Buffer {
  const out: Buffer[] = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString("ascii", i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) throw new InvalidImageError("PNG truncado");
    if (!PNG_DROP.has(type)) out.push(buf.subarray(i, end));
    i = end;
    if (type === "IEND") return Buffer.concat(out);
  }
  throw new InvalidImageError("PNG sin bloque final");
}

function stripWebp(buf: Buffer): Buffer {
  const chunks: Buffer[] = [];
  let i = 12;
  let vp8x: Buffer | null = null;
  while (i + 8 <= buf.length) {
    const type = buf.toString("ascii", i, i + 4);
    const len = buf.readUInt32LE(i + 4);
    const end = i + 8 + len + (len % 2);
    if (i + 8 + len > buf.length) throw new InvalidImageError("WebP truncado");
    const chunk = Buffer.from(buf.subarray(i, Math.min(end, buf.length)));
    if (type === "VP8X") vp8x = chunk;
    if (type !== "EXIF" && type !== "XMP ") chunks.push(chunk);
    i = end;
  }
  if (!chunks.length) throw new InvalidImageError("WebP sin datos de imagen");
  // VP8X flags: bit 3 = EXIF present, bit 2 = XMP present.
  if (vp8x) vp8x[8] &= ~0b1100;
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(4 + body.length, 4);
  header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, body]);
}

export function sanitizeImage(buf: Buffer): { mime: ImageMime; content: Buffer } {
  if (!buf.length) throw new InvalidImageError("La foto está vacía");
  if (buf.length > MAX_PHOTO_BYTES) throw new InvalidImageError("La foto supera 5 MB");
  const mime = sniffImage(buf);
  if (!mime) throw new InvalidImageError("Formato no permitido: use JPEG, PNG o WebP");
  const content = mime === "image/jpeg" ? stripJpeg(buf) : mime === "image/png" ? stripPng(buf) : stripWebp(buf);
  return { mime, content };
}
