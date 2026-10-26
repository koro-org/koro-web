// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getUpdateClubResponseMock } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import type { CatalogClub } from '../catalog';
import { ClubCatalogForm } from './club-catalog-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const CLUB = '0190a000-0000-7000-8000-00000000c001';
const club: CatalogClub = {
  club_id: CLUB,
  category: 'technology',
  join_policy: 'approval',
  founded_year: 2012,
  social_links: { instagram: 'https://instagram.com/robotik' },
};

type Props = { club: CatalogClub; etag?: string };

/** Sunucunun yeni sürümü (`router.refresh()` sonrası props) düğmeyle verilir. */
function Harness({ club, etag, next }: Props & { next?: Props }) {
  const [props, set] = useState<Props>({ club, etag });
  return (
    <>
      <ClubCatalogForm {...props} />
      {next ? (
        <button type="button" onClick={() => set(next)}>
          sunucudan yeni sürüm
        </button>
      ) : null}
    </>
  );
}

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('ClubCatalogForm (ETag / If-Match)', () => {
  it('If-Match ile yalnız değişeni gönderir; yanıtın ETag’i sonraki kayıtta kullanılır', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(
      http.patch('*/api/v1/clubs/:clubId', async ({ request }) => {
        seen.push({ ifMatch: request.headers.get('if-match'), body: await request.json() });
        return HttpResponse.json(getUpdateClubResponseMock(), {
          headers: { ETag: `"v${seen.length + 1}"` },
        });
      }),
    );
    renderWithProviders(<Harness club={club} etag={'"v1"'} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Herkese açık' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1));
    expect(seen[0]).toEqual({ ifMatch: '"v1"', body: { join_policy: 'open' } });

    await user.clear(screen.getByLabelText('Kuruluş yılı'));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalledTimes(2));
    expect(seen[1]).toEqual({ ifMatch: '"v2"', body: { founded_year: 0 } });
  });

  it('412: "güncel hâlini yükle" → sayfa yenilenir; yeni sürüm gelince form güncel veriyle kurulur', async () => {
    server.use(
      problem('patch', '/api/v1/clubs/:clubId', { status: 412, code: 'precondition_failed' }),
    );
    renderWithProviders(
      <Harness
        club={club}
        etag={'"v1"'}
        next={{ club: { ...club, category: 'arts' }, etag: '"v9"' }}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Herkese açık' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText(/başka biri tarafından güncellendi/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Güncel hâlini yükle' }));
    expect(navigationMock.router.refresh).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'sunucudan yeni sürüm' }));
    expect(screen.queryByText(/başka biri tarafından güncellendi/)).toBeNull();
    expect((screen.getByLabelText('Kategori') as HTMLSelectElement).value).toBe('arts');
    expect(
      (screen.getByRole('radio', { name: 'Yönetici onayıyla' }) as HTMLInputElement).checked,
    ).toBe(true);
  });

  it('sosyal bağlantılar bütünüyle gönderilir; bağlantı eklenip kaldırılabilir', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.patch('*/api/v1/clubs/:clubId', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(getUpdateClubResponseMock(), { headers: { ETag: '"v2"' } });
      }),
    );
    renderWithProviders(<Harness club={club} etag={'"v1"'} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Bağlantı ekle' }));
    // Ağ adı sözleşmenin deseninde (BE-127: `^[a-z][a-z0-9_]{1,29}$`): tek harf istemcide durur.
    await user.type(screen.getByLabelText('Bağlantı 2: ağ adı'), 'x');
    await user.type(screen.getByLabelText('Bağlantı 2: adres'), 'https://x.com/robotik');
    await user.click(screen.getByRole('button', { name: "Bağlantı 1'i kaldır" }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect((await screen.findAllByText(/biçimi geçersiz/)).length).toBeGreaterThan(0);
    expect(bodies).toHaveLength(0);
    await user.clear(screen.getByLabelText('Bağlantı 1: ağ adı'));
    await user.type(screen.getByLabelText('Bağlantı 1: ağ adı'), 'twitter');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await vi.waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ social_links: { twitter: 'https://x.com/robotik' } });
  });
});
