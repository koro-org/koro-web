// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { encode } from 'uqr';
import { describe, expect, it } from 'vitest';

import { QrCode, qrPath } from './qr-code';

const VALUE = 'KORO1:N4Q7ZK2M5XWB3T6Y8C1D9F0GHA';

describe('qrPath', () => {
  it('her koyu modül için bir kare; sessiz bölge dahil kenar', () => {
    const { size, path } = qrPath(VALUE);
    const { data } = encode(VALUE, { ecc: 'M', border: 4 });
    const dark = data.flat().filter(Boolean).length;
    expect(size).toBe(data.length);
    expect(path.match(/M\d+ \d+h1v1h-1z/g)).toHaveLength(dark);
    // sessiz bölge (4 modül) boş
    expect(path).not.toMatch(/M[0-3] |M\d+ [0-3]h/);
  });

  it('farklı değer farklı desen', () => {
    expect(qrPath(VALUE).path).not.toBe(qrPath(`${VALUE}X`).path);
  });
});

describe('QrCode', () => {
  it('erişilebilir adlı SVG; değer metin/öznitelik olarak yok, satır içi stil yok', () => {
    const { container } = render(<QrCode value={VALUE} label="Bilet QR kodu" />);
    const svg = screen.getByRole('img', { name: 'Bilet QR kodu' });
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${qrPath(VALUE).size} ${qrPath(VALUE).size}`);
    expect(container.innerHTML).not.toContain(VALUE);
    expect(container.querySelector('[style], img, foreignObject')).toBeNull();
  });
});
