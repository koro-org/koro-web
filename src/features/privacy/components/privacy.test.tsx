// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListCurrentNoticesMockHandler,
  getRecordMyConsentMockHandler,
} from '@/lib/api/generated/endpoints/consent/consent.msw';
import { getUpdateMyPrivacyMockHandler } from '@/lib/api/generated/endpoints/students/students.msw';
import type { MyConsentsDTO, NoticeDTO, StudentPrivacyDTO } from '@/lib/api/generated/model';
import { FormMessageError } from '@/lib/forms/problem-fields';
import tr from '@/messages/tr.json';
import { marketingConsent, privacyNotice } from '@/test/fixtures/notices';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { ConsentsManager } from './consents-manager';
import { PrivacyForm, privacyBody } from './privacy-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const discovery: NoticeDTO = {
  ...marketingConsent,
  notice_version_id: '0190a000-0000-7000-8000-0000000000a1',
  purpose_code: 'discovery_profile',
  title: 'Keşif profili',
  body_md: 'Keşif rıza metni.',
  body_sha256: 'e'.repeat(64),
};
const contact: NoticeDTO = {
  ...discovery,
  notice_version_id: '0190a000-0000-7000-8000-0000000000a2',
  purpose_code: 'contact_info_share',
  title: 'İletişim paylaşımı',
  body_md: 'İletişim rıza metni.',
  body_sha256: 'f'.repeat(64),
};
const notices = [privacyNotice, marketingConsent, discovery, contact];

const off: StudentPrivacyDTO = {
  discoverable: false,
  show_clubs_on_grant: false,
  show_contact_on_grant: false,
  activity_ranking_choice: 'default',
  recommendation_choice: 'default',
};

beforeEach(() => navigationMock.router.refresh.mockReset());

describe('privacyBody', () => {
  it('açılan rıza aynası, gösterilen metnin kanıtını taşır', () => {
    expect(privacyBody({ discoverable: true }, notices)).toEqual({
      discoverable: true,
      consent: {
        discovery_profile: {
          notice_version_id: discovery.notice_version_id,
          text_sha256: discovery.body_sha256,
        },
      },
    });
  });

  it('kapatma ve rızasız ayar kanıt taşımaz', () => {
    expect(privacyBody({ discoverable: false, show_clubs_on_grant: true }, notices)).toEqual({
      discoverable: false,
      show_clubs_on_grant: true,
    });
  });

  it('metin yoksa (toplanamaz/yüklenemedi) istek kurulmaz', () => {
    expect(() => privacyBody({ show_contact_on_grant: true }, [privacyNotice])).toThrow(
      FormMessageError,
    );
  });
});

