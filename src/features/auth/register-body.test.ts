import { describe, expect, it } from 'vitest';

import { FormMessageError } from '@/lib/forms/problem-fields';
import {
  allNotices,
  marketingConsent,
  privacyNotice,
  registrationScopedConsent,
  smsConsentUncollectable,
  termsNotice,
} from '@/test/fixtures/notices';

import { type RegisterFormValues, registerBody, registrationNotices } from './register-body';

const values: RegisterFormValues = {
  signup_persona: 'student',
  first_name: 'Deniz',
  last_name: 'Örnek',
  email: 'deniz@ornek.edu.tr',
  password: 'uzun-ve-ozel-bir-parola',
  birth_date: '2005-03-01',
  terms_accepted: true,
  consents: {},
};

describe('registrationNotices', () => {
  it('yalnız toplanabilir, hesap düzeyindeki rıza metinleri kutu olur (kayıt başına amaç değil)', () => {
    const shown = registrationNotices(allNotices);
    expect(shown.privacy).toBe(privacyNotice);
    expect(shown.terms).toBe(termsNotice);
    expect(shown.consents).toEqual([marketingConsent]);
  });
});

describe('registerBody', () => {
  it('gösterilen aydınlatma metnini ve dili ekler; rıza işaretlenmediyse göndermez', () => {
    expect(registerBody(values, allNotices, 'tr')).toEqual({
      signup_persona: 'student',
      first_name: 'Deniz',
      last_name: 'Örnek',
      email: 'deniz@ornek.edu.tr',
      password: 'uzun-ve-ozel-bir-parola',
      birth_date: '2005-03-01',
      locale: 'tr-TR',
      privacy_notice_version_id: privacyNotice.notice_version_id,
      terms_notice_version_id: termsNotice.notice_version_id,
    });
  });

  it('işaretli rızayı gördüğü metnin sürümü ve özetiyle gönderir; toplanamayanı asla', () => {
    const body = registerBody(
      { ...values, consents: { marketing_email: true, marketing_sms: true, event_photo: true } },
      allNotices,
      'en',
    );
    expect(body.locale).toBe('en-US');
    expect(body.consents).toEqual([
      {
        purpose_code: 'marketing_email',
        notice_version_id: marketingConsent.notice_version_id,
        text_sha256: marketingConsent.body_sha256,
      },
    ]);
    expect(JSON.stringify(body)).not.toContain(smsConsentUncollectable.notice_version_id);
    expect(JSON.stringify(body)).not.toContain(registrationScopedConsent.notice_version_id);
  });

  it('doğum tarihi yalnız öğrencide gider', () => {
    const body = registerBody({ ...values, signup_persona: 'company' }, allNotices, 'tr');
    expect(body).not.toHaveProperty('birth_date');
    expect(registerBody({ ...values, birth_date: undefined }, allNotices, 'tr')).not.toHaveProperty(
      'birth_date',
    );
  });

  it('aydınlatma metni yoksa gönderim yapılmaz', () => {
    expect(() => registerBody(values, [marketingConsent], 'tr')).toThrow(FormMessageError);
  });

  it('kullanım koşulları yoksa ya da kutu işaretli değilse gönderim yapılmaz (Q-17)', () => {
    expect(() => registerBody(values, [privacyNotice, marketingConsent], 'tr')).toThrow(
      FormMessageError,
    );
    expect(() => registerBody({ ...values, terms_accepted: false }, allNotices, 'tr')).toThrow(
      'terms.required',
    );
  });
});
