import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { parsePropertyCode, propertyQrUrl } from './qr';

/** Renders a QR matrix to RGBA like a camera frame (with a quiet zone) so the scanner library decodes it. */
function frame(text: string, scale = 6, quiet = 4) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size + quiet * 2;
  const size = n * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.floor(y / scale) - quiet;
      const c = Math.floor(x / scale) - quiet;
      if (r >= 0 && c >= 0 && r < qr.modules.size && c < qr.modules.size && qr.modules.get(r, c)) {
        const i = (y * size + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return { data, size };
}

describe('camera fallback decoder (jsQR)', () => {
  it('reads the property label QR and the manual parser accepts its content', () => {
    const { data, size } = frame(propertyQrUrl('INM-00473', 'https://previa.example'));
    const decoded = jsQR(data, size, size)?.data ?? '';
    expect(decoded).toBe('https://previa.example/field?property=INM-00473');
    expect(parsePropertyCode(decoded)).toBe('INM-00473');
  });
});
