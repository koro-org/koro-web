// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminModerateOrgMockHandler,
  getAdminModeratePostMockHandler,
  getAdminResolveReportMockHandler,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import {
  getAdminGetReportedInquiryMockHandler,
  getAdminGetReportedMessagesMockHandler,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import type {
  AdminReportDTO,
  ReportedMessagesDTO,
  ReportedOrgDTO,
  ReportedOrgSnapshotDTO,
  ReportedPostDTO,
  ReportedSnapshotDTO,
} from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { changedOrgProfileFields, changedPostContentFields, editedAfterSnapshot } from '../model';
import { ModerateOrgForm, ModeratePostForm } from './moderation-forms';
import { ReportDetail } from './report-detail';
import { ReportList } from './report-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ME = '0190a000-0000-7000-8000-0000000000a1';
const POST = '0190a000-0000-7000-8000-0000000000p1';
const ORG = '0190a000-0000-7000-8000-0000000000o1';
const REPORT = '0190a000-0000-7000-8000-0000000000f1';

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('ModeratePostForm', () => {
  it('onay bekleyen gönderide yalnız onayla/kaldır; gerekçe kodu sözleşmedeki nedenlerden', async () => {
    const bodies = recorder();
    server.use(
      getAdminModeratePostMockHandler(async (info) => {
        await bodies.record(info);
        return {
          post_id: POST,
          status: 'removed',
          moderation_action: {
            moderation_action_id: 'm1',
            action: 'remove',
            actor_user_id: ME,
            reason_code: 'spam',
            target_id: POST,
            target_type: 'post',
            created_at: '2026-10-26T10:00:00Z',
          },
        };
      }),
    );
    const onDone = vi.fn();
    renderWithProviders(
      <ModeratePostForm
        id="m"
        postId={POST}
        status="pending_review"
        reportId={REPORT}
        onDone={onDone}
      />,
    );
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual([
      'approve',
      'remove',
    ]);
    const u = userEvent.setup();
    await u.click(screen.getByRole('radio', { name: 'Kaldır' }));
    await u.selectOptions(screen.getByLabelText('Gerekçe'), 'spam');
    await u.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(bodies.bodies).toEqual([{ action: 'remove', reason_code: 'spam', report_id: REPORT }]);
  });
});

describe('ModerateOrgForm', () => {
  it('kısıtlama bitiş zamanı ister; paylaşımı durdurma yalnız ipucu varsa', async () => {
    const bodies = recorder();
    server.use(
      getAdminModerateOrgMockHandler(async (info) => {
        await bodies.record(info);
        return {
          org_id: ORG,
          trust_level: 'restricted',
          moderation_action: {
            moderation_action_id: 'm2',
            action: 'restrict_org',
            actor_user_id: ME,
            reason_code: 'spam',
            target_id: ORG,
            target_type: 'org',
            created_at: '2026-10-26T10:00:00Z',
          },
        };
      }),
    );
    const onDone = vi.fn();
    renderWithProviders(<ModerateOrgForm id="o" orgId={ORG} canSuspend={false} onDone={onDone} />);
    expect(screen.queryByRole('radio', { name: 'Paylaşımı durdur' })).toBeNull();
    const u = userEvent.setup();
    await u.click(screen.getByRole('radio', { name: 'Kısıtla' }));
    await u.selectOptions(screen.getByLabelText('Gerekçe'), 'spam');
    await u.click(screen.getByRole('button', { name: 'Moderasyon kararını kaydet' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(bodies.bodies).toEqual([]);
    await u.type(screen.getByLabelText('Kısıtlama bitişi'), '2026-11-30T18:00');
    await u.click(screen.getByRole('button', { name: 'Moderasyon kararını kaydet' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(bodies.bodies).toEqual([
      { action: 'restrict_org', reason_code: 'spam', restricted_until: '2026-11-30T15:00:00.000Z' },
    ]);
  });
});

const report = (over: Partial<AdminReportDTO> = {}): AdminReportDTO => ({
  report_id: REPORT,
  reason: 'scam_or_misleading_job',
  status: 'open',
  reporter_user_id: '0190a000-0000-7000-8000-0000000000u9',
  target_type: 'post',
  target_id: POST,
  created_at: '2026-10-25T10:00:00Z',
  updated_at: '2026-10-25T10:00:00Z',
  details: 'Ücret talep ediyorlar',
  target: {
    type: 'post',
    open_reports: 3,
    trust_level: 'new',
    org_status: 'active',
    org: { org_id: ORG, name: 'Örnek Şirket', slug: 'ornek', kind: 'company', verified: false },
    post: {
      post_id: POST,
      title: 'Staj ilanı',
      status: 'hidden',
      kind: 'opportunity_call',
      audience_kind: 'public',
      commercial_flag: false,
      body_text: 'Başvuru ücreti 500 TL',
      media: [],
      dropped_media: [],
    },
  },
  ...over,
});

describe('ReportDetail', () => {
  it('işlem yapıldı kapanışı bağlı karar ister (Go 409 çevrilir); moderatör şikâyet edeni göremez', async () => {
    server.use(
      problem('post', `/api/v1/admin/reports/${REPORT}/resolve`, {
        status: 409,
        code: 'feed.moderation_action_required',
      }),
    );
    renderWithProviders(
      <ReportDetail report={report()} me={ME} canSuspendOrg={false} canReadUsers={false} />,
    );
    expect(screen.getByText('Rolün kullanıcı hesaplarını görmeye yetmiyor')).toBeTruthy();
    expect(screen.getByText('Başvuru ücreti 500 TL')).toBeTruthy();
    const resolve = screen.getByRole('region', { name: 'Şikâyeti sonuçlandır' });
    const u = userEvent.setup();
    await u.click(within(resolve).getByRole('radio', { name: 'İşlem yapıldı' }));
    await u.click(within(resolve).getByRole('button', { name: 'Kaydet' }));
    expect(
      await within(resolve).findByText(/önce bu şikâyete bağlı bir moderasyon kararı/),
    ).toBeTruthy();
  });

  it('incelemeye alırken kendine atar; kapalı şikâyette form yok', async () => {
    const bodies = recorder();
    server.use(
      getAdminResolveReportMockHandler(async (info) => {
        await bodies.record(info);
        return report({ status: 'in_review', assigned_to: ME });
      }),
    );
    const { unmount } = renderWithProviders(
      <ReportDetail report={report()} me={ME} canSuspendOrg={false} canReadUsers />,
    );
    const resolve = screen.getByRole('region', { name: 'Şikâyeti sonuçlandır' });
    const u = userEvent.setup();
    await u.click(within(resolve).getByRole('radio', { name: 'İncelemeye al' }));
    await u.click(within(resolve).getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText('Şikâyet incelemeye alındı.')).toBeTruthy();
    expect(bodies.bodies).toEqual([{ status: 'in_review', assign_to_me: true }]);
    unmount();
    renderWithProviders(
      <ReportDetail report={report({ status: 'dismissed' })} me={ME} canSuspendOrg canReadUsers />,
    );
    expect(screen.queryByRole('region', { name: 'Şikâyeti sonuçlandır' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kararı kaydet' })).toBeNull();
  });

  it('gönderinin güncel ve düzenlemeyle kaldırılan görselleri (BE-158): ayrı bölüm, düşme zamanı, 5 dk adres', () => {
    const base = report().target!;
    renderWithProviders(
      <ReportDetail
        report={report({
          target: {
            ...base,
            post: {
              ...base.post!,
              edited_at: '2026-10-26T08:00:00Z',
              media: [
                {
                  file_id: 'f-now',
                  alt_text: 'Afiş',
                  url: 'https://s3.koro.example/media/now.png?X-Amz-Signature=a',
                },
              ],
              dropped_media: [
                {
                  file_id: 'f-old',
                  alt_text: 'Eski afiş',
                  url: 'https://s3.koro.example/media/old.png?X-Amz-Signature=b',
                  dropped_at: '2026-10-26T08:00:00Z',
                },
                { file_id: 'f-gone', dropped_at: '2026-10-26T08:05:00Z' },
              ],
            },
          },
        })}
        me={ME}
        canSuspendOrg={false}
        canReadUsers={false}
      />,
    );
    expect(screen.getByText('Son düzenleme')).toBeTruthy();
    const current = screen.getByRole('list', { name: 'Gönderideki görseller' });
    expect(within(current).getByText(/Afiş/)).toBeTruthy();
    const dropped = screen.getByRole('region', { name: 'Düzenlemeyle kaldırılan görseller' });
    const items = within(dropped).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]!.textContent).toContain('Eski afiş');
    expect(items[0]!.textContent).toContain('kaldırıldı:');
    expect(within(items[0]!).getByRole('link').getAttribute('href')).toBe(
      'https://s3.koro.example/media/old.png?X-Amz-Signature=b',
    );
    expect(items[1]!.textContent).toContain('2. görsel (açıklama yok)');
    expect(within(items[1]!).queryByRole('link')).toBeNull();
    expect(screen.getByRole('button', { name: 'Bağlantıları yenile' })).toBeTruthy();
  });

  it('görselsiz gönderide görsel bölümü yok', () => {
    renderWithProviders(
      <ReportDetail report={report()} me={ME} canSuspendOrg={false} canReadUsers={false} />,
    );
    expect(screen.queryByRole('region', { name: 'Düzenlemeyle kaldırılan görseller' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bağlantıları yenile' })).toBeNull();
  });
});

describe('ReportDetail — kuruluş şikâyeti (BE-180)', () => {
  const orgReport = (org: Partial<ReportedOrgDTO> = {}) =>
    report({
      target_type: 'org',
      target_id: ORG,
      target: {
        type: 'org',
        open_reports: 1,
        trust_level: 'new',
        org_status: 'active',
        org: { org_id: ORG, name: 'Yeni Ad', slug: 'ornek', kind: 'club', verified: false, ...org },
      },
    });
  const draw = (r: AdminReportDTO) =>
    renderWithProviders(<ReportDetail report={r} me={ME} canSuspendOrg canReadUsers={false} />);
  const snapshot = (over: Partial<ReportedOrgSnapshotDTO> = {}): ReportedOrgSnapshotDTO => ({
    name: 'Eski Ad',
    taken_at: '2026-10-25T10:00:00Z',
    ...over,
  });

  it('şikâyet anındaki profil ve güncel profil yan yana; yalnız değişen alan işaretli', () => {
    draw(
      orgReport({
        description: 'Aynı açıklama',
        website_url: 'https://yeni.example/',
        social_links: { instagram: 'https://instagram.example/ayni' },
        logo_file_id: 'f-new',
        logo_url: 'https://s3.koro.example/media/new.png?X-Amz-Signature=a',
        reported_snapshot: snapshot({
          description: 'Aynı açıklama',
          website_url: 'https://eski.example/',
          social_links: { instagram: 'https://instagram.example/ayni' },
          logo_file_id: 'f-old',
          logo_url: 'https://s3.koro.example/media/old.png?X-Amz-Signature=b',
        }),
      }),
    );
    const then = screen.getByRole('region', { name: 'Şikâyet anındaki profil' });
    expect(within(then).getByText('Eski Ad')).toBeTruthy();
    expect(within(then).getByText('https://eski.example/')).toBeTruthy();
    expect(
      within(then)
        .getByRole('link', { name: 'Şikâyet anındaki logoyu yeni sekmede aç' })
        .getAttribute('href'),
    ).toBe('https://s3.koro.example/media/old.png?X-Amz-Signature=b');
    expect(within(then).queryByText('Değişti')).toBeNull();

    const now = screen.getByRole('region', { name: 'Güncel profil' });
    expect(within(now).getByText('Yeni Ad')).toBeTruthy();
    const marked = within(now)
      .getAllByText('Değişti')
      .map((badge) => badge.closest('dt')!.firstChild!.textContent);
    expect(marked).toEqual(['Ad', 'Web sitesi', 'Logo']);
    expect(within(now).getByRole('link', { name: 'Güncel logoyu yeni sekmede aç' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bağlantıları yenile' })).toBeTruthy();
  });

  it('web sitesi ve sosyal bağlantılar tıklanamaz; yön karakteri zararsızlaştırılır', () => {
    draw(
      orgReport({
        website_url: 'https://kotu.example/\u202eyol',
        social_links: { x: 'https://x.example/kotu' },
        reported_snapshot: snapshot({
          website_url: 'https://kotu.example/eski',
          social_links: { instagram: 'https://instagram.example/eski' },
        }),
      }),
    );
    const then = screen.getByRole('region', { name: 'Şikâyet anındaki profil' });
    const now = screen.getByRole('region', { name: 'Güncel profil' });
    expect(within(then).getByText('https://instagram.example/eski')).toBeTruthy();
    expect(within(now).getByText('https://x.example/kotu')).toBeTruthy();
    expect(within(now).getByText('https://kotu.example/\ufffdyol')).toBeTruthy();
    expect(within(then).queryByRole('link')).toBeNull();
    expect(within(now).queryByRole('link')).toBeNull();
    // Logo adresi yok: 5 dk uyarısı ve yenileme de yok.
    expect(screen.queryByRole('button', { name: 'Bağlantıları yenile' })).toBeNull();
  });

  it('kopya yoksa (BE-180 öncesi) "profil kopyası yok"; güncel profil yine görünür, işaret yok', () => {
    draw(orgReport({ description: 'Güncel açıklama' }));
    const then = screen.getByRole('region', { name: 'Şikâyet anındaki profil' });
    expect(within(then).getByText('Bu şikâyet için profil kopyası yok')).toBeTruthy();
    const now = screen.getByRole('region', { name: 'Güncel profil' });
    expect(within(now).getByText('Güncel açıklama')).toBeTruthy();
    expect(within(now).queryByText('Değişti')).toBeNull();
  });

  it('kopyada logo: dosya kimliği var adres yoksa saklanmıyor, kimlik de yoksa logo yok', () => {
    const { unmount } = draw(
      orgReport({ reported_snapshot: snapshot({ logo_file_id: 'f-gone' }) }),
    );
    const region = () => screen.getByRole('region', { name: 'Şikâyet anındaki profil' });
    expect(within(region()).getByText('Logo artık saklanmıyor')).toBeTruthy();
    unmount();
    draw(orgReport({ reported_snapshot: snapshot() }));
    expect(within(region()).queryByText('Logo artık saklanmıyor')).toBeNull();
  });

  it('güncel logo henüz sunulmuyorsa "saklanmıyor" denmez', () => {
    draw(orgReport({ logo_file_id: 'f-scan', reported_snapshot: snapshot() }));
    const now = screen.getByRole('region', { name: 'Güncel profil' });
    expect(within(now).getByText('dosya şu an açılamıyor')).toBeTruthy();
    expect(within(now).queryByText('Logo artık saklanmıyor')).toBeNull();
  });

  it('şikâyet sürerken değiştirilen logolar: düşme zamanı, adres, adres yoksa düz metin', () => {
    draw(
      orgReport({
        reported_snapshot: snapshot(),
        dropped_logos: [
          {
            file_id: 'f-a',
            url: 'https://s3.koro.example/media/a.png?X-Amz-Signature=a',
            dropped_at: '2026-10-26T08:00:00Z',
          },
          { file_id: 'f-b', dropped_at: '2026-10-26T09:00:00Z' },
        ],
      }),
    );
    const dropped = screen.getByRole('region', { name: 'Şikâyet sürerken değiştirilen logolar' });
    const items = within(dropped).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]!.textContent).toContain('değiştirildi:');
    expect(within(items[0]!).getByRole('link', { name: '1. logoyu yeni sekmede aç' })).toBeTruthy();
    expect(within(items[1]!).queryByRole('link')).toBeNull();
    expect(items[1]!.textContent).toContain('dosya şu an açılamıyor');
    expect(screen.getByRole('button', { name: 'Bağlantıları yenile' })).toBeTruthy();
  });

  it('javascript: adresi bağlantı olmaz', () => {
    draw(
      orgReport({
        logo_file_id: 'f-x',
        logo_url: 'javascript:alert(1)',
        reported_snapshot: snapshot({ logo_file_id: 'f-y', logo_url: 'javascript:alert(2)' }),
      }),
    );
    expect(screen.queryByRole('link', { name: /yeni sekmede aç/ })).toBeNull();
  });

  it('gönderi şikâyetinde kuruluş profili bölümleri yok', () => {
    draw(report());
    expect(screen.queryByRole('region', { name: 'Şikâyet anındaki profil' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Güncel profil' })).toBeNull();
  });
});

describe('ReportDetail — gönderi şikâyeti (BE-160)', () => {
  const TAKEN = '2026-10-25T10:00:00Z';
  const postReport = (post: Partial<ReportedPostDTO>) => {
    const base = report();
    return { ...base, target: { ...base.target!, post: { ...base.target!.post!, ...post } } };
  };
  const snapshot = (over: Partial<ReportedSnapshotDTO> = {}): ReportedSnapshotDTO => ({
    title: 'Staj ilanı',
    body_text: 'Başvuru ücreti 500 TL',
    taken_at: TAKEN,
    ...over,
  });
  const draw = (r: AdminReportDTO) =>
    renderWithProviders(
      <ReportDetail report={r} me={ME} canSuspendOrg={false} canReadUsers={false} />,
    );
  const markedRows = (region: HTMLElement) =>
    within(region)
      .queryAllByText('Değişti')
      .map((badge) => badge.closest('dt')!.firstChild!.textContent);

  it('şikâyet anındaki metin güncel metinle yan yana; yalnız değişen alan işaretli, düzenleme rozeti', () => {
    draw(
      postReport({
        body_text: 'Başvuru ücretsizdir',
        edited_at: '2026-10-26T10:00:00Z',
        reported_snapshot: snapshot(),
      }),
    );
    const then = screen.getByRole('region', { name: 'Şikâyet anındaki içerik' });
    expect(within(then).getByText('Başvuru ücreti 500 TL')).toBeTruthy();
    expect(within(then).getByRole('time').getAttribute('datetime')).toBe(TAKEN);
    expect(markedRows(then)).toEqual([]);
    expect(within(then).queryByText('Şikâyetten sonra düzenlendi')).toBeNull();

    const now = screen.getByRole('region', { name: 'Güncel içerik' });
    expect(within(now).getByText('Başvuru ücretsizdir')).toBeTruthy();
    expect(markedRows(now)).toEqual(['Metin']);
    expect(within(now).getByText('Şikâyetten sonra düzenlendi')).toBeTruthy();
    // Fırsat ve etkinlik olmayan gönderide satırları da yok.
    expect(within(now).queryByText('Dış bağlantı')).toBeNull();
    expect(within(now).queryByText('Paylaşılan etkinlik (kimlik)')).toBeNull();
    expect(screen.queryByText(/düz metin gösterilir/)).toBeNull();
  });

  it('kopya yoksa (BE-160 öncesi) dürüst boş durum; güncel metin kopyaymış gibi gösterilmez, işaret yok', () => {
    draw(postReport({ edited_at: '2026-10-26T10:00:00Z' }));
    const then = screen.getByRole('region', { name: 'Şikâyet anındaki içerik' });
    expect(within(then).getByText('Bu şikâyet için içerik kopyası yok')).toBeTruthy();
    expect(within(then).queryByText('Başvuru ücreti 500 TL')).toBeNull();
    const now = screen.getByRole('region', { name: 'Güncel içerik' });
    expect(within(now).getByText('Başvuru ücreti 500 TL')).toBeTruthy();
    expect(markedRows(now)).toEqual([]);
    expect(within(now).queryByText('Şikâyetten sonra düzenlendi')).toBeNull();
  });

  it('fırsat alan alan karşılaştırılır; dış bağlantı tıklanamaz, biçim ve yön karakteri uygulanmaz', () => {
    draw(
      postReport({
        opportunity: {
          type: 'internship',
          apply_via: 'external_url',
          external_url: 'https://yeni.example/',
          deadline: '2026-12-01',
          eligible_years: [3, 2],
        },
        reported_snapshot: snapshot({
          body_text: '<b>kalın</b> https://metin.example/ \u202Egizli',
          opportunity: {
            type: 'internship',
            apply_via: 'external_url',
            external_url: 'https://eski.example/',
            deadline: '2026-11-01',
            eligible_years: [2, 3],
          },
        }),
      }),
    );
    const then = screen.getByRole('region', { name: 'Şikâyet anındaki içerik' });
    expect(within(then).getByText('https://eski.example/')).toBeTruthy();
    expect(within(then).getByText('Staj')).toBeTruthy();
    expect(within(then).getByText('Dış bağlantıdan')).toBeTruthy();
    expect(within(then).getByText('2. sınıf, 3. sınıf')).toBeTruthy();
    expect(within(then).getByText('<b>kalın</b> https://metin.example/ \uFFFDgizli')).toBeTruthy();
    expect(within(then).queryByRole('link')).toBeNull();

    const now = screen.getByRole('region', { name: 'Güncel içerik' });
    expect(within(now).queryByRole('link')).toBeNull();
    expect(markedRows(now)).toEqual(['Metin', 'Dış bağlantı', 'Son başvuru tarihi']);
    expect(screen.getByText(/düz metin gösterilir/)).toBeTruthy();
  });

  it('şikâyetten sonra gelen fırsat ve etkinlik: kopyada "Yok", güncelde işaretli', () => {
    draw(
      postReport({
        event_id: 'e-1',
        opportunity: { type: 'job', apply_via: 'contact_request' },
        reported_snapshot: snapshot(),
      }),
    );
    const then = screen.getByRole('region', { name: 'Şikâyet anındaki içerik' });
    expect(within(then).getAllByText('Yok').length).toBeGreaterThan(0);
    const now = screen.getByRole('region', { name: 'Güncel içerik' });
    expect(markedRows(now)).toEqual([
      'Paylaşılan etkinlik (kimlik)',
      'Fırsat türü',
      'Başvuru yolu',
    ]);
  });

  it('kuruluş şikâyetinde gönderi içeriği bölümleri yok', () => {
    const base = report();
    draw({
      ...base,
      target_type: 'org',
      target: { ...base.target!, type: 'org', post: undefined },
    });
    expect(screen.queryByRole('region', { name: 'Şikâyet anındaki içerik' })).toBeNull();
  });
});

describe('changedPostContentFields', () => {
  const current: ReportedPostDTO = {
    post_id: POST,
    status: 'published',
    kind: 'opportunity_call',
    audience_kind: 'public',
    commercial_flag: false,
    media: [],
    dropped_media: [],
  };

  it('boş alan ile olmayan alan aynı; sınıf sırası fark yaratmaz', () => {
    expect(
      changedPostContentFields(
        {
          title: '',
          taken_at: 'x',
          opportunity: { type: 'job', apply_via: 'contact_request', eligible_years: [1, 2] },
        },
        {
          ...current,
          opportunity: {
            type: 'job',
            apply_via: 'contact_request',
            city: '',
            eligible_years: [2, 1],
          },
        },
      ).size,
    ).toBe(0);
  });

  it('fırsat kalkınca yalnız dolu olan alanları değişmiş sayılır', () => {
    expect([
      ...changedPostContentFields(
        { taken_at: 'x', opportunity: { type: 'job', apply_via: 'contact_request' } },
        current,
      ),
    ]).toEqual(['type', 'apply_via']);
  });
});

describe('editedAfterSnapshot', () => {
  const snapshot = { taken_at: '2026-10-25T10:00:00.5Z' };

  it('zamanlar değer olarak karşılaştırılır (hassasiyet ve dilim farkı yanıltmaz)', () => {
    expect(editedAfterSnapshot({}, snapshot)).toBe(false);
    expect(editedAfterSnapshot({ edited_at: '2026-10-25T10:00:00Z' }, snapshot)).toBe(false);
    expect(editedAfterSnapshot({ edited_at: '2026-10-25T13:00:01+03:00' }, snapshot)).toBe(true);
  });
});

describe('changedOrgProfileFields', () => {
  const current = (over: Partial<ReportedOrgDTO> = {}): ReportedOrgDTO => ({
    org_id: ORG,
    name: 'Ad',
    slug: 'ad',
    kind: 'club',
    verified: false,
    ...over,
  });

  it('boş alan ile olmayan alan aynı; sosyal bağlantı sırası fark yaratmaz', () => {
    expect([
      ...changedOrgProfileFields(
        {
          name: 'Ad',
          description: '',
          social_links: { a: 'https://a.example', b: 'https://b.example' },
          taken_at: 'x',
        },
        current({ social_links: { b: 'https://b.example', a: 'https://a.example' } }),
      ),
    ]).toEqual([]);
    expect([
      ...changedOrgProfileFields(
        { name: 'Ad', social_links: {}, taken_at: 'x' },
        current({ social_links: undefined }),
      ),
    ]).toEqual([]);
  });

  it('logo adresi değil dosya kimliği karşılaştırılır', () => {
    expect([
      ...changedOrgProfileFields(
        { name: 'Ad', logo_file_id: 'f', logo_url: 'https://a.example/1', taken_at: 'x' },
        current({ logo_file_id: 'f', logo_url: 'https://a.example/2' }),
      ),
    ]).toEqual([]);
    expect([
      ...changedOrgProfileFields({ name: 'Ad', logo_file_id: 'f', taken_at: 'x' }, current()),
    ]).toEqual(['logo']);
  });
});

describe('ReportDetail — taraf moderatör (BE-183)', () => {
  const INTERESTED = 'Bu şikâyetin tarafısın; başka bir moderatör incelemeli.';
  const messageReport = (over: Partial<AdminReportDTO> = {}) =>
    report({ target_type: 'message', target: undefined, ...over });

  it('karar 403 forbidden: başka moderatör ele almalı denir', async () => {
    server.use(
      problem('post', `/api/v1/admin/reports/${REPORT}/resolve`, {
        status: 403,
        code: 'forbidden',
      }),
    );
    renderWithProviders(
      <ReportDetail report={messageReport()} me={ME} canSuspendOrg={false} canReadUsers={false} />,
    );
    const resolve = screen.getByRole('region', { name: 'Şikâyeti sonuçlandır' });
    const u = userEvent.setup();
    await u.click(within(resolve).getByRole('radio', { name: 'Reddet' }));
    await u.click(within(resolve).getByRole('button', { name: 'Kaydet' }));
    expect(await within(resolve).findByText(INTERESTED)).toBeTruthy();
  });

  it.each([
    ['gönderi', report()],
    [
      'kuruluş',
      report({
        target_type: 'org',
        target_id: ORG,
        target: { ...report().target!, type: 'org', post: undefined },
      }),
    ],
  ])('%s şikâyetinde karar 403 forbidden (BE-194): aynı metin', async (_, r) => {
    server.use(
      problem('post', `/api/v1/admin/reports/${REPORT}/resolve`, {
        status: 403,
        code: 'forbidden',
      }),
    );
    renderWithProviders(
      <ReportDetail report={r} me={ME} canSuspendOrg={false} canReadUsers={false} />,
    );
    const resolve = screen.getByRole('region', { name: 'Şikâyeti sonuçlandır' });
    const u = userEvent.setup();
    await u.click(within(resolve).getByRole('radio', { name: 'Reddet' }));
    await u.click(within(resolve).getByRole('button', { name: 'Kaydet' }));
    expect(await within(resolve).findByText(INTERESTED)).toBeTruthy();
  });

  it('mesaj kopyası 403 forbidden: aynı metin; başka 403 kodu kendi metniyle', async () => {
    server.use(
      problem('get', `/api/v1/admin/reports/${REPORT}/messages`, {
        status: 403,
        code: 'forbidden',
      }),
    );
    renderWithProviders(
      <ReportDetail report={messageReport()} me={ME} canSuspendOrg={false} canReadUsers={false} />,
    );
    const section = screen.getByRole('region', { name: 'Şikâyet edilen mesajlar' });
    const u = userEvent.setup();
    await u.type(
      within(section).getByRole('textbox', { name: /Erişim gerekçesi/ }),
      'Şikâyet incelemesi için gerekli',
    );
    await u.click(within(section).getByRole('button', { name: 'Mesajları göster' }));
    expect(await within(section).findByText(INTERESTED)).toBeTruthy();
  });

  it('çözülmüş mesaj şikâyeti: moderatöre okuma formu yok, platform yöneticisine var', () => {
    const resolved = messageReport({ status: 'dismissed' });
    const { unmount } = renderWithProviders(
      <ReportDetail report={resolved} me={ME} canSuspendOrg={false} canReadUsers={false} />,
    );
    expect(screen.queryByRole('button', { name: 'Mesajları göster' })).toBeNull();
    expect(screen.getByText(/yalnız platform yöneticisi görebilir/)).toBeTruthy();
    unmount();
    renderWithProviders(
      <ReportDetail
        report={resolved}
        me={ME}
        canSuspendOrg={false}
        canReadUsers={false}
        canReadResolvedMessages
      />,
    );
    expect(screen.getByRole('button', { name: 'Mesajları göster' })).toBeTruthy();
  });
});

describe('ReportList (BE-183, BE-194: her hedefte kısa ya da boş sayfa)', () => {
  it('boş sayfa + imleç: liste bitmiş sayılmaz, devam sayfası gelir', async () => {
    server.use(
      http.get('*/api/v1/admin/reports', () =>
        HttpResponse.json({ items: [report()], next_cursor: undefined }),
      ),
    );
    renderWithProviders(<ReportList params={{}} first={{ items: [], next_cursor: 'c1' }} />);
    expect(screen.queryByText('Seçili filtrelere uyan şikâyet yok.')).toBeNull();
    expect(screen.getByText(/sonraki sayfada olabilir/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('link')).toBeTruthy();
    expect(screen.queryByText(/sonraki sayfada olabilir/)).toBeNull();
  });

  it('boş sayfa, imleç yok: gerçekten boş', () => {
    renderWithProviders(<ReportList params={{}} first={{ items: [] }} />);
    expect(screen.getByText('Seçili filtrelere uyan şikâyet yok.')).toBeTruthy();
  });

  it('satır: hedefin adı ve türü; ad gelmezse yalnız tür (WEB-209)', () => {
    const row = (id: string, over: Partial<AdminReportDTO>) =>
      report({ report_id: id, target: undefined, ...over });
    renderWithProviders(
      <ReportList
        params={{}}
        first={{
          items: [
            row('r1', { target_name: '<b>Bahar</b> şenliği\u202e' }),
            row('r2', { target_type: 'org', target_name: 'Robotik Kulübü' }),
            row('r3', { target_type: 'message' }),
            row('r4', { target_type: 'club_inquiry_message', status: 'in_review' }),
            row('r5', {}),
          ],
        }}
      />,
    );
    // Ad kullanıcı içeriğidir: biçim yorumlanmaz, yön karakteri görünür yer tutucuya döner.
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual([
      '<b>Bahar</b> şenliği\ufffd',
      'Robotik Kulübü',
      'Konuşma mesajı',
      'Talep mesajı',
      'Gönderi',
    ]);
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(rows[0]).toContain('şenliği\ufffd · Gönderi · ');
    expect(rows[1]).toContain('Robotik Kulübü · Kuruluş · ');
    expect(rows[2]!.match(/Konuşma mesajı/g)).toHaveLength(1);
    // Okunur ad satırın tamamı: adsız satırlar da ayrılır.
    expect(screen.getByRole('link', { name: /^Robotik Kulübü Kuruluş · .+2026/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Talep mesajı .+İncelemede · .+2026/ })).toBeTruthy();
  });
});

describe('ReportDetail — mesaj şikâyeti (BE-162b)', () => {
  const MSG = '0190a000-0000-7000-8000-0000000000m2';
  const STUDENT = '0190a000-0000-7000-8000-0000000000s1';
  const messageReport = (over: Partial<AdminReportDTO> = {}) =>
    report({ target_type: 'message', target_id: MSG, target: undefined, ...over });
  const copy: ReportedMessagesDTO = {
    report_id: REPORT,
    conversation_id: '0190a000-0000-7000-8000-0000000000c1',
    message_id: MSG,
    reported_side: 'company',
    company: { org_id: ORG, name: 'Örnek Şirket', slug: 'ornek', kind: 'company' },
    company_status: 'active',
    student_user_id: STUDENT,
    taken_at: '2026-11-03T12:00:00Z',
    messages: [
      {
        message_id: '0190a000-0000-7000-8000-0000000000m1',
        sender_side: 'student',
        sender_user_id: STUDENT,
        reported: false,
        text: 'Merhaba, ilgileniyorum.',
        sent_at: '2026-11-03T10:00:00Z',
      },
      {
        message_id: MSG,
        sender_side: 'company',
        sender_user_id: '0190a000-0000-7000-8000-0000000000u2',
        reported: true,
        text: 'Kaba bir mesaj\u202e',
        sent_at: '2026-11-03T11:00:00Z',
      },
    ],
  };

  it('hedef özeti ve moderasyon formları yok; mesajlar yalnız gerekçeyle, bir kez, UTF-8 başlıkla', async () => {
    const reads: (string | null)[] = [];
    server.use(
      getAdminGetReportedMessagesMockHandler(({ request }) => {
        reads.push(request.headers.get('X-Koro-Access-Reason'));
        expect(request.headers.get('X-Koro-Ticket-Ref')).toBeNull();
        return copy;
      }),
    );
    renderWithProviders(
      <ReportDetail report={messageReport()} me={ME} canSuspendOrg canReadUsers={false} />,
    );
    expect(screen.queryByRole('region', { name: 'Şikâyet edilen' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Gönderiye karar ver' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Kuruluş hakkında karar ver' })).toBeNull();
    const section = screen.getByRole('region', { name: 'Şikâyet edilen mesajlar' });
    expect(within(section).queryByRole('textbox', { name: /Destek kaydı/ })).toBeNull();
    const u = userEvent.setup();
    await u.click(within(section).getByRole('button', { name: 'Mesajları göster' }));
    expect(await within(section).findByRole('alert')).toBeTruthy();
    expect(reads).toEqual([]);
    await u.type(
      within(section).getByRole('textbox', { name: /Erişim gerekçesi/ }),
      'Şikâyet incelemesi için gerekli',
    );
    await u.click(within(section).getByRole('button', { name: 'Mesajları göster' }));
    const items = await within(section).findAllByRole('listitem');
    expect(reads).toEqual(["UTF-8''" + encodeURIComponent('Şikâyet incelemesi için gerekli')]);
    expect(items).toHaveLength(2);
    expect(items[0]!.textContent).toContain('Merhaba, ilgileniyorum.');
    expect(items[1]!.textContent).toContain('Şikâyet edilen mesaj');
    expect(items[1]!.textContent).toContain('Kaba bir mesaj\ufffd');
    expect(within(section).getByRole('link', { name: 'Örnek Şirket' })).toBeTruthy();
    // Sonuç sekmede kalır, form kalkar: yeniden okuma (denetimli, 30/saat) yok.
    expect(within(section).queryByRole('button', { name: 'Mesajları göster' })).toBeNull();
    expect(within(section).queryByRole('textbox')).toBeNull();
  });

  it('kurumlar arası talep (WEB-203): kopya gerekçeyle; iki kurum ve taraf var, kişi yok', async () => {
    const reasons: (string | null)[] = [];
    const org = (kind: 'company' | 'club', name: string) => ({
      org_id: ORG,
      kind,
      name,
      slug: 'x',
    });
    server.use(
      getAdminGetReportedInquiryMockHandler(({ request }) => {
        reasons.push(request.headers.get('X-Koro-Access-Reason'));
        return {
          report_id: REPORT,
          club_inquiry_id: '0190a000-0000-7000-8000-0000000000c1',
          reported_side: 'company',
          company: org('company', 'Örnek Şirket'),
          company_status: 'active',
          host: org('club', 'Robotik Kulübü'),
          subject: 'Sponsorluk teklifi',
          taken_at: '2026-12-20T12:00:00Z',
          messages: [
            {
              message_id: MSG,
              sender_side: 'company',
              reported: true,
              text: 'Rahatsız edici mesaj',
              sent_at: '2026-12-20T11:00:00Z',
            },
          ],
        };
      }),
    );
    renderWithProviders(
      <ReportDetail
        report={messageReport({ target_type: 'club_inquiry_message' })}
        me={ME}
        canSuspendOrg
        canReadUsers
      />,
    );
    const section = screen.getByRole('region', { name: 'Şikâyet edilen talep' });
    const u = userEvent.setup();
    expect(reasons).toEqual([]);
    await u.type(
      within(section).getByRole('textbox', { name: /Erişim gerekçesi/ }),
      'Şikâyet incelemesi için gerekli',
    );
    await u.click(within(section).getByRole('button', { name: 'Talebi göster' }));
    const [message] = await within(section).findAllByRole('listitem');
    expect(reasons).toHaveLength(1);
    expect(message!.textContent).toContain('Rahatsız edici mesaj');
    expect(message!.textContent).toContain('Şirket');
    expect(within(section).getByText('Sponsorluk teklifi')).toBeTruthy();
    // Bağlantılar yalnız iki kuruma: kullanıcı hesabına giden yol yok.
    expect(
      within(section)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Örnek Şirket', 'Robotik Kulübü']);
    // "İşlem yapıldı" mesaj şikâyetindeki gibi sonuç notu ister.
    expect(screen.getByText(/Aldığın önlemi sonuç notuna yaz/)).toBeTruthy();
  });

  it('talep kopyası 404 (yazışma kapalı ya da kopya gitmiş): nedeni söyleyen metin (WEB-203)', async () => {
    server.use(
      http.get(`*/api/v1/admin/reports/${REPORT}/club-inquiry`, () =>
        HttpResponse.json(
          { type: 'urn:koro:problem:not_found', code: 'not_found', status: 404 },
          { status: 404, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    renderWithProviders(
      <ReportDetail
        report={messageReport({ target_type: 'club_inquiry_message' })}
        me={ME}
        canSuspendOrg
        canReadUsers
      />,
    );
    const u = userEvent.setup();
    await u.type(
      screen.getByRole('textbox', { name: /Erişim gerekçesi/ }),
      'Şikâyet incelemesi için gerekli',
    );
    await u.click(screen.getByRole('button', { name: 'Talebi göster' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Bu talebin kopyası şu an açılamıyor.',
    );
  });

  it('işlem yapıldı sonuç notu ister (istek yok); incelemede yazılmış not yeterli', async () => {
    const bodies = recorder();
    server.use(
      getAdminResolveReportMockHandler(async (info) => {
        await bodies.record(info);
        return messageReport({ status: 'actioned' });
      }),
    );
    const { unmount } = renderWithProviders(
      <ReportDetail report={messageReport()} me={ME} canSuspendOrg canReadUsers />,
    );
    let resolve = screen.getByRole('region', { name: 'Şikâyeti sonuçlandır' });
    expect(within(resolve).getByText(/Aldığın önlemi sonuç notuna yaz/)).toBeTruthy();
    const u = userEvent.setup();
    await u.click(within(resolve).getByRole('radio', { name: /İşlem yapıldı/ }));
    await u.click(within(resolve).getByRole('button', { name: 'Kaydet' }));
    expect(await within(resolve).findByRole('alert')).toBeTruthy();
    expect(bodies.bodies).toEqual([]);
    await u.type(
      within(resolve).getByRole('textbox', { name: /Sonuç notu/ }),
      'Şirket askıya alındı',
    );
    await u.click(within(resolve).getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText(/“İşlem yapıldı” olarak kapatıldı/)).toBeTruthy();
    expect(bodies.bodies).toEqual([
      { status: 'actioned', resolution_note: 'Şirket askıya alındı' },
    ]);
    unmount();

    renderWithProviders(
      <ReportDetail
        report={messageReport({ status: 'in_review', resolution_note: 'Kullanıcı askıya alındı' })}
        me={ME}
        canSuspendOrg
        canReadUsers
      />,
    );
    resolve = screen.getByRole('region', { name: 'Şikâyeti sonuçlandır' });
    await u.click(within(resolve).getByRole('radio', { name: /İşlem yapıldı/ }));
    await u.click(within(resolve).getByRole('button', { name: 'Kaydet' }));
    await vi.waitFor(() => expect(bodies.bodies).toHaveLength(2));
    expect(bodies.bodies[1]).toEqual({ status: 'actioned' });
  });
});
