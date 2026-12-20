// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import type { CheckinItemDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { ensureWebCrypto } from '@/test/files';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

/**
 * Kapı sayfası (WEB-176 K10, WEB-184): rol (`getEvent.door_access`) × kapı durumu (açık, bitmiş, kesinleşmiş, kapalı).
 * Yetki ipucudur; burada yalnız neyin çizildiğine bakılır. Okumalar taklit: hiçbir gerçek bilet ya da kişi yok, hiçbir
 * işlem onaylanmaz.
 */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTimeZone: async () => 'Europe/Istanbul',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));
vi.mock('@/features/org/metadata', () => ({ orgTitle: () => async () => ({}) }));
vi.mock('@/features/org/server/guard', () => ({
  guardOrgPage: (render: () => Promise<unknown>) => render(),
}));

const ORG = '0190a000-0000-7000-8000-0000000000c1';
const EVENT = '0190a000-0000-7000-8000-00000000e001';
const HOUR = 60 * 60 * 1000;

const state = vi.hoisted(() => ({
  event: {} as Record<string, unknown>,
  role: undefined as string | undefined,
}));

vi.mock('@/features/events-manage/server/event', () => ({
  openEventPage: async () => ({
    ctx: { org: { status: 'active' }, role: state.role },
    event: { data: state.event },
    paths: { home: `/kulup/${ORG}/etkinlikler/${EVENT}` },
  }),
}));
vi.mock('@/features/me/server/fetch', () => ({
  fetchMine: async (path: string) =>
    path.includes('/stats')
      ? {
          confirmed: 3,
          checked_in: 1,
          voided: 0,
          waitlisted: 0,
          no_show: 0,
          updated_at: '2026-12-20T16:00:00Z',
        }
      : {
          items: [
            {
              checkin_id: '0190a000-0000-7000-8000-00000000e0c1',
              attendee_display: 'Deniz Y.',
              method: 'manual_code',
              scanned_at: '2026-12-20T16:05:00Z',
              voided: false,
            } satisfies CheckinItemDTO,
          ],
        },
}));

const { default: Page } =
  await import('@/app/[locale]/(org)/kulup/[org]/etkinlikler/[etkinlik]/kapi/page');

beforeAll(ensureWebCrypto);

type Caller = { door_access?: 'scanner' | 'manager'; role?: string };

async function draw(
  checkinEnabled: boolean,
  endsInHours: number,
  caller: Caller,
  attendanceFinalizedAt?: string,
) {
  state.event = {
    event_id: EVENT,
    checkin_enabled: checkinEnabled,
    status: attendanceFinalizedAt ? 'completed' : 'published',
    ends_at: new Date(Date.now() + endsInHours * HOUR).toISOString(),
    org: { org_id: ORG, kind: 'club', name: 'Örnek Kulübü', slug: 'ornek' },
    ...(caller.door_access ? { door_access: caller.door_access } : {}),
    ...(attendanceFinalizedAt ? { attendance_finalized_at: attendanceFinalizedAt } : {}),
  };
  state.role = caller.role;
  const tree = await Page({ params: Promise.resolve({ locale: 'tr', org: ORG, etkinlik: EVENT }) });
  return renderWithProviders((await resolveServerTree(tree)) as ReactElement);
}

/** Kulüpte yönetim rolü olmayan okutma görevlisi; kulüp yöneticisi (Go `door_access: manager`). */
const scanner: Caller = { door_access: 'scanner', role: 'member' };
const manager: Caller = { door_access: 'manager', role: 'club_admin' };
/** Yoklama 20 Aralık 2026 21:30 (Türkiye) kesinleşti. */
const FINALIZED = '2026-12-20T18:30:00Z';
const finalizedNote =
  'Yoklama 20 Aralık 2026 21:30 tarihinde kesinleşti. Artık giriş kaydı yapılamaz.';
const finalize = () => screen.queryByRole('button', { name: 'Yoklamayı kesinleştir' });
const voidButton = () => screen.queryByRole('button', { name: 'Deniz Y.: girişi geçersiz kıl' });

