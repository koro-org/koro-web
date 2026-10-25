import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  CompleteMfaLoginBody,
  CreateSessionBody,
  RegisterAccountBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import tr from '@/messages/tr.json';

import { blankAsUndefined, filled } from './schema';
import { FORM_ERROR_KEYS, zodIssueKey } from './zod-messages';

function firstKey(schema: z.ZodType, value: unknown): string | undefined {
  const result = schema.safeParse(value, { error: zodIssueKey });
  return result.success ? undefined : result.error.issues[0]?.message;
}

describe('zodIssueKey (Orval şemalarıyla)', () => {
  it('zorunlu metin boşsa required', () => {
    expect(firstKey(filled(CreateSessionBody.shape.email), '')).toBe(FORM_ERROR_KEYS.required);
    expect(firstKey(CreateSessionBody.shape.password, '')).toBe(FORM_ERROR_KEYS.required);
    expect(firstKey(CreateSessionBody.shape.password, undefined)).toBe(FORM_ERROR_KEYS.required);
  });

  it('sözleşmedeki üst sınır tooLong', () => {
    expect(firstKey(CreateSessionBody.shape.email, `${'a'.repeat(320)}@x.co`)).toBe(
      FORM_ERROR_KEYS.tooLong,
    );
    expect(firstKey(CompleteMfaLoginBody.shape.totp_code.unwrap(), '1'.repeat(17))).toBe(
      FORM_ERROR_KEYS.tooLong,
    );
  });

  it('biçim ve seçim hataları', () => {
    expect(firstKey(RegisterAccountBody.shape.birth_date, '31.12.2005')).toBe(
      FORM_ERROR_KEYS.format,
    );
    expect(firstKey(RegisterAccountBody.shape.signup_persona, 'admin')).toBe(
      FORM_ERROR_KEYS.choose,
    );
  });

  it('isteğe bağlı alanda boş metin değer yok sayılır', () => {
    const schema = blankAsUndefined(RegisterAccountBody.shape.birth_date);
    expect(schema.parse('')).toBeUndefined();
    expect(schema.parse('2005-12-31')).toBe('2005-12-31');
  });

  it('her anahtarın çevirisi var', () => {
    for (const key of Object.values(FORM_ERROR_KEYS)) {
      const leaf = key.split('.').pop() as keyof typeof tr.forms.errors;
      expect(tr.forms.errors[leaf], key).toBeTypeOf('string');
    }
  });
});
