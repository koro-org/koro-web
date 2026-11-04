// @vitest-environment jsdom
import { screen } from '@testing-library/react';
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

describe('RespondForm', () => {
  it('kabulün sonucu yanıttan önce yazılır; e-posta kutusu yalnız kabulde ve boş', async () => {
    const { user } = setup();
    expect(screen.getByText(/Örnek Teknoloji profilinin tamamını ve güncel CV'ni/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Kabul et' }));
    const box = screen.getByRole('checkbox', { name: 'E-posta adresimi de paylaş' });
    expect((box as HTMLInputElement).checked).toBe(false);
  });

  it('kabul + paylaşım: gösterilen rıza metninin kanıtı gider; konuşma kimliği yoksa sayfa yenilenir', async () => {
    const { bodies, user } = setup();
    await user.click(screen.getByRole('radio', { name: 'Kabul et' }));
    await user.click(screen.getByRole('checkbox', { name: 'E-posta adresimi de paylaş' }));
    expect(await screen.findByText('İzin metnini oku')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Yanıtı gönder' }));
    expect(await screen.findByText(/^Talebi kabul ettin\./)).toBeTruthy();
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
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('kabulden sonra Go’nun conversation_id’siyle doğrudan konuşmaya gidilir (BE-162b)', async () => {
    navigationMock.router.push.mockClear();
    const { user } = setup(CONVERSATION);
    await user.click(screen.getByRole('radio', { name: 'Kabul et' }));
    await user.click(screen.getByRole('button', { name: 'Yanıtı gönder' }));
    expect(await screen.findByText(/^Talebi kabul ettin\./)).toBeTruthy();
    expect(navigationMock.router.push).toHaveBeenCalledWith(`/mesajlar/konusmalar/${CONVERSATION}`);
  });

  it('ret yalnız kararı gönderir; karar seçilmeden gönderilmez', async () => {
    const { bodies, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Yanıtı gönder' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(bodies).toEqual([]);
    await user.click(screen.getByRole('radio', { name: /Reddet/ }));
    await user.click(screen.getByRole('button', { name: 'Yanıtı gönder' }));
    expect(await screen.findByText('Talebi reddettin.')).toBeTruthy();
    expect(bodies).toEqual([{ decision: 'declined' }]);
  });
});
