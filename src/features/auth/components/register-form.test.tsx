// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getListCurrentNoticesMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import { getRegisterAccountMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { allNotices, marketingConsent, privacyNotice, termsNotice } from '@/test/fixtures/notices';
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

const TERMS_BOX = 'Kullanım koşullarını okudum, kabul ediyorum';

describe('RegisterForm', () => {
  it('kişiliğin metinlerini ister; zorunlu koşul kutusu + yalnız toplanabilir rıza kutusu, boş olarak çıkar', async () => {
    const audiences: string[] = [];
    server.use(noticesFor(audiences));
    renderWithProviders(<RegisterForm />);

    expect(await screen.findByText('Aydınlatma Metni')).toBeTruthy();
    expect(audiences).toEqual(['student']);
    expect(screen.getByText('Kullanım Koşulları')).toBeTruthy();
    const terms = screen.getByRole('checkbox', { name: TERMS_BOX }) as HTMLInputElement;
    expect(terms.checked).toBe(false);
    expect(terms.required).toBe(true);
    const consent = screen.getByRole('checkbox', {
      name: 'Kampanya e-postaları',
    }) as HTMLInputElement;
    expect(consent.checked).toBe(false);
    expect(screen.queryByRole('checkbox', { name: 'Kampanya SMS' })).toBeNull();
    // aydınlatma metni onay kutusu değildir
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);

    await userEvent.setup().click(screen.getByRole('radio', { name: 'Şirket' }));
    await waitFor(() => expect(audiences).toEqual(['student', 'company']));
    expect(screen.queryByLabelText('Doğum tarihi')).toBeNull();
  });

  it('metinlerin herkese açık sayfalarına seçilen kişiliğin kitlesiyle, yeni sekmede bağlanır', async () => {
    server.use(noticesFor([]));
    renderWithProviders(<RegisterForm />);

    const privacy = await screen.findByRole('link', { name: 'Aydınlatma metni' });
    expect(privacy.getAttribute('href')).toContain('/aydinlatma-metni?kitle=student');
    expect(privacy.getAttribute('target')).toBe('_blank');
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Şirket' }));
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Kullanım koşulları' }).getAttribute('href'),
      ).toContain('/kullanim-kosullari?kitle=company'),
    );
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
    await user.click(screen.getByRole('checkbox', { name: TERMS_BOX }));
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
        terms_notice_version_id: termsNotice.notice_version_id,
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
    await user.click(screen.getByRole('checkbox', { name: TERMS_BOX }));
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }));

    const summary = await screen.findByRole('alert');
    expect(document.activeElement).toBe(summary);
    const message = 'Parola çok kısa ya da kurallara uymuyor';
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

  it('koşul kutusu işaretlenmeden gönderilmez; hata kutuya bağlanır', async () => {
    const calls = recorder();
    server.use(
      noticesFor([]),
      getRegisterAccountMockHandler(async (info) => (await calls.record(info), {})),
    );
    renderWithProviders(<RegisterForm />);
    await screen.findByText('Aydınlatma Metni');
    const user = await fillStudent();
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }));

    const summary = await screen.findByRole('alert');
    const message = 'Devam etmek için kullanım koşullarını kabul etmelisin.';
    expect(within(summary).getByRole('link').textContent).toBe(`${TERMS_BOX}: ${message}`);
    expect(screen.getByRole('checkbox', { name: TERMS_BOX }).getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(calls.bodies).toEqual([]);
  });

  it('consent.terms_not_current: metin yeniden çekilir, kutu boşalır, yeni sürümle gönderilir', async () => {
    const newTerms = {
      ...termsNotice,
      notice_version_id: '0190a000-0000-7000-8000-000000000099',
      version: '2026.11.01',
      title: 'Kullanım Koşulları (yeni)',
    };
    let served = [privacyNotice, termsNotice, marketingConsent];
    const calls = recorder();
    let attempt = 0;
    server.use(
      getListCurrentNoticesMockHandler(() => ({ items: served })),
      problem('post', '/api/v1/auth/register', {
        code: 'consent.terms_not_current',
        status: 422,
      }),
    );
    renderWithProviders(<RegisterForm />);
    await screen.findByText('Kullanım Koşulları');
    const user = await fillStudent();
    await user.click(screen.getByRole('checkbox', { name: TERMS_BOX }));
    served = [privacyNotice, newTerms, marketingConsent];
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }));

    const summary = await screen.findByRole('alert');
    expect(summary.textContent).toContain('Kullanım koşulları güncellendi');
    expect(await screen.findByText('Kullanım Koşulları (yeni)')).toBeTruthy();
    const box = screen.getByRole('checkbox', { name: TERMS_BOX }) as HTMLInputElement;
    expect(box.checked).toBe(false);

    server.use(
      getRegisterAccountMockHandler(async (info) => {
        attempt += 1;
        await calls.record(info);
        return {};
      }),
    );
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Kayıt ol' }));
    await screen.findByRole('heading', { name: 'E-postanı kontrol et' });
    expect(attempt).toBe(1);
    expect((calls.bodies[0] as { terms_notice_version_id: string }).terms_notice_version_id).toBe(
      newTerms.notice_version_id,
    );
  });
});
