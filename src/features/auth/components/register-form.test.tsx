// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getListCurrentNoticesMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import { getRegisterAccountMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { allNotices, marketingConsent, privacyNotice } from '@/test/fixtures/notices';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { RegisterForm } from './register-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

function noticesFor(audiences: string[]) {
  return getListCurrentNoticesMockHandler(({ request }) => {
    audiences.push(new URL(request.url).searchParams.get('audience') ?? '');
    return { items: allNotices };
  });
}

async function fillStudent() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Ad'), 'Deniz');
  await user.type(screen.getByLabelText('Soyad'), 'Örnek');
  await user.type(screen.getByLabelText('E-posta adresi'), 'deniz@ornek.edu.tr');
  await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola');
  await user.type(screen.getByLabelText('Doğum tarihi'), '2005-03-01');
  return user;
}

describe('RegisterForm', () => {
  it('kişiliğin metinlerini ister; yalnız toplanabilir rıza kutusu, boş olarak çıkar', async () => {
    const audiences: string[] = [];
    server.use(noticesFor(audiences));
    renderWithProviders(<RegisterForm />);

    expect(await screen.findByText('Aydınlatma Metni')).toBeTruthy();
    expect(audiences).toEqual(['student']);
    expect(screen.getByText('Kullanım Koşulları')).toBeTruthy();
    const consent = screen.getByRole('checkbox', {
      name: 'Kampanya e-postaları',
    }) as HTMLInputElement;
    expect(consent.checked).toBe(false);
    expect(screen.queryByRole('checkbox', { name: 'Kampanya SMS' })).toBeNull();
    // aydınlatma metni onay kutusu değildir
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);

    await userEvent.setup().click(screen.getByRole('radio', { name: 'Şirket' }));
    await waitFor(() => expect(audiences).toEqual(['student', 'company']));
    expect(screen.queryByLabelText('Doğum tarihi')).toBeNull();
  });

  it('gönderim gövdesi: gösterilen aydınlatma metni, dil, işaretli rızanın kanıtı', async () => {
    const calls = recorder();
    server.use(
      noticesFor([]),
      getRegisterAccountMockHandler(async (info) => (await calls.record(info), {})),
    );
    renderWithProviders(<RegisterForm />);
    await screen.findByText('Aydınlatma Metni');
    const user = await fillStudent();
    await user.click(screen.getByRole('checkbox', { name: 'Kampanya e-postaları' }));
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }));

    const done = await screen.findByRole('heading', { name: 'E-postanı kontrol et' });
    expect(document.activeElement).toBe(done);
    expect(calls.bodies).toEqual([
      {
        signup_persona: 'student',
        first_name: 'Deniz',
        last_name: 'Örnek',
        email: 'deniz@ornek.edu.tr',
        password: 'uzun-ve-ozel-bir-parola',
        birth_date: '2005-03-01',
        locale: 'tr-TR',
        privacy_notice_version_id: privacyNotice.notice_version_id,
        consents: [
          {
            purpose_code: 'marketing_email',
            notice_version_id: marketingConsent.notice_version_id,
            text_sha256: marketingConsent.body_sha256,
          },
        ],
      },
    ]);
  });

  it('Go’nun alan hatası ilgili alana yazılır (weak_password → parola)', async () => {
    server.use(
      noticesFor([]),
      problem('post', '/api/v1/auth/register', {
        code: 'identity.weak_password',
        status: 422,
        errors: [{ location: 'body.password', message: 'is too short' }],
      }),
    );
    renderWithProviders(<RegisterForm />);
    await screen.findByText('Aydınlatma Metni');
    const user = await fillStudent();
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }));

    const summary = await screen.findByRole('alert');
    expect(document.activeElement).toBe(summary);
    const message = 'Parola kurallara uymuyor';
    expect(within(summary).getByRole('link').textContent).toContain(`Parola: ${message}`);
    const password = screen.getByLabelText('Parola');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    const described = password.getAttribute('aria-describedby')!.split(' ');
    expect(described.map((id) => document.getElementById(id)?.textContent).join(' ')).toContain(
      message,
    );
    expect(screen.getByLabelText('E-posta adresi').hasAttribute('aria-invalid')).toBe(false);
    // Go'nun İngilizce teknik metni gösterilmez
    expect(document.body.textContent).not.toContain('is too short');
  });

  it('aydınlatma metni yoksa kayıt gönderilmez', async () => {
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler({ items: [marketingConsent] }),
      getRegisterAccountMockHandler(async (info) => (await calls.record(info), {})),
    );
    renderWithProviders(<RegisterForm />);
    expect((await screen.findByRole('alert')).textContent).toContain('Kayıt şu anda yapılamıyor');
    const user = await fillStudent();
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }));
    await waitFor(() =>
      expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('Formda'))).toBe(
        true,
      ),
    );
    expect(calls.bodies).toEqual([]);
  });
});
