import { describe, expect, it, vi } from 'vitest';

import { ApiError } from './api/http';
import { isDownloadUrl, openSignedDownload } from './download';

describe('openSignedDownload', () => {
  it('Go’nun imzalı adresini açar', async () => {
    const navigate = vi.fn();
    await openSignedDownload(
      async () => ({ status: 200, data: { url: 'https://s3.example/cv.pdf?X-Amz-Signature=x' } }),
      navigate,
    );
    expect(navigate).toHaveBeenCalledWith('https://s3.example/cv.pdf?X-Amz-Signature=x');
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', '/goreli', ''])('%j açılmaz', async (url) => {
    const navigate = vi.fn();
    await expect(
      openSignedDownload(async () => ({ status: 200, data: { url } }), navigate),
    ).rejects.toThrow();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('Go hatası olduğu gibi fırlar (çeviri anahtarı çağıranda)', async () => {
    const err = new ApiError(409, { code: 'files.not_clean', status: 409 });
    await expect(openSignedDownload(() => Promise.reject(err), vi.fn())).rejects.toBe(err);
  });

  it('isDownloadUrl', () => {
    expect(isDownloadUrl('https://x.example/a')).toBe(true);
    expect(isDownloadUrl('ftp://x.example/a')).toBe(false);
  });
});
