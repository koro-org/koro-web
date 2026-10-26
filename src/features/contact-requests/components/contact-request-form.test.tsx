// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  getCreateContactRequestMockHandler,
  getCreateContactRequestResponseMock,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { ContactRequestForm } from './contact-request-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const CALL = '0190a000-0000-7000-8000-00000000a001';
const ANON = 'ABCDEFGHIJKLMNOP';

describe('ContactRequestForm: fırsat çağrısı (BE-127)', () => {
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
    await user.type(screen.getByLabelText('Konu'), 'Staj');
    await user.type(screen.getByLabelText('Mesaj'), 'Merhaba, yaz stajımız için yazıyoruz.');
    if (choose) await user.selectOptions(screen.getByLabelText('Fırsat çağrısı'), CALL);
    await user.click(screen.getByRole('button', { name: 'Talebi gönder' }));
    expect(await screen.findByText('Talep gönderildi')).toBeTruthy();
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

  it('çağrı yoksa alan yok', () => {
    renderWithProviders(<ContactRequestForm orgId={ORG} anonId={ANON} />);
    expect(screen.queryByLabelText('Fırsat çağrısı')).toBeNull();
  });
});
