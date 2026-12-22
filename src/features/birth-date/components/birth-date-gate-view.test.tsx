// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getUpdateMeMockHandler,
  getUpdateMeResponseMock,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { BirthDateGateView } from './birth-date-gate-view';

const nav = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => nav.pathname,
}));

beforeEach(() => navigationMock.router.refresh.mockReset());

function renderAt(pathname: string) {
  nav.pathname = pathname;
  renderWithProviders(
    <BirthDateGateView>
      <main id="main">
        <h1>Sayfa içeriği</h1>
      </main>
    </BirthDateGateView>,
  );
}

const TITLE = 'Doğum tarihini ekle';

/** İstem çizilince iner (WEB-214): inene dek içerik görünmez. */
async function promptAt(pathname: string) {
  renderAt(pathname);
  expect(screen.queryByText('Sayfa içeriği')).toBeNull();
  await screen.findByRole('heading', { level: 1, name: TITLE });
}

describe('BirthDateGateView (BE-202, WEB-088)', () => {
  it('istem içeriği örter, kapatılamaz; reşit olmayan korumasını ve KVKK yollarını söyler', async () => {
    await promptAt('/panel');
    expect(screen.queryByRole('heading', { name: 'Sayfa içeriği' })).toBeNull();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByText(/18 yaşından küçük biri gibi korunur/)).toBeTruthy();
    // Tek düğme gönderimdir: vazgeç/kapat yok.
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Kaydet ve devam et']);
    const field = screen.getByLabelText('Doğum tarihi');
    expect(field.getAttribute('type')).toBe('date');
    expect(field.getAttribute('autocomplete')).toBe('bday');
    expect(field.hasAttribute('required')).toBe(true);
    expect(screen.getByRole('link', { name: 'Kişisel veri taleplerim' }).getAttribute('href')).toBe(
      '/ayarlar/kvkk',
    );
    expect(screen.getByRole('link', { name: 'İzinlerim' }).getAttribute('href')).toBe(
      '/ayarlar/gizlilik#izinler',
    );
  });

  it('kişisel veri başvuruları ve izinler açık kalır; not isteme bağlanır', () => {
    for (const path of ['/ayarlar/kvkk', '/ayarlar/gizlilik']) {
      renderAt(path);
      expect(screen.getByRole('heading', { name: 'Sayfa içeriği' })).toBeTruthy();
      const note = screen.getByRole('note');
      expect(note.textContent).toMatch(/18 yaşından küçük biri gibi korunuyor/);
      expect(within(note).getByRole('link', { name: TITLE }).getAttribute('href')).toBe('/panel');
      expect(screen.queryByRole('heading', { level: 1, name: TITLE })).toBeNull();
      cleanup();
    }
  });

  it('boş tarih gönderilmez; tarih updateMe ile bir kez gider, sonra sayfa yenilenir', async () => {
    const calls = recorder();
    server.use(
      getUpdateMeMockHandler(async (info) => (await calls.record(info), getUpdateMeResponseMock())),
    );
    await promptAt('/panel');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kaydet ve devam et' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Doğum tarihi');
    expect(calls.bodies).toEqual([]);
    await user.type(screen.getByLabelText('Doğum tarihi'), '2004-05-17');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve devam et' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(calls.bodies).toEqual([{ birth_date: '2004-05-17' }]);
  });

  it('Go’nun 422 geçersiz tarih yanıtı alana yazılır', async () => {
    server.use(
      problem('patch', '/api/v1/me', {
        code: 'identity.invalid_birth_date',
        status: 422,
        errors: [{ location: 'body.birth_date', code: 'identity.invalid_birth_date' }],
      }),
    );
    await promptAt('/panel');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Doğum tarihi'), '2099-01-01');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve devam et' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Doğum tarihi').getAttribute('aria-invalid')).toBe('true'),
    );
    expect(screen.getAllByText('Geçerli bir doğum tarihi gir.').length).toBeGreaterThan(0);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('tarih başka yerden yazılmışsa (409 locked) ileti + sayfa yenilenir', async () => {
    server.use(problem('patch', '/api/v1/me', { code: 'identity.birth_date_locked', status: 409 }));
    await promptAt('/panel');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Doğum tarihi'), '2004-05-17');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve devam et' }));
    expect((await screen.findByRole('alert')).textContent).toContain('değiştirilemez');
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });
});