describe('Kapı sayfası (K10)', () => {
  it('okutma görevlisi, açık kapı: kod formu var; geçersiz kılma ve yoklama yok', async () => {
    await draw(true, -1, scanner);
    expect(screen.getByLabelText('Bilet kodu')).toBeTruthy();
    expect(screen.getByText('Deniz Y.')).toBeTruthy();
    expect(voidButton()).toBeNull();
    expect(finalize()).toBeNull();
    expect(screen.queryByText(/yoklamayı burada kesinleştirebilirsin/)).toBeNull();
  });

  it('okutma görevlisi, kapalı kapı: form yok, kime ulaşacağı yazıyor', async () => {
    await draw(false, 2, scanner);
    expect(screen.queryByLabelText('Bilet kodu')).toBeNull();
    expect(screen.getByText('Bu etkinlikte giriş kontrolü kapalı.')).toBeTruthy();
    expect(screen.getByText('Açılması için Örnek Kulübü yöneticilerine ulaş.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Etkinlik bilgilerine git' })).toBeNull();
    expect(voidButton()).toBeNull();
    expect(finalize()).toBeNull();
  });

  it('yönetici, açık kapı, etkinlik sürerken: form ve geçersiz kılma var, yoklama bitişte', async () => {
    await draw(true, 2, manager);
    expect(screen.getByLabelText('Bilet kodu')).toBeTruthy();
    expect(voidButton()).toBeTruthy();
    expect(finalize()).toBeNull();
    expect(
      screen.getByText('Etkinlik bitince yoklamayı burada kesinleştirebilirsin.'),
    ).toBeTruthy();
  });

  it('yönetici, açık kapı, etkinlik bittikten sonra: yoklama sunuluyor', async () => {
    await draw(true, -1, manager);
    expect(finalize()).toBeTruthy();
  });

  it('yönetici, kapalı kapı: form ve yoklama yok, nereden açacağı yazıyor', async () => {
    await draw(false, -1, manager);
    expect(screen.queryByLabelText('Bilet kodu')).toBeNull();
    expect(finalize()).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Etkinlik bilgilerine git' }).getAttribute('href'),
    ).toBe(`/kulup/${ORG}/etkinlikler/${EVENT}`);
  });

  it('yoklama kendiliğinden kapandı: form, geçersiz kılma ve yoklama yok', async () => {
    await draw(true, -25, manager);
    expect(screen.getByText('Yoklama kapandı. Artık giriş kaydı yapılamaz.')).toBeTruthy();
    expect(screen.queryByLabelText('Bilet kodu')).toBeNull();
    expect(voidButton()).toBeNull();
    expect(finalize()).toBeNull();
  });

  it('okutma görevlisi, etkinlik bitti: form var; yoklama ve geçersiz kılma yine yok (WEB-184)', async () => {
    await draw(true, -3, scanner);
    expect(screen.getByLabelText('Bilet kodu')).toBeTruthy();
    expect(voidButton()).toBeNull();
    expect(finalize()).toBeNull();
  });

  it('okutma görevlisi, yoklama kesinleşti: form yok, tarihli not var (WEB-184)', async () => {
    await draw(true, -3, scanner, FINALIZED);
    expect(screen.getByText(finalizedNote)).toBeTruthy();
    expect(screen.queryByLabelText('Bilet kodu')).toBeNull();
    expect(voidButton()).toBeNull();
    expect(finalize()).toBeNull();
  });

  it('yönetici, yoklama elle kesinleşti (24 saat dolmadan): form, geçersiz kılma ve yoklama yok', async () => {
    await draw(true, -1, manager, FINALIZED);
    expect(screen.getByText(finalizedNote)).toBeTruthy();
    expect(screen.queryByLabelText('Bilet kodu')).toBeNull();
    expect(voidButton()).toBeNull();
    expect(finalize()).toBeNull();
    expect(screen.queryByText(/yoklamayı burada kesinleştirebilirsin/)).toBeNull();
  });

  it('kulüp yöneticisi ve Go alanı yok: yönetici gibi (karar Go)', async () => {
    await draw(true, -1, { role: 'club_admin' });
    expect(voidButton()).toBeTruthy();
    expect(finalize()).toBeTruthy();
  });
});
