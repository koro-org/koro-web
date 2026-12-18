import { describe, expect, it, vi } from 'vitest';

const uploadAndAttach = vi.hoisted(() =>
  vi.fn(async (file: File, _purpose: string, attach: (id: string) => Promise<unknown>) =>
    attach(`id-${file.name}`),
  ),
);
vi.mock('@/features/files/upload', () => ({ uploadAndAttach }));

const { uploadImagesAndAttach } = await import('./media');

describe('uploadImagesAndAttach', () => {
  it('her görsel sırayla yüklenir, kimlikler sırayla bağlanır; `awaitScan` hepsine geçer (BE-243)', async () => {
    const files = [new File(['a'], 'a'), new File(['b'], 'b')];
    const attach = vi.fn(async (ids: string[]) => ids);
    expect(await uploadImagesAndAttach(files, 'org', attach, { awaitScan: true })).toEqual([
      'id-a',
      'id-b',
    ]);
    expect(uploadAndAttach.mock.calls.map((call) => (call as unknown[])[3])).toEqual([
      { orgId: 'org', awaitScan: true },
      { orgId: 'org', awaitScan: true },
    ]);
    uploadAndAttach.mockClear();
    await uploadImagesAndAttach(files.slice(0, 1), 'org', attach);
    expect((uploadAndAttach.mock.calls[0] as unknown[])[3]).toEqual({ orgId: 'org' });
  });
});
