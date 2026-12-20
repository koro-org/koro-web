// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListCurrentNoticesMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import {
  getRegisterAccountMockHandler,
  getResendEmailVerificationMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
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

const CONTINUE = { name: 'Devam et' };
const SUBMIT = { name: 'Hesap oluştur' };
/** Kutunun adı bağlantının "(yeni sekmede açılır)" metnini de taşır; hata özeti düz metni yazar. */
const TERMS_BOX = /^Kullanım koşullarını.* okudum, kabul ediyorum\.$/;
const TERMS_LABEL = 'Kullanım koşullarını okudum, kabul ediyorum';

/** Kişi türü (varsayılan öğrenci) → 1. adım → 2. adım; öğrencinin bilgileri yazılır. */
async function fillStudent(user = userEvent.setup()) {
  await user.click(screen.getByRole('button', CONTINUE));
  await user.type(screen.getByLabelText('E-posta'), 'deniz@ornek.edu.tr');
  await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola');
  await user.click(screen.getByRole('button', CONTINUE));
  await user.type(await screen.findByLabelText('Ad'), 'Deniz');
  await user.type(screen.getByLabelText('Soyad'), 'Örnek');
  await user.type(screen.getByLabelText('Doğum tarihin'), '2005-03-01');
  return user;
}

