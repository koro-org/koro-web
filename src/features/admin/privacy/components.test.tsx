// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminListNoticesMockHandler,
  getAdminPublishNoticeMockHandler,
} from '@/lib/api/generated/endpoints/consent/consent.msw';
import {
  getAdminApproveDataRequestMockHandler,
  getAdminCompleteDataRequestMockHandler,
  getAdminDownloadDataExportMockHandler,
  getAdminListBreachesMockHandler,
  getAdminUpdateBreachMockHandler,
  getAdminUpdateDataRequestMockHandler,
  getAdminUpdateRetentionPolicyMockHandler,
} from '@/lib/api/generated/endpoints/kvkk/kvkk.msw';
import {
  getGetTalentReportMockHandler,
  getReverseTalentPointEventMockHandler,
} from '@/lib/api/generated/endpoints/talent/talent.msw';
import type {
  BreachDTO,
  DsrAdminDTO,
  RetentionPolicyDTO,
  TalentReportDTO,
} from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { TalentSubjectReport } from '../talent/components/talent-report';
import { BreachList } from './breaches/components/breach-list';
import { DsrActions, type DsrActionFields } from './dsr/components/dsr-actions';
import { NoticeHistory } from './notices/components/notice-history';
import { NoticeTransition } from './notices/components/notice-transition';
import { RetentionPolicies } from './retention/components/retention-policies';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const ME = '0190a000-0000-7000-8000-0000000000a1';
const OTHER = '0190a000-0000-7000-8000-0000000000a2';
const SUBJECT = '0190a000-0000-7000-8000-0000000000a3';
const DSR_ID = '0190a000-0000-7000-8000-0000000000d1';

const dsrFields = (over: Partial<DsrActionFields> = {}): DsrActionFields => ({
  dsr_id: DSR_ID,
  status: 'in_progress',
  type: 'erasure',
  user_id: SUBJECT,
  identity_verified_at: '2026-10-02T09:00:00Z',
  export_available: false,
  response_summary: 'Hesabınız silinecek.',
  ...over,
});

const dsrDto = (over: Partial<DsrAdminDTO> = {}): DsrAdminDTO => ({
  ...dsrFields(),
  channel: 'in_app',
  received_at: '2026-10-01T09:00:00Z',
  due_at: '2026-10-31T09:00:00Z',
  days_left: 5,
  created_at: '2026-10-01T09:00:00Z',
  updated_at: '2026-10-02T09:00:00Z',
  ...over,
});

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  navigationMock.router.push.mockClear();
  vi.mocked(hardNavigate).mockReset();
});

