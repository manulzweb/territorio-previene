import QRCode from 'qrcode';

/** Client-side QR as a data URL (property labels). Content is always a URL or an opaque code, never personal data. */
export function qrDataUrl(text: string, width = 320): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width,
    color: { dark: '#0b2e3a', light: '#fffdf8' },
  });
}

/** An SVG string from the API as an `<img>` source (no HTML injection of server markup). */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Property codes of the source data (e.g. INM-00473). */
export const PROPERTY_CODE = /^[A-Za-z0-9_-]{1,40}$/;

/** Accepts a scanned QR (our URL) or a typed code and returns the property id, or null when it is not one of ours. */
export function parsePropertyCode(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    const id = url.searchParams.get('property');
    return id && PROPERTY_CODE.test(id) ? id : null;
  } catch {
    return PROPERTY_CODE.test(text) ? text.toUpperCase() : null;
  }
}

export function propertyQrUrl(propertyId: string, origin = window.location.origin): string {
  return `${origin}/field?property=${encodeURIComponent(propertyId)}`;
}
