import { describe, expect, it } from 'vitest';

import { FormMessageError } from '@/lib/forms/problem-fields';
import {
  allNotices,
  marketingConsent,
  privacyNotice,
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
  consents: {},
};

describe('registrationNotices', () => {
  it('yalnız toplanabilir rıza metinleri kutu olur', () => {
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
    });
  });

  it('işaretli rızayı gördüğü metnin sürümü ve özetiyle gönderir; toplanamayanı asla', () => {
    const body = registerBody(
      { ...values, consents: { marketing_email: true, marketing_sms: true } },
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
});