describe('RegisterForm (koro-design B13)', () => {
  // Her senaryo kayıt sayfasına yeni bir ziyarettir. Önceki senaryonun adımı taşınmaz.
  beforeEach(() => window.history.replaceState(null, '', '/kayit'));

  it('kişi türü → Hesap → Bilgiler; "Devam et" yalnız e-posta ve parolayı denetler, başlık odak alır', async () => {
    server.use(noticesFor([]));
    renderWithProviders(<RegisterForm next="/mesajlar" />);
    expect(screen.getByRole('link', { name: 'Giriş yap' }).getAttribute('href')).toBe(
      '/giris?next=%2Fmesajlar',
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Koro’ya nasıl katılıyorsun?' }),
    ).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.closest('div')?.textContent)).toEqual([
      'Öğrenciyim',
      'Bir kulübü temsil ediyorum',
      'Bir şirketi temsil ediyorum',
      'Bir üniversiteyi temsil ediyorum',
    ]);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', CONTINUE));

    const account = screen.getByRole('heading', { level: 1, name: 'Hesap oluştur' });
    expect(document.activeElement).toBe(account);
    const steps = screen.getByRole('list', { name: 'Kayıt adımları' });
    expect(within(steps).getAllByRole('listitem')[0]!.getAttribute('aria-current')).toBe('step');
    expect(screen.queryByLabelText('Ad')).toBeNull();

    await user.click(screen.getByRole('button', CONTINUE));
    expect(screen.getByLabelText('E-posta').getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByLabelText('Ad')).toBeNull();

    await user.type(screen.getByLabelText('E-posta'), 'deniz@ornek.edu.tr');
    expect(screen.getByText('Okul e-postanla öğrenciliğin de doğrulanır.')).toBeTruthy();
    await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola{Enter}');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Kişisel bilgilerin' }),
    ).toBeTruthy();
    expect(screen.getByLabelText('Ad')).toBeTruthy();
  });

  it('geçersiz adresle ilerlemez, sonraki adımdan adres düzeltildiğinde diğer alanlar korunur', async () => {
    server.use(noticesFor([]));
    renderWithProviders(<RegisterForm />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', CONTINUE));
    const email = screen.getByLabelText('E-posta');
    await user.type(email, 'deniz');
    await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola{Enter}');
    const error = await screen.findByText('E-posta adresinde @ işareti eksik.');
    expect(email.getAttribute('aria-describedby')).toBe(error.id);
    expect(document.activeElement).toBe(email);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByLabelText('Ad')).toBeNull();
    await user.type(email, '@ornek.test');
    await user.click(screen.getByRole('button', CONTINUE));
    await user.type(await screen.findByLabelText('Ad'), 'Deniz');
    await user.click(screen.getByRole('button', { name: 'E-postayı değiştir' }));
    const edit = (await screen.findByLabelText('E-posta')) as HTMLInputElement;
    expect(edit.value).toBe('deniz@ornek.test');
    await user.clear(edit);
    await user.type(edit, 'd@ornek.test');
    await user.click(screen.getByRole('button', CONTINUE));
    expect(((await screen.findByLabelText('Ad')) as HTMLInputElement).value).toBe('Deniz');
    expect(screen.getByText('d@ornek.test')).toBeTruthy();
    expect(JSON.stringify(window.history.state)).not.toMatch(/ornek|parola|Deniz/);
  });

  it('Bilgiler adımında yenilemeden sonra Değiştir yeni seçimi ve boş formu korur', async () => {
    server.use(noticesFor([]));
    const first = renderWithProviders(<RegisterForm />);
    const user = await fillStudent();
    // Yenileme yeni bir form kurar, aynı geçmiş kaydı ve adres tarayıcıda kalır.
    first.unmount();
    renderWithProviders(<RegisterForm />);
    const club = { name: 'Bir kulübü temsil ediyorum' };
    await user.click(screen.getByRole('radio', club));
    await user.click(screen.getByRole('button', CONTINUE));
    expect((screen.getByLabelText('E-posta') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Parola') as HTMLInputElement).value).toBe('');
    await user.click(screen.getByRole('button', { name: 'Değiştir' }));
    expect(((await screen.findByRole('radio', club)) as HTMLInputElement).checked).toBe(true);
    expect(JSON.stringify(window.history.state)).not.toMatch(/ornek|parola|Deniz|club/);
  });

  it('şirket başvurusunda şirket seçilir, rol değişince onay başka kitleye aktarılmaz', async () => {
    server.use(noticesFor([]));
    renderWithProviders(<RegisterForm next="/sirket/yeni" />);
    const user = userEvent.setup();
    expect(screen.getByText(/Şirket başvurusu için/)).toBeTruthy();
    const company = 'Bir şirketi temsil ediyorum';
    expect((screen.getByRole('radio', { name: company }) as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole('button', CONTINUE));
    expect(screen.getByText('Şirket temsilcisi olarak kayıt oluyorsun.')).toBeTruthy();
    await user.type(screen.getByLabelText('E-posta'), 'ik@sirket.test');
    await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola');
    await user.click(screen.getByRole('button', CONTINUE));
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'E-postayı değiştir' }));
    await user.click(await screen.findByRole('button', { name: 'Değiştir' }));
    expect(
      ((await screen.findByRole('radio', { name: company })) as HTMLInputElement).checked,
    ).toBe(true);
    await user.click(screen.getByRole('radio', { name: 'Öğrenciyim' }));
    await user.click(screen.getByRole('button', CONTINUE));
    expect(screen.getByText('Öğrenci olarak kayıt oluyorsun.')).toBeTruthy();
    await user.click(screen.getByRole('button', CONTINUE));
    expect(((await screen.findByRole('checkbox')) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByLabelText('Doğum tarihin')).toBeTruthy();
  });

  it('kişiliğin metinlerini ister; tek kutu zorunlu koşullar, boş; isteğe bağlı rıza sorulmaz (Q-101)', async () => {
    const audiences: string[] = [];
    server.use(noticesFor(audiences));
    renderWithProviders(<RegisterForm />);
    await fillStudent();

    const terms = (await screen.findByRole('checkbox', { name: TERMS_BOX })) as HTMLInputElement;
    expect(terms.checked).toBe(false);
    expect(terms.required).toBe(true);
    // Go toplanabilir rıza metni verse de kutusu yok; aydınlatma metni onay kutusu değildir.
    expect(screen.getAllByRole('checkbox')).toEqual([terms]);
    expect(screen.queryByText('Kampanya e-postaları')).toBeNull();
    expect(audiences).toEqual(['student']);
  });

  it('metinler kişiliğin kitlesiyle herkese açık sayfalarda, yeni sekmede; şirkette doğum tarihi yok', async () => {
    const audiences: string[] = [];
    server.use(noticesFor(audiences));
    renderWithProviders(<RegisterForm />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Bir şirketi temsil ediyorum' }));
    await user.click(screen.getByRole('button', CONTINUE));
    await user.type(screen.getByLabelText('E-posta'), 'ik@sirket.test');
    await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola');
    await user.click(screen.getByRole('button', CONTINUE));

    const terms = await screen.findByRole('link', { name: /^Kullanım koşullarını/ });
    expect(terms.getAttribute('href')).toContain('/kullanim-kosullari?kitle=company');
    expect(terms.getAttribute('target')).toBe('_blank');
    expect(terms.closest('label')?.textContent).toBe(
      'Kullanım koşullarını (yeni sekmede açılır) okudum, kabul ediyorum.',
    );
    const privacy = screen.getByRole('link', { name: /aydınlatma metninde/ });
    expect(privacy.getAttribute('href')).toContain('/aydinlatma-metni?kitle=company');
    expect(screen.queryByLabelText('Doğum tarihin')).toBeNull();
    await waitFor(() => expect(audiences).toContain('company'));
  });

  it('gönderim gövdesi; sonuç "E-postanı kontrol et." + yeniden gönder', async () => {
    const calls = recorder();
    const resends = recorder();
    server.use(
      noticesFor([]),
      getRegisterAccountMockHandler(async (info) => (await calls.record(info), {})),
      getResendEmailVerificationMockHandler(async (info) => (await resends.record(info), {})),
    );
    renderWithProviders(<RegisterForm />);
    const user = await fillStudent();
    await user.click(await screen.findByRole('checkbox', { name: TERMS_BOX }));
    await user.click(screen.getByRole('button', SUBMIT));

    const done = await screen.findByRole('heading', { name: 'E-postanı kontrol et.' });
    expect(document.activeElement).toBe(done);
    expect(screen.getByRole('status').textContent).toBe(
      'deniz@ornek.edu.tr adresine bir bağlantı gönderdik. En yeni e-postadaki bağlantıya tıkla; istenirse parolanı belirle.',
    );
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
      },
    ]);
    await user.click(screen.getByRole('button', { name: 'E-postayı yeniden gönder' }));
    await waitFor(() => expect(resends.bodies).toEqual([{ email: 'deniz@ornek.edu.tr' }]));
  });

  it('429 (BE-263): adres başına sınırın metni ve Retry-After süresi; ağdan söz edilmez', async () => {
    server.use(
      noticesFor([]),
      problem(
        'post',
        '/api/v1/auth/register',
        { code: 'rate_limited', status: 429 },
        { headers: { 'Retry-After': '120' } },
      ),
    );
    renderWithProviders(<RegisterForm />);
    const user = await fillStudent();
    await user.click(await screen.findByRole('checkbox', { name: TERMS_BOX }));
    await user.click(screen.getByRole('button', SUBMIT));
    const summary = await screen.findByRole('alert');
    expect(summary.textContent).toContain(
      'Bu adresle çok fazla deneme yapıldı, biraz sonra tekrar dene.',
    );
    expect(summary.textContent).toContain('2 dk sonra tekrar deneyin.');
    expect(document.body.textContent).not.toMatch(/ağdan|ağ adres/i);
  });

  it('yeniden gönderme 429: adres başına sınırın metni', async () => {
    server.use(
      noticesFor([]),
      getRegisterAccountMockHandler({}),
      problem(
        'post',
        '/api/v1/auth/email-verifications/resend',
        { code: 'rate_limited', status: 429 },
        { headers: { 'Retry-After': '60' } },
      ),
    );
    renderWithProviders(<RegisterForm />);
    const user = await fillStudent();
    await user.click(await screen.findByRole('checkbox', { name: TERMS_BOX }));
    await user.click(screen.getByRole('button', SUBMIT));
    await user.click(await screen.findByRole('button', { name: 'E-postayı yeniden gönder' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Bu adresle çok fazla deneme yapıldı, biraz sonra tekrar dene.',
    );
  });

  it('Go’nun parola hatası 2. adımda gelirse ekran 1. adıma döner, hata alanda', async () => {
    server.use(
      noticesFor([]),
      problem('post', '/api/v1/auth/register', {
        code: 'identity.weak_password',
        status: 422,
        errors: [{ location: 'body.password', message: 'is too short' }],
      }),
    );
    renderWithProviders(<RegisterForm />);
    const user = await fillStudent();
    await user.click(await screen.findByRole('checkbox', { name: TERMS_BOX }));
    await user.click(screen.getByRole('button', SUBMIT));

    expect(await screen.findByText(/Parola çok kısa ya da kurallara uymuyor/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Parola')));
    expect(screen.getByRole('heading', { level: 1, name: 'Hesap oluştur' })).toBeTruthy();
    const password = screen.getByLabelText('Parola');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('E-posta').hasAttribute('aria-invalid')).toBe(false);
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
    const user = await fillStudent();
    expect((await screen.findByRole('alert')).textContent).toContain('Kayıt şu anda yapılamıyor');
    await user.click(screen.getByRole('button', SUBMIT));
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
    const user = await fillStudent();
    await screen.findByRole('checkbox', { name: TERMS_BOX });
    await user.click(screen.getByRole('button', SUBMIT));

    const summary = await screen.findByRole('alert');
    const message = 'Devam etmek için kabul et.';
    expect(within(summary).getByRole('link').textContent).toBe(`${TERMS_LABEL}: ${message}`);
    const box = screen.getByRole('checkbox', { name: TERMS_BOX });
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(box.getAttribute('aria-describedby')!)?.textContent).toBe(
      message,
    );
    expect(calls.bodies).toEqual([]);
  });

  it('consent.terms_not_current: metin yeniden çekilir, kutu boşalır, yeni sürümle gönderilir', async () => {
    const newTerms = {
      ...termsNotice,
      notice_version_id: '0190a000-0000-7000-8000-000000000099',
      version: '2026.11.01',
    };
    let served = [privacyNotice, termsNotice, marketingConsent];
    const calls = recorder();
    server.use(
      getListCurrentNoticesMockHandler(() => ({ items: served })),
      problem('post', '/api/v1/auth/register', {
        code: 'consent.terms_not_current',
        status: 422,
      }),
    );
    renderWithProviders(<RegisterForm />);
    const user = await fillStudent();
    await user.click(await screen.findByRole('checkbox', { name: TERMS_BOX }));
    served = [privacyNotice, newTerms, marketingConsent];
    await user.click(screen.getByRole('button', SUBMIT));

    const summary = await screen.findByRole('alert');
    expect(summary.textContent).toContain('Kullanım koşulları güncellendi');
    const box = screen.getByRole('checkbox', { name: TERMS_BOX }) as HTMLInputElement;
    await waitFor(() => expect(box.checked).toBe(false));

    server.use(getRegisterAccountMockHandler(async (info) => (await calls.record(info), {})));
    await user.click(box);
    await user.click(screen.getByRole('button', SUBMIT));
    await screen.findByRole('heading', { name: 'E-postanı kontrol et.' });
    expect((calls.bodies[0] as { terms_notice_version_id: string }).terms_notice_version_id).toBe(
      newTerms.notice_version_id,
    );
  });

  it('etkinlikten gelindi: kişi türü atlanır, özet 1. adımda, "Giriş yap" dönüş yolunu taşır', async () => {
    server.use(noticesFor([]));
    renderWithProviders(
      <RegisterForm
        skipPersona
        next="/etkinlikler/x"
        intro={<p>Kil Atölyesi için hesap oluştur</p>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Hesap oluştur' })).toBeTruthy();
    expect(screen.getByText('Kil Atölyesi için hesap oluştur')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('link', { name: 'Giriş yap' }).getAttribute('href')).toContain(
      'next=%2Fetkinlikler%2Fx',
    );
  });
});
