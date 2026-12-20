import { describe, expect, it } from 'vitest';

import { FormMessageError } from '@/lib/forms/problem-fields';
import { allNotices, marketingConsent, privacyNotice, termsNotice } from '@/test/fixtures/notices';

import {
  type RegisterFormValues,
  registerAccountSchema,
  registerBody,
  registrationNotices,
} from './register-body';

const values: RegisterFormValues = {
  signup_persona: 'student',
  first_name: 'Deniz',
  last_name: 'Örnek',
  email: 'deniz@ornek.edu.tr',
  password: 'uzun-ve-ozel-bir-parola',
  birth_date: '2005-03-01',
  terms_accepted: true,
};

describe('registerAccountSchema', () => {
  it.each(['deniz', 'deniz@', '@ornek.test', 'deniz@@ornek.test', 'a b@c.test'])(
    'e-posta alanının kabul etmediği biçimle ilerlenmez (%s)',
    (email) => {
      expect(registerAccountSchema.safeParse({ ...values, email }).success).toBe(false);
    },
  );
  it('geçerli alt adreslemeyi korur', () => {
    const email = 'deniz+etkinlik@okul.example.test';
    expect(registerAccountSchema.parse({ ...values, email }).email).toBe(email);
  });
});

describe('registrationNotices', () => {
  it('yalnız aydınlatma metni ve kullanım koşulları; isteğe bağlı rıza kayıtta sorulmaz (Q-101)', () => {
    expect(registrationNotices(allNotices)).toEqual({ privacy: privacyNotice, terms: termsNotice });
  });
});

describe('registerBody', () => {
  it('gösterilen aydınlatma ve koşul sürümlerini ve dili ekler; rıza taşımaz', () => {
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
    expect(registerBody(values, allNotices, 'en').locale).toBe('en-US');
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
