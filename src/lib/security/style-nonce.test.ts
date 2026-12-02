// @vitest-environment jsdom
import { getNonce } from 'get-nonce';
import { describe, expect, it } from 'vitest';

import { ensureStyleNonce } from './style-nonce';

describe('ensureStyleNonce (WEB-093)', () => {
  it('sayfanın betik nonce’unu react-remove-scroll’un <style> etiketine verir', () => {
    expect(ensureStyleNonce(undefined)).toBe(false);
    expect(ensureStyleNonce(document)).toBe(false);
    expect(getNonce()).toBeUndefined();

    const script = document.createElement('script');
    script.setAttribute('nonce', 'abc123');
    document.head.append(script);

    expect(ensureStyleNonce(document)).toBe(true);
    expect(getNonce()).toBe('abc123');
    // Bir kez ayarlanır; sonraki çağrı aynı değeri korur.
    script.remove();
    expect(ensureStyleNonce(document)).toBe(true);
    expect(getNonce()).toBe('abc123');
  });
});
