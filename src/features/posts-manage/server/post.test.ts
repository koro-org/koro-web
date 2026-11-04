import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMine = vi.fn();

vi.mock('@/features/me/server/fetch', () => ({
  fetchMine: (...args: unknown[]) => fetchMine(...args),
  fetchMineVersioned: vi.fn(),
}));
vi.mock('@/features/org/server/context', () => ({ openOrgPage: vi.fn() }));

const { loadEventOptions } = await import('./post');

const ORG = '0190a000-0000-7000-8000-00000000c001';
const EVENT = '0190a000-0000-7000-8000-00000000e001';
const OTHER = '0190a000-0000-7000-8000-00000000e002';
const current = { event_id: OTHER, title: 'Kariyer Günü', org: { name: 'Robotik' } };

beforeEach(() => {
  fetchMine.mockReset();
});

describe('loadEventOptions', () => {
  it('kulüp: kendi yayımlanmış public etkinlikleri; bağlı etkinlik listede yoksa başa eklenir', async () => {
    fetchMine.mockResolvedValue({
      items: [
        {
          event_id: EVENT,
          title: 'Atölye',
          status: 'published',
          visibility: 'public',
          org: { name: 'Robotik' },
        },
        {
          event_id: '0190a000-0000-7000-8000-00000000e003',
          title: 'Üyelere özel',
          status: 'published',
          visibility: 'members',
          org: { name: 'Robotik' },
        },
      ],
    });
    const options = await loadEventOptions({ orgId: ORG, kind: 'club' }, current as never);
    expect(fetchMine).toHaveBeenCalledOnce();
    expect(String(fetchMine.mock.calls[0]![0])).toContain(`/api/v1/orgs/${ORG}/events`);
    expect(options.map((o) => o.value)).toEqual([OTHER, EVENT]);
  });

  it('şirket etkinlik düzenlemez: org etkinlik listesi okunmaz (Go 403 sayfayı düşürürdü)', async () => {
    expect(await loadEventOptions({ orgId: ORG, kind: 'company' })).toEqual([]);
    expect(await loadEventOptions({ orgId: ORG, kind: 'company' }, current as never)).toEqual([
      { value: OTHER, title: 'Kariyer Günü', org: 'Robotik' },
    ]);
    expect(fetchMine).not.toHaveBeenCalled();
  });
});