describe('PrivacyForm (hemen etkili anahtarlar, WEB-111)', () => {
  it('anahtar yalnız o ayarı ve açılan rızanın kanıtını gönderir; rıza metni ayarın altında', async () => {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items: notices }),
      getUpdateMyPrivacyMockHandler(async (info) => {
        await calls.record(info);
        return { ...off, discoverable: true };
      }),
    );
    renderWithProviders(<PrivacyForm privacy={off} isMinor={false} level={1} />);
    const user = userEvent.setup();
    expect(await screen.findByText('Keşif rıza metni.')).toBeTruthy();
    const discoverable = screen.getByRole('switch', {
      name: 'Şirketler anonim profilimi bulabilsin',
    });
    await user.click(discoverable);
    await waitFor(() => expect(discoverable.getAttribute('aria-checked')).toBe('true'));
    expect(calls.bodies).toEqual([
      {
        discoverable: true,
        consent: {
          discovery_profile: {
            notice_version_id: discovery.notice_version_id,
            text_sha256: discovery.body_sha256,
          },
        },
      },
    ]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
    const levels = screen.getByRole('list', { name: tr.privacy.levels.label });
    expect(within(levels).getAllByRole('listitem')[1]!.getAttribute('aria-current')).toBe('step');
  });

  it('18 yaş altı: rıza aynası anahtarlar kilitli ve nedeni okunur; kulüp anahtarı açık', () => {
    server.use(getListCurrentNoticesMockHandler({ items: notices }));
    renderWithProviders(<PrivacyForm privacy={off} isMinor />);
    const discoverable = screen.getByRole('switch', {
      name: 'Şirketler anonim profilimi bulabilsin',
    }) as HTMLButtonElement;
    expect(discoverable.disabled).toBe(true);
    const reason = document.getElementById(discoverable.getAttribute('aria-describedby')!);
    expect(reason?.textContent).toMatch(/18 yaşından küçükler/);
    expect(
      (
        screen.getByRole('switch', {
          name: tr.privacy.settings.showClubs,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it('Go hatası (minor_restricted) anahtarı eski konumunda bırakır, ileti görünür', async () => {
    server.use(
      getListCurrentNoticesMockHandler({ items: notices }),
      problem('patch', '/api/v1/me/privacy', { code: 'students.minor_restricted', status: 422 }),
    );
    renderWithProviders(<PrivacyForm privacy={off} isMinor={false} />);
    await screen.findByText('Keşif rıza metni.');
    const discoverable = screen.getByRole('switch', {
      name: 'Şirketler anonim profilimi bulabilsin',
    });
    await userEvent.setup().click(discoverable);
    expect((await screen.findByRole('alert')).textContent).toContain('18 yaşından küçükler için');
    expect(discoverable.getAttribute('aria-checked')).toBe('false');
  });
});

describe('PrivacyForm: kişisel öneriler (BE-174)', () => {
  const S = tr.privacy.settings;

  it('seçim hemen gider; yalnız recommendation_choice (rıza kanıtı yok)', async () => {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items: notices }),
      getUpdateMyPrivacyMockHandler(async (info) => {
        await calls.record(info);
        return { ...off, recommendation_choice: 'disabled' };
      }),
    );
    renderWithProviders(<PrivacyForm privacy={off} isMinor={false} />);
    const select = screen.getByRole('combobox', { name: S.recommendation }) as HTMLSelectElement;
    expect(within(select).getByRole('option', { name: 'Varsayılan (açık)' })).toBeTruthy();
    await userEvent.setup().selectOptions(select, 'disabled');
    await waitFor(() => expect(calls.bodies).toEqual([{ recommendation_choice: 'disabled' }]));
  });

  it('18 yaş altında varsayılan kapalı olarak adlandırılır', () => {
    server.use(getListCurrentNoticesMockHandler({ items: notices }));
    renderWithProviders(<PrivacyForm privacy={off} isMinor />);
    const select = screen.getByRole('combobox', { name: S.recommendation });
    expect(
      within(select).getByRole('option', { name: 'Varsayılan (18 yaşından küçükler için kapalı)' }),
    ).toBeTruthy();
  });
});

describe('ConsentsManager', () => {
  const consents: MyConsentsDTO = {
    current: [
      { purpose_code: 'marketing_email', state: 'granted', since: '2026-09-01T10:00:00Z' },
      {
        purpose_code: 'event_sponsor_share',
        scope_id: '0190a000-0000-7000-8000-0000000000e1',
        state: 'granted',
        since: '2026-09-02T10:00:00Z',
      },
    ],
    items: [
      {
        consent_id: '0190a000-0000-7000-8000-0000000000c1',
        purpose_code: 'marketing_email',
        action: 'granted',
        occurred_at: '2026-09-01T10:00:00Z',
      },
    ],
  };

  it('verilmiş izni geri çeker; gizlilik aynası olan amaç orada yönetilir', async () => {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items: notices }),
      getRecordMyConsentMockHandler(async (info) => {
        await calls.record(info);
        return {
          consent_id: '0190a000-0000-7000-8000-0000000000c2',
          purpose_code: 'marketing_email',
          action: 'withdrawn',
          occurred_at: '2026-10-25T10:00:00Z',
        };
      }),
    );
    renderWithProviders(<ConsentsManager consents={consents} audience="student" />);
    const user = userEvent.setup();
    const marketing = (
      await screen.findByRole('heading', { name: 'Kampanya e-postaları' })
    ).closest('article')!;
    await user.click(within(marketing).getByRole('button', { name: 'İzni geri çek' }));
    await waitFor(() =>
      expect(calls.bodies).toEqual([{ action: 'withdrawn', purpose_code: 'marketing_email' }]),
    );
    expect(navigationMock.router.refresh).toHaveBeenCalled();

    const mirrored = screen.getByRole('heading', { name: 'Keşif profili' }).closest('article')!;
    expect(within(mirrored).queryByRole('button')).toBeNull();
    expect(within(mirrored).getByRole('link', { name: 'Gizlilik ayarlarına git' })).toBeTruthy();
  });

  it('vermediği izni gösterilen metnin kanıtıyla verir', async () => {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items: notices }),
      getRecordMyConsentMockHandler(async (info) => {
        await calls.record(info);
        return {
          consent_id: '0190a000-0000-7000-8000-0000000000c3',
          purpose_code: 'marketing_email',
          action: 'granted',
          occurred_at: '2026-10-25T10:00:00Z',
        };
      }),
    );
    renderWithProviders(
      <ConsentsManager consents={{ current: [], items: [] }} audience="student" />,
    );
    const user = userEvent.setup();
    const marketing = (
      await screen.findByRole('heading', { name: 'Kampanya e-postaları' })
    ).closest('article')!;
    await user.click(within(marketing).getByRole('button', { name: 'İzin ver' }));
    await waitFor(() =>
      expect(calls.bodies).toEqual([
        {
          action: 'granted',
          purpose_code: 'marketing_email',
          notice_version_id: marketingConsent.notice_version_id,
          text_sha256: marketingConsent.body_sha256,
        },
      ]),
    );
  });

  it('etkinlik kaydına bağlı izin yalnız geri çekilir (kapsamıyla)', async () => {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items: notices }),
      getRecordMyConsentMockHandler(async (info) => {
        await calls.record(info);
        return {
          consent_id: '0190a000-0000-7000-8000-0000000000c4',
          purpose_code: 'event_sponsor_share',
          action: 'withdrawn',
          occurred_at: '2026-10-25T10:00:00Z',
        };
      }),
    );
    renderWithProviders(<ConsentsManager consents={consents} audience="student" />);
    await screen.findByRole('heading', { name: 'Kampanya e-postaları' });
    const other = screen.getByRole('heading', { name: 'Diğer izinlerin' }).closest('section')!;
    await userEvent.setup().click(within(other).getByRole('button', { name: 'İzni geri çek' }));
    await waitFor(() =>
      expect(calls.bodies).toEqual([
        {
          action: 'withdrawn',
          purpose_code: 'event_sponsor_share',
          scope_id: '0190a000-0000-7000-8000-0000000000e1',
        },
      ]),
    );
  });
});
