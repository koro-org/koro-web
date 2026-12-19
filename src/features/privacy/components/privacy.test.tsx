// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListCurrentNoticesMockHandler,
  getRecordMyConsentMockHandler,
} from '@/lib/api/generated/endpoints/consent/consent.msw';
import { getUpdateMyPrivacyMockHandler } from '@/lib/api/generated/endpoints/students/students.msw';
import type { MyConsentsDTO, NoticeDTO, StudentPrivacyDTO } from '@/lib/api/generated/model';
import { FormMessageError } from '@/lib/forms/problem-fields';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import {
  marketingConsent,
  privacyNotice,
  registrationScopedConsent,
  smsConsentUncollectable,
} from '@/test/fixtures/notices';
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
const push: NoticeDTO = {
  ...marketingConsent,
  notice_version_id: '0190a000-0000-7000-8000-0000000000a3',
  purpose_code: 'marketing_push',
  title: 'Kampanya bildirimleri',
  body_md: 'Bildirim rıza metni.',
  body_sha256: '1'.repeat(64),
};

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
      {
        purpose_code: 'marketing_email',
        state: 'granted',
        since: '2026-09-01T10:00:00Z',
        renewal_required: false,
      },
      {
        purpose_code: 'event_sponsor_share',
        scope_id: '0190a000-0000-7000-8000-0000000000e1',
        state: 'granted',
        since: '2026-09-02T10:00:00Z',
        renewal_required: false,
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
      await screen.findByRole('listitem', { name: 'Kampanya e-postaları' })
    ).closest('li')!;
    await user.click(within(marketing).getByRole('button', { name: 'Geri çek' }));
    await waitFor(() =>
      expect(calls.bodies).toEqual([{ action: 'withdrawn', purpose_code: 'marketing_email' }]),
    );
    expect(navigationMock.router.refresh).toHaveBeenCalled();

    // Ayna amaç (keşif profili) sayfadaki gizlilik anahtarında yönetilir: burada satırı yok.
    expect(screen.queryByText('Keşif profili')).toBeNull();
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
      await screen.findByRole('listitem', { name: 'Kampanya e-postaları' })
    ).closest('li')!;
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
    await screen.findByRole('listitem', { name: 'Kampanya e-postaları' });
    const other = screen.getByRole('listitem', { name: /etkinlik kaydına bağlı/ });
    await userEvent.setup().click(within(other).getByRole('button', { name: 'Geri çek' }));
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

/**
 * Öğrenci doğrulaması yokken (hiç yok ya da düştü) sayfada Görünürlük formu çizilmez; daha önce verilmiş gizlilik
 * aynası rızalar yine de geri çekilebilmeli (WEB-130, KVKK).
 */
describe('Gizlilik aynası rızalar, Görünürlük formu yokken', () => {
  const mirrors = [discovery, contact];
  const granted: MyConsentsDTO = {
    current: mirrors.map((n) => ({
      purpose_code: n.purpose_code!,
      state: 'granted',
      since: '2026-09-01T10:00:00Z',
      renewal_required: false,
    })),
    items: [],
  };

  function recordWithdrawals(items: NoticeDTO[]) {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items }),
      getRecordMyConsentMockHandler(async (info) => {
        await calls.record(info);
        return {
          consent_id: '0190a000-0000-7000-8000-0000000000c6',
          purpose_code: 'discovery_profile',
          action: 'withdrawn',
          occurred_at: '2026-12-18T10:00:00Z',
        };
      }),
    );
    return calls;
  }

  it.each(mirrors)('verilmiş $purpose_code geri çekilir', async (notice) => {
    const calls = recordWithdrawals(notices);
    renderWithProviders(
      <ConsentsManager consents={granted} audience="student" mirroredInForm={false} />,
    );
    const row = await screen.findByRole('listitem', { name: notice.title });
    expect(row.textContent).toContain(tr.privacy.consents.stateOn);
    expect(row.textContent).not.toContain(tr.privacy.consents.verifyToEnable);
    expect(within(row).queryByRole('button', { name: 'İzin ver' })).toBeNull();
    await userEvent.setup().click(within(row).getByRole('button', { name: 'Geri çek' }));
    await waitFor(() =>
      expect(calls.bodies).toEqual([{ action: 'withdrawn', purpose_code: notice.purpose_code }]),
    );
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
  });

  it('rıza metni yürürlükte değilse de geri çekilir', async () => {
    const calls = recordWithdrawals([privacyNotice, marketingConsent]);
    renderWithProviders(
      <ConsentsManager consents={granted} audience="student" mirroredInForm={false} />,
    );
    const row = await screen.findByRole('listitem', { name: 'contact_info_share' });
    await userEvent.setup().click(within(row).getByRole('button', { name: 'Geri çek' }));
    await waitFor(() =>
      expect(calls.bodies).toEqual([{ action: 'withdrawn', purpose_code: 'contact_info_share' }]),
    );
  });

  it('geri çekilmiş ayna rıza "Kapalı" durur, buradan yeniden verilemez', async () => {
    recordWithdrawals(notices);
    const withdrawn: MyConsentsDTO = {
      current: granted.current.map((c) => ({ ...c, state: 'withdrawn' })),
      items: [],
    };
    renderWithProviders(
      <ConsentsManager consents={withdrawn} audience="student" mirroredInForm={false} />,
    );
    for (const { title } of mirrors) {
      const row = await screen.findByRole('listitem', { name: title });
      expect(row.textContent).toContain(tr.privacy.consents.stateOff);
      expect(row.textContent).toContain(tr.privacy.consents.verifyToEnable);
      expect(within(row).queryByRole('button')).toBeNull();
    }
  });

  it('metni artık toplanmayan kapalı izinde de doğrulama notu var (EN)', async () => {
    recordWithdrawals([privacyNotice, marketingConsent]);
    const current = granted.current.map((c) => ({ ...c, state: 'withdrawn' as const }));
    renderWithProviders(
      <ConsentsManager
        consents={{ current, items: [] }}
        audience="student"
        mirroredInForm={false}
      />,
      { locale: 'en' },
    );
    const row = await screen.findByRole('listitem', { name: 'contact_info_share' });
    expect(row.textContent).toContain(en.privacy.consents.verifyToEnable);
  });

  it('form varken verilmiş ayna rıza burada tekrarlanmaz (metni olsa da olmasa da)', async () => {
    for (const items of [notices, [privacyNotice, marketingConsent]]) {
      recordWithdrawals(items);
      const { unmount } = renderWithProviders(
        <ConsentsManager consents={granted} audience="student" />,
      );
      await screen.findByRole('listitem', { name: marketingConsent.title });
      expect(screen.queryByRole('button', { name: 'Geri çek' })).toBeNull();
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
      unmount();
    }
  });
});