describe('DsrActions', () => {
  it('silme başvurusunu tamamlama: açık onay kapısı + yeniden doğrulama, anahtarla', async () => {
    const requests: Request[] = [];
    server.use(
      getAdminCompleteDataRequestMockHandler(async ({ request }) => {
        requests.push(request.clone());
        return dsrDto({ status: 'completed' });
      }),
    );
    renderWithProviders(
      <DsrActions dsr={dsrFields()} etag='"v1"' me={ME} roles={['dpo']} reauth="password" />,
    );
    expect(screen.getByText(/hesabı kapatılır, bütün oturumları hemen sonlandırılır/)).toBeTruthy();
    expect(screen.queryByLabelText('Başvurana yanıt')).toBeNull();
    const u = userEvent.setup();
    await u.click(screen.getByLabelText('Sonucunu okudum; başvuruyu tamamlamak istiyorum.'));
    expect((screen.getByLabelText('Başvurana yanıt') as HTMLTextAreaElement).value).toBe(
      'Hesabınız silinecek.',
    );
    await u.click(screen.getByRole('button', { name: 'Yanıtla ve tamamla' }));
    expect(requests).toHaveLength(0);
    await u.type(screen.getByLabelText('Mevcut parolan'), 'gizli-parola');
    await u.click(screen.getByRole('button', { name: 'Yanıtla ve tamamla' }));
    expect(await screen.findByText(/Başvuru tamamlandı/)).toBeTruthy();
    expect(await requests[0]!.json()).toEqual({
      response_summary: 'Hesabınız silinecek.',
      reauth: { password: 'gizli-parola' },
    });
    expect(requests[0]!.headers.get('Idempotency-Key')).toBeTruthy();
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('kimlik doğrulanmadan tamamlama yok; güncelleme If-Match + yalnız değişenler + üstlenme', async () => {
    const requests: Request[] = [];
    server.use(
      getAdminUpdateDataRequestMockHandler(async ({ request }) => {
        requests.push(request.clone());
        return dsrDto();
      }),
    );
    renderWithProviders(
      <DsrActions
        dsr={dsrFields({ identity_verified_at: undefined, type: 'access' })}
        etag='"v1"'
        me={ME}
        roles={['dpo']}
        reauth="password"
      />,
    );
    expect(screen.getByText(/kimliğinin doğrulandığı anı kaydet/)).toBeTruthy();
    expect(screen.queryByText('Başvuruyu yanıtla ve tamamla')).toBeNull();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Başvuruyu işle' }));
    await u.click(screen.getByLabelText('Başvuruyu üstlen'));
    fireEvent.change(screen.getByLabelText('Kimliğin doğrulandığı an'), {
      target: { value: '2026-10-05T14:30' },
    });
    await u.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText('Başvuru güncellendi.')).toBeTruthy();
    expect(requests[0]!.headers.get('If-Match')).toBe('"v1"');
    expect(await requests[0]!.json()).toEqual({
      identity_verified_at: '2026-10-05T11:30:00.000Z',
      assigned_to: ME,
    });
  });

  it('dört göz: ilk onayı veren ikinci onayı göremez; başka onaycı (pad) verebilir', async () => {
    const awaiting = dsrFields({
      type: 'profiling_access',
      status: 'awaiting_second_approval',
      first_approver: ME,
    });
    const view = renderWithProviders(
      <DsrActions dsr={awaiting} etag='"v1"' me={ME} roles={['dpo']} reauth="totp" />,
    );
    expect(screen.getByText(/Birinci onayı sen verdin/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'İkinci onayı ver' })).toBeNull();
    view.unmount();

    const bodies: unknown[] = [];
    server.use(
      getAdminApproveDataRequestMockHandler(async ({ request }) => {
        bodies.push(await request.json());
        return dsrDto({ status: 'in_progress' });
      }),
    );
    renderWithProviders(
      <DsrActions
        dsr={{ ...awaiting, first_approver: OTHER }}
        etag='"v1"'
        me={ME}
        roles={['platform_admin']}
        reauth="totp"
      />,
    );
    expect(screen.queryByRole('button', { name: 'Başvuruyu işle' })).toBeNull();
    expect(screen.queryByText('Başvuruyu reddet')).toBeNull();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'İkinci onayı ver' }));
    await u.click(screen.getByRole('button', { name: 'Evet: İkinci onayı ver' }));
    expect(await screen.findByText('Onay kaydedildi.')).toBeTruthy();
    expect(bodies).toEqual([{ stage: 'second' }]);
  });

  it('dışa aktarma dosyası yalnız tıklanınca, önbelleksiz açılır', async () => {
    server.use(
      getAdminDownloadDataExportMockHandler({
        url: 'https://s3.koro.example/export.zip?sig=x',
        expires_at: '2026-10-26T10:05:00Z',
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(
      <DsrActions
        dsr={dsrFields({ status: 'completed', type: 'export', export_available: true })}
        etag='"v1"'
        me={ME}
        roles={['dpo']}
        reauth="password"
      />,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Dışa aktarma dosyasını indir' }));
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('https://s3.koro.example/export.zip?sig=x'),
    );
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('kendi başvurusu: işlem yok', () => {
    renderWithProviders(
      <DsrActions
        dsr={dsrFields({ user_id: ME })}
        etag='"v1"'
        me={ME}
        roles={['dpo']}
        reauth="password"
      />,
    );
    expect(screen.getByText(/Personel kendi başvurusunu işleyemez/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('NoticeTransition', () => {
  it('kullanım koşulları yayını: herkesin kabul kapısına düşeceği açıkça söylenir, onaydan sonra kanıtla', async () => {
    const requests: Request[] = [];
    server.use(
      getAdminPublishNoticeMockHandler(async ({ request }) => {
        requests.push(request.clone());
        return {
          notice_version_id: 'n1',
          kind: 'terms_of_use',
          audience: 'all',
          locale: 'tr-TR',
          version: '2026.10.26',
          title: 'Kullanım koşulları',
          body_md: 'Metin',
          body_sha256: 'x',
          status: 'published',
        };
      }),
    );
    renderWithProviders(
      <NoticeTransition
        notice={{ notice_version_id: 'n1', status: 'draft', kind: 'terms_of_use' }}
        reauth="totp"
      />,
    );
    expect(screen.getByText(/KULLANIM KOŞULLARI sürümü/)).toBeTruthy();
    expect(screen.getByText(/e-posta gider/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yayımla' })).toBeNull();
    const u = userEvent.setup();
    await u.click(
      screen.getByLabelText('Yayının sonucunu okudum; bu sürümü yayımlamak istiyorum.'),
    );
    await u.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await u.click(screen.getByRole('button', { name: 'Yayımla' }));
    expect(await screen.findByText(/Sürüm yayımlandı/)).toBeTruthy();
    expect(await requests[0]!.json()).toEqual({ reauth: { totp_code: '123456' } });
    expect(requests[0]!.headers.get('Idempotency-Key')).toBeTruthy();
  });

  it('diğer metinlerde genel yayın uyarısı; emekli sürümde işlem yok', () => {
    const view = renderWithProviders(
      <NoticeTransition
        notice={{ notice_version_id: 'n2', status: 'draft', kind: 'privacy_notice' }}
        reauth="totp"
      />,
    );
    expect(screen.queryByText(/KULLANIM KOŞULLARI/)).toBeNull();
    expect(screen.getByText(/bu metin gösterilmeye başlar/)).toBeTruthy();
    view.unmount();
    renderWithProviders(
      <NoticeTransition
        notice={{ notice_version_id: 'n3', status: 'retired', kind: 'privacy_notice' }}
        reauth="totp"
      />,
    );
    expect(screen.getByText(/Emekli sürüm değiştirilemez/)).toBeTruthy();
  });
});

describe('RetentionPolicies', () => {
  const policy: RetentionPolicyDTO = {
    code: 'audit_events',
    owner_module: 'audit',
    target: 'audit_events',
    period: 'P2Y',
    anchor: 'created_at',
    method: 'hard_delete',
    legal_basis: 'Teknik rapor §8.3',
    legal_approved: false,
    enabled: true,
    description_tr: 'Denetim kayıtları',
    sweeper_registered: true,
    updated_at: '2026-10-01T09:00:00Z',
    etag: '"p1"',
  };

  it('onaysız politika yalnız deneme; onay referans ister, düzenleme açık onaylı ve If-Match’li', async () => {
    const requests: Request[] = [];
    server.use(
      getAdminUpdateRetentionPolicyMockHandler(async ({ request }) => {
        requests.push(request.clone());
        return { ...policy, legal_approved: true, approved_ref: 'HK-1' };
      }),
    );
    renderWithProviders(<RetentionPolicies policies={[policy]} reauth="password" canManage />);
    expect(screen.getByText(/Yalnız deneme: hukuk onayı yok/)).toBeTruthy();
    expect(screen.getByText(/2 yıl/)).toBeTruthy();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Düzenle' }));
    expect(screen.queryByLabelText('Onay referansı')).toBeNull();
    await u.click(
      screen.getByLabelText('İmha sonuçlarını okudum; politikayı değiştirmek istiyorum.'),
    );
    await u.click(screen.getByLabelText('Hukuk onaylı'));
    await u.type(screen.getByLabelText('Mevcut parolan'), 'gizli-parola');
    await u.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(requests).toHaveLength(0);
    await u.type(screen.getByLabelText('Onay referansı'), 'HK-1');
    await u.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText('audit_events politikası güncellendi.')).toBeTruthy();
    expect(requests[0]!.headers.get('If-Match')).toBe('"p1"');
    expect(await requests[0]!.json()).toEqual({
      legal_approved: true,
      approved_ref: 'HK-1',
      reauth: { password: 'gizli-parola' },
    });
  });
});

describe('BreachList', () => {
  const breach: BreachDTO = {
    breach_id: '0190a000-0000-7000-8000-0000000000b1',
    title: 'Yanlış alıcıya e-posta',
    detected_at: '2026-10-25T08:00:00Z',
    authority_deadline_at: '2026-10-28T08:00:00Z',
    controller_deadline_at: '2026-10-26T08:00:00Z',
    authority_hours_left: 50,
    controller_hours_left: -1,
    data_categories: ['contact'],
    description: 'Toplu e-posta yanlış listeye gitti.',
    status: 'open',
    owner_user_id: ME,
    created_at: '2026-10-25T08:10:00Z',
    updated_at: '2026-10-25T08:10:00Z',
    etag: '"b1"',
  };

  it('süreler Go’nun değerlerinden; kapatma açık onay + soru + If-Match', async () => {
    const requests: Request[] = [];
    server.use(
      getAdminUpdateBreachMockHandler(async ({ request }) => {
        requests.push(request.clone());
        return { ...breach, status: 'closed', closed_at: '2026-10-26T10:00:00Z' };
      }),
    );
    renderWithProviders(<BreachList params={{}} first={{ items: [breach] }} me={ME} />);
    const item = screen.getByRole('article', { name: /Yanlış alıcıya e-posta/ });
    expect(within(item).getByText(/50 saat kaldı/)).toBeTruthy();
    expect(within(item).getByText('Bildirilmedi, süre 1 saat geçti')).toBeTruthy();
    const u = userEvent.setup();
    expect(within(item).queryByRole('button', { name: 'Kaydı kapat' })).toBeNull();
    await u.click(within(item).getByLabelText('Kaydı kapatmak istiyorum.'));
    await u.click(within(item).getByRole('button', { name: 'Kaydı kapat' }));
    await u.click(within(item).getByRole('button', { name: 'Evet: Kaydı kapat' }));
    expect(await screen.findByText('İhlal kaydı kapatıldı.')).toBeTruthy();
    expect(requests[0]!.headers.get('If-Match')).toBe('"b1"');
    expect(await requests[0]!.json()).toEqual({ status: 'closed' });
  });

  it('devam sayfası aynı süzgeç + imleçle; kapanmış kayıtta bildirilmeden kapandı (BE-129)', async () => {
    const urls: URL[] = [];
    server.use(
      getAdminListBreachesMockHandler(({ request }) => {
        urls.push(new URL(request.url));
        return {
          items: [
            {
              ...breach,
              breach_id: '0190a000-0000-7000-8000-0000000000b2',
              title: 'Eski ihlal',
              status: 'closed',
              closed_at: '2026-10-20T08:00:00Z',
              authority_hours_left: undefined,
              controller_hours_left: undefined,
            },
          ],
        };
      }),
    );
    renderWithProviders(
      <BreachList
        params={{ status: 'closed' }}
        first={{ items: [breach], next_cursor: 'c2' }}
        me={ME}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    const old = await screen.findByRole('article', { name: /Eski ihlal/ });
    expect(within(old).getByText("Kurul'a bildirilmeden kapatıldı")).toBeTruthy();
    expect(within(old).getByText('Veri sorumlusuna bildirilmeden kapatıldı')).toBeTruthy();
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
      status: 'closed',
      limit: '25',
      cursor: 'c2',
    });
  });
});

describe('TalentSubjectReport', () => {
  const report = (over: Partial<TalentReportDTO> = {}): TalentReportDTO => ({
    user_id: SUBJECT,
    band: 2,
    score_cp: 1234,
    pct_final_bp: 8100,
    cohort: 'global',
    n_signals: 2,
    top_contributors: [{ signal_code: 'event_checkin', value_cp: 300 }],
    config_version: '0190a000-0000-7000-8000-0000000000c1',
    computed_at: '2026-10-26T01:00:00Z',
    collection_enabled: true,
    activity_ranking_choice: 'default',
    categories: [{ category: 'participation', points_cp: 300, signals: 1 }],
    signals: [
      {
        point_event_id: '0190a000-0000-7000-8000-0000000000e1',
        signal_code: 'event_checkin',
        category: 'participation',
        points_cp: 300,
        raw_points_cp: 300,
        capped: false,
        reason_code: 'checkin',
        occurred_at: '2026-10-20T10:00:00Z',
        source_ref: { type: 'checkin', id: '0190a000-0000-7000-8000-0000000000f1' },
        config_version_id: '0190a000-0000-7000-8000-0000000000c1',
      },
    ],
    neutralizations: [],
    generated_at: '2026-10-26T09:00:00Z',
    ...over,
  });

  it('okuma gerekçe başlığıyla (UTF-8), kimlik yalnız bellekte; ters kayıt aynı gerekçeyle ve rapor yeniden okunur', async () => {
    const reads: Request[] = [];
    const writes: Request[] = [];
    server.use(
      getGetTalentReportMockHandler(({ request }) => {
        reads.push(request.clone());
        return report();
      }),
      getReverseTalentPointEventMockHandler(async ({ request }) => {
        writes.push(request.clone());
        return report().signals[0]!;
      }),
    );
    renderWithProviders(<TalentSubjectReport reauth="password" />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Erişim gerekçesi'), 'İtiraz incelemesi, başvuru DSR-12');
    await u.type(screen.getByLabelText('Öznenin kullanıcı kimliği'), SUBJECT.toUpperCase());
    await u.click(screen.getByRole('button', { name: 'Raporu oku' }));
    expect(await screen.findByText(SUBJECT)).toBeTruthy();
    expect(new URL(reads[0]!.url).pathname).toBe(`/api/v1/admin/talent/subjects/${SUBJECT}/report`);
    const reason = `UTF-8''${encodeURIComponent('İtiraz incelemesi, başvuru DSR-12')}`;
    expect(reads[0]!.headers.get('X-Koro-Access-Reason')).toBe(reason);
    expect(window.location.search).toBe('');
    expect(navigationMock.router.push).not.toHaveBeenCalled();

    await u.click(screen.getByRole('button', { name: 'Ters kayıtla düzelt' }));
    await u.type(screen.getByLabelText('Neden yanlış'), 'Check-in yanlış etkinliğe yazılmış');
    await u.type(screen.getByLabelText('Mevcut parolan'), 'gizli-parola');
    await u.click(screen.getByRole('button', { name: 'Ters kaydı ekle' }));
    expect(await screen.findByText(/Ters kayıt eklendi/)).toBeTruthy();
    expect(writes[0]!.headers.get('X-Koro-Access-Reason')).toBe(reason);
    expect(writes[0]!.headers.get('Idempotency-Key')).toBeTruthy();
    expect(await writes[0]!.json()).toEqual({
      reason: 'Check-in yanlış etkinliğe yazılmış',
      reauth: { password: 'gizli-parola' },
    });
    await vi.waitFor(() => expect(reads).toHaveLength(2));
  });

  it('bayrak kapalı (404): durum yazılır, rapor yok', async () => {
    server.use(
      problem('get', '/api/v1/admin/talent/subjects/:id/report', {
        code: 'not_found',
        status: 404,
      }),
    );
    renderWithProviders(<TalentSubjectReport reauth="password" />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Erişim gerekçesi'), 'Rutin denetim kontrolu');
    await u.type(screen.getByLabelText('Öznenin kullanıcı kimliği'), SUBJECT);
    await u.click(screen.getByRole('button', { name: 'Raporu oku' }));
    expect(await screen.findByText(/Talent denetçi uçları kapalı/)).toBeTruthy();
    expect(screen.queryByText('Bant')).toBeNull();
  });

  it('kimlik biçimi denetlenir: istek yok', async () => {
    const spy = vi.fn();
    server.use(
      http.get('*/api/v1/admin/talent/subjects/:id/report', () => {
        spy();
        return HttpResponse.json(report());
      }),
    );
    renderWithProviders(<TalentSubjectReport reauth="password" />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Erişim gerekçesi'), 'Rutin denetim kontrolu');
    await u.type(screen.getByLabelText('Öznenin kullanıcı kimliği'), 'ada@example.com');
    await u.click(screen.getByRole('button', { name: 'Raporu oku' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('NoticeHistory (adminListNotices, BE-129)', () => {
  it('taslak ve emekli sürümler listelenir; devam sayfası aynı süzgeç + imleçle', async () => {
    const urls: URL[] = [];
    server.use(
      getAdminListNoticesMockHandler(({ request }) => {
        urls.push(new URL(request.url));
        return {
          items: [
            {
              notice_version_id: '0190a000-0000-7000-8000-0000000000n2',
              kind: 'privacy_notice',
              audience: 'student',
              locale: 'tr-TR',
              version: '2026.01.01',
              title: 'Eski aydınlatma metni',
              body_sha256: 'b'.repeat(64),
              status: 'retired',
              created_at: '2026-01-01T08:00:00Z',
              published_at: '2026-01-02T08:00:00Z',
              retired_at: '2026-10-01T08:00:00Z',
            },
          ],
        };
      }),
    );
    renderWithProviders(
      <NoticeHistory
        params={{ kind: 'privacy_notice' }}
        first={{
          items: [
            {
              notice_version_id: '0190a000-0000-7000-8000-0000000000n1',
              kind: 'privacy_notice',
              audience: 'all',
              locale: 'tr-TR',
              version: '2026.10.26',
              title: 'Yeni aydınlatma taslağı',
              body_sha256: 'a'.repeat(64),
              status: 'draft',
              created_at: '2026-10-26T08:00:00Z',
            },
          ],
          next_cursor: 'c2',
        }}
      />,
    );
    const draft = screen.getByRole('link', { name: 'Yeni aydınlatma taslağı' });
    expect(draft.getAttribute('href')).toMatch(/0190a000-0000-7000-8000-0000000000n1$/);
    expect(screen.getByText(/Taslak/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('link', { name: 'Eski aydınlatma metni' })).toBeTruthy();
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
      kind: 'privacy_notice',
      limit: '25',
      cursor: 'c2',
    });
  });
});
