// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getListCurrentNoticesMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import {
  getRespondMyContactRequestMockHandler,
  getRespondMyContactRequestResponseMock,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import type { NoticeDTO } from '@/lib/api/generated/model';
import { allNotices, marketingConsent } from '@/test/fixtures/notices';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { RespondForm } from './respond-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const REQ = '0192f0a4-5555-7000-8000-000000000005';
const CONVERSATION = '0192f0a4-7777-7000-8000-000000000007';
const shareNotice: NoticeDTO = {
  ...marketingConsent,
  notice_version_id: '0192f0a4-6666-7000-8000-000000000006',
  purpose_code: 'contact_info_share',
  title: 'İletişim bilgisi paylaşım rızası',
  body_sha256: 'd'.repeat(64),
};

function setup(conversationId?: string) {
  const bodies: unknown[] = [];
  server.use(
    getListCurrentNoticesMockHandler({ items: [...allNotices, shareNotice] }),
    getRespondMyContactRequestMockHandler(async ({ request }) => {
      bodies.push(await request.json());
      return { ...getRespondMyContactRequestResponseMock(), conversation_id: conversationId };
    }),
  );
  renderWithProviders(<RespondForm requestId={REQ} company="Örnek Teknoloji" />);
  return { bodies, user: userEvent.setup() };
}

describe('RespondForm (WEB-111: "Kabul et" + onaylı "Reddet")', () => {
  it('kabulün sonucu yanıttan önce yazılır; e-posta kutusu ayrı ve boş', () => {
    setup();
    expect(screen.getByText(/Örnek Teknoloji profilinin tamamını/)).toBeTruthy();
    expect(screen.getByText(/şu an yalnız anonim profilini görüyor/)).toBeTruthy();
    const box = screen.getByRole('checkbox', { name: 'E-posta adresimi de paylaş' });
    expect((box as HTMLInputElement).checked).toBe(false);
  });

  it('kabul + paylaşım: gösterilen rıza metninin kanıtı gider; konuşma kimliği yoksa sayfa yenilenir', async () => {
    navigationMock.router.refresh.mockClear();
    const { bodies, user } = setup();
    await user.click(screen.getByRole('checkbox', { name: 'E-posta adresimi de paylaş' }));
    expect(await screen.findByText('İzin metnini oku')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Kabul et' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(bodies).toEqual([
      {
        decision: 'accepted',
        share_contact: true,
        consent: {
          contact_info_share: {
            notice_version_id: shareNotice.notice_version_id,
            text_sha256: shareNotice.body_sha256,
          },
        },
      },
    ]);
  });

  it('kabulden sonra Go’nun conversation_id’siyle doğrudan konuşmaya gidilir (BE-162b)', async () => {
    navigationMock.router.push.mockClear();
    const { bodies, user } = setup(CONVERSATION);
    await user.click(screen.getByRole('button', { name: 'Kabul et' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(`/mesajlar/${CONVERSATION}`),
    );
    expect(bodies).toEqual([{ decision: 'accepted', share_contact: false }]);
  });

  it('ret onay penceresiyle; yalnız kararı gönderir, gerekçe sorulmaz', async () => {
    const { bodies, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Reddet' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Örnek Teknoloji gerekçe görmez/)).toBeTruthy();
    expect(bodies).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Talebi reddet' }));
    await waitFor(() => expect(bodies).toEqual([{ decision: 'declined' }]));
  });
});
