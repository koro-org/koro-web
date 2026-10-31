// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminModerateOrgMockHandler,
  getAdminModeratePostMockHandler,
  getAdminResolveReportMockHandler,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import type { AdminReportDTO } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { ModerateOrgForm, ModeratePostForm } from './moderation-forms';
import { ReportDetail } from './report-detail';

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
    await u.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(bodies.bodies).toEqual([]);
    await u.type(screen.getByLabelText('Kısıtlama bitişi'), '2026-11-30T18:00');
    await u.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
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
    expect(screen.getByText('Rolün kullanıcı hesaplarını göremiyor')).toBeTruthy();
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
    expect(items[1]!.textContent).toContain('Görsel 2 (açıklama yok)');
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
