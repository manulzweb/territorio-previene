import { describe, expect, it } from 'vitest';
import { parsePropertyCode, propertyQrUrl } from './qr';

describe('property QR codes', () => {
  it('round-trips the URL printed on a label', () => {
    expect(parsePropertyCode(propertyQrUrl('INM-00473', 'https://previa.example'))).toBe('INM-00473');
  });
  it('accepts a typed code in any case and trims spaces', () => {
    expect(parsePropertyCode('  inm-00012 ')).toBe('INM-00012');
  });
  it('rejects foreign QR content', () => {
    expect(parsePropertyCode('https://example.com/?x=1')).toBeNull();
    expect(parsePropertyCode('WIFI:S:red;P:clave;;')).toBeNull();
    expect(parsePropertyCode('')).toBeNull();
    expect(parsePropertyCode(`https://previa.example/field?property=${'A'.repeat(80)}`)).toBeNull();
  });
});
