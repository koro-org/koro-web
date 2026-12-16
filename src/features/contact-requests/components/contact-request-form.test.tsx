// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  getCreateContactRequestMockHandler,
  getCreateContactRequestResponseMock,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { ContactRequestForm } from './contact-request-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const CALL = '0190a000-0000-7000-8000-00000000a001';
const ANON = 'ABCDEFGHIJKLMNOP';

describe('ContactRequestForm: fırsat çağrısı (BE-127)', () => {
  it('Go 409 (yanıt bekleyen talep): uyarı ve gönderim kapalı', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/contact-requests', {
        code: 'messaging.request_pending',
        status: 409,
      }),
    );
    renderWithProviders(<ContactRequestForm orgId={ORG} anonId={ANON} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'İletişim talebi gönder' }));
    await user.type(screen.getByLabelText('Konu'), 'Staj');
    await user.type(screen.getByLabelText('Mesaj'), 'Merhaba, yaz stajımız için yazıyoruz.');
    await user.click(screen.getByRole('button', { name: 'Talebi gönder · 1 hak' }));
    expect(await screen.findByText('Bu öğrenciye yanıt bekleyen bir talebin var.')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Talebi gönder · 1 hak' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  async function send(choose: boolean) {
    const bodies = recorder();
    server.use(
      getCreateContactRequestMockHandler(async (info) => {
        await bodies.record(info);
        return getCreateContactRequestResponseMock();
      }),
    );
    renderWithProviders(
      <ContactRequestForm
        orgId={ORG}
        anonId={ANON}
        opportunities={[{ value: CALL, label: 'Yaz stajı 2027' }]}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'İletişim talebi gönder' }));
    // Yan panel: ilk odak Vazgeç; hak uyarısı formda.
    expect(document.activeElement?.textContent).toBe('Vazgeç');
    expect(screen.getByText(/Hak iade edilmez/)).toBeTruthy();
    await user.type(screen.getByLabelText('Konu'), 'Staj');
    await user.type(screen.getByLabelText('Mesaj'), 'Merhaba, yaz stajımız için yazıyoruz.');
    if (choose)
      await user.selectOptions(screen.getByLabelText('Fırsat çağrısı (isteğe bağlı)'), CALL);
    await user.click(screen.getByRole('button', { name: 'Talebi gönder · 1 hak' }));
    expect(await screen.findByText('Yanıt bekliyor')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'İletişim taleplerine git' })).toBeTruthy();
    return bodies.bodies;
  }

  it('seçilen çağrı gövdeye girer', async () => {
    expect(await send(true)).toEqual([
      {
        anon_id: ANON,
        subject: 'Staj',
        message: 'Merhaba, yaz stajımız için yazıyoruz.',
        opportunity_post_id: CALL,
      },
    ]);
  });

  it('seçilmezse alan gönderilmez', async () => {
    const [body] = await send(false);
    expect(body).not.toHaveProperty('opportunity_post_id');
  });

  it('çağrı yoksa alan yok', async () => {
    renderWithProviders(<ContactRequestForm orgId={ORG} anonId={ANON} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'İletişim talebi gönder' }));
    expect(screen.getByLabelText('Konu')).toBeTruthy();
    expect(screen.queryByLabelText('Fırsat çağrısı (isteğe bağlı)')).toBeNull();
  });
});