/**
 * Kayıt formu isteğe bağlı rızaları sormaz (Q-101, WEB-128): hiç karar verilmemiş amaçların tamamı bu sayfadan
 * verilebilmeli (hesap rızaları "İzinler"de, gizlilik aynaları "Görünürlük"te), her biri gösterilen metnin kanıtıyla.
 */
describe('Hiç karar verilmemiş rızalar (kayıttan sonra)', () => {
  const all = [...notices, push, smsConsentUncollectable, registrationScopedConsent];
  const undecided: MyConsentsDTO = { current: [], items: [] };
  const proof = (n: NoticeDTO) => ({
    notice_version_id: n.notice_version_id,
    text_sha256: n.body_sha256,
  });

  function recordGrants() {
    const consents = recorder();
    const settings = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items: all }),
      getRecordMyConsentMockHandler(async (info) => {
        await consents.record(info);
        return {
          consent_id: '0190a000-0000-7000-8000-0000000000c5',
          purpose_code: 'marketing_email',
          action: 'granted',
          occurred_at: '2026-12-18T10:00:00Z',
        };
      }),
      getUpdateMyPrivacyMockHandler(async (info) => {
        await settings.record(info);
        return off;
      }),
    );
    return { consents, settings };
  }

  it('toplanabilir amaçların hepsi kanıtıyla verilir; toplanamayan ve kayıt kapsamlı amaç çıkmaz', async () => {
    const { consents, settings } = recordGrants();
    renderWithProviders(
      <>
        <PrivacyForm privacy={off} isMinor={false} />
        <ConsentsManager consents={undecided} audience="student" />
      </>,
    );
    const user = userEvent.setup();
    const rows = await screen.findAllByRole('button', { name: 'İzin ver' });
    expect(rows.map((b) => b.closest('li')?.querySelector('[id^=consent-]')?.textContent)).toEqual([
      marketingConsent.title,
      push.title,
    ]);
    expect(screen.queryByText(smsConsentUncollectable.title)).toBeNull();
    expect(screen.queryByText(registrationScopedConsent.title)).toBeNull();

    for (const [i, row] of rows.entries()) {
      await user.click(row);
      await waitFor(() => expect(consents.bodies).toHaveLength(i + 1));
    }
    expect(consents.bodies).toEqual(
      [marketingConsent, push].map((n) => ({
        action: 'granted',
        purpose_code: n.purpose_code,
        ...proof(n),
      })),
    );

    const S = tr.privacy.settings;
    await user.click(screen.getByRole('switch', { name: S.discoverable }));
    await waitFor(() => expect(settings.bodies).toHaveLength(1));
    await user.click(screen.getByRole('switch', { name: S.showContact }));
    await waitFor(() => expect(settings.bodies).toHaveLength(2));
    expect(settings.bodies).toEqual([
      { discoverable: true, consent: { discovery_profile: proof(discovery) } },
      { show_contact_on_grant: true, consent: { contact_info_share: proof(contact) } },
    ]);
  });

  it('öğrenci profili yokken hesap rızaları verilir; kapalı gizlilik izinleri doğrulama notu taşır', async () => {
    const { consents } = recordGrants();
    renderWithProviders(
      <ConsentsManager consents={undecided} audience="student" mirroredInForm={false} />,
    );
    const mirror = await screen.findByRole('listitem', { name: discovery.title });
    expect(within(mirror).queryByRole('button')).toBeNull();
    expect(mirror.textContent).toContain(tr.privacy.consents.verifyToEnable);
    const row = screen.getByRole('listitem', { name: push.title });
    expect(row.textContent).not.toContain(tr.privacy.consents.verifyToEnable);
    await userEvent.setup().click(within(row).getByRole('button', { name: 'İzin ver' }));
    await waitFor(() =>
      expect(consents.bodies).toEqual([
        { action: 'granted', purpose_code: push.purpose_code, ...proof(push) },
      ]),
    );
  });
});

/** Yenilenmesi gereken ticari ileti izni (WEB-148; BE-271 `renewal_required`): izin yalnız kullanıcının tıklamasıyla. */
describe('Yenilenmesi gereken izin', () => {
  const C = tr.privacy.consents;
  const invalid: MyConsentsDTO = {
    current: [
      {
        purpose_code: 'marketing_email',
        state: 'granted',
        since: '2026-09-01T10:00:00Z',
        renewal_required: true,
      },
      {
        purpose_code: 'marketing_push',
        state: 'granted',
        since: '2026-09-01T10:00:00Z',
        renewal_required: false,
      },
    ],
    items: [],
  };
  const renewed: MyConsentsDTO = {
    ...invalid,
    current: invalid.current.map((c) => ({ ...c, renewal_required: false })),
  };

  function record(items: NoticeDTO[]) {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items }),
      getRecordMyConsentMockHandler(async (info) => {
        await calls.record(info);
        return {
          consent_id: '0190a000-0000-7000-8000-0000000000c7',
          purpose_code: 'marketing_email',
          action: 'granted',
          occurred_at: '2026-12-19T10:00:00Z',
        };
      }),
    );
    return calls;
  }

  it('"Açık" görünmez; gösterilen metnin kanıtıyla yeniden verilir, sonra odak satırda kalır', async () => {
    const calls = record([...notices, push]);
    // `router.refresh` sunucudan yeni durumu getirir.
    function Page() {
      const [consents, setConsents] = useState(invalid);
      navigationMock.router.refresh.mockImplementation(() => setConsents(renewed));
      return <ConsentsManager consents={consents} audience="student" />;
    }
    renderWithProviders(<Page />);
    const row = await screen.findByRole('listitem', { name: marketingConsent.title });
    expect(within(row).getByText(C.renewalRequired)).toBeTruthy();
    expect(within(row).getByText(C.stateInvalid)).toBeTruthy();
    expect(within(row).queryByText(C.stateOn)).toBeNull();
    expect(within(row).queryByRole('checkbox')).toBeNull();
    expect(within(row).getByText(marketingConsent.body_md)).toBeTruthy();
    // Geçerli izin etkilenmez.
    const valid = screen.getByRole('listitem', { name: push.title });
    expect(within(valid).getByText(C.stateOn)).toBeTruthy();
    expect(within(valid).queryByRole('button', { name: C.renew })).toBeNull();
    expect(calls.bodies).toEqual([]);

    await userEvent.setup().click(within(row).getByRole('button', { name: C.renew }));
    expect(await within(row).findByText(C.stateOn)).toBeTruthy();
    expect(calls.bodies).toEqual([
      {
        action: 'granted',
        purpose_code: 'marketing_email',
        notice_version_id: marketingConsent.notice_version_id,
        text_sha256: marketingConsent.body_sha256,
      },
    ]);

    expect(within(row).queryByText(C.renewalRequired)).toBeNull();
    expect(document.activeElement).toBe(within(row).getByRole('button', { name: C.withdraw }));
  });

  it('yenilemeden geri çekilebilir', async () => {
    const calls = record([...notices, push]);
    renderWithProviders(<ConsentsManager consents={invalid} audience="student" />);
    const row = await screen.findByRole('listitem', { name: marketingConsent.title });
    await userEvent.setup().click(within(row).getByRole('button', { name: C.withdraw }));
    await waitFor(() =>
      expect(calls.bodies).toEqual([{ action: 'withdrawn', purpose_code: 'marketing_email' }]),
    );
  });

  it('metni toplanamıyorsa yenileme önerilmez; durum yine "Geçerli değil", geri çekme açık', async () => {
    record([privacyNotice, push]);
    renderWithProviders(<ConsentsManager consents={invalid} audience="student" />);
    const row = await screen.findByRole('listitem', { name: 'marketing_email' });
    expect(within(row).getByText(C.stateInvalid)).toBeTruthy();
    expect(within(row).queryByText(C.renewalRequired)).toBeNull();
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([C.withdraw]);
  });
});
