import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import type { EventFormDTO, FormField, NoticeDTO } from '@/lib/api/generated/model';
import { FORM_ERROR_KEYS, zodIssueKey } from '@/lib/forms/zod-messages';

import {
  answerSchema,
  buildRegistrationForm,
  CHOICE_ERROR_KEYS,
  localized,
  registrationBody,
} from './form-model';

const notice = {
  notice_version_id: '0192f5c4-0000-7000-8000-00000000nv11',
  kind: 'consent_text',
  purpose_code: 'event_sponsor_share',
  version: '2026.10.02',
  title: 'Sponsorla paylaşım açık rıza metni',
  body_md: 'Metin',
  body_sha256: 'a'.repeat(64),
  audience: 'student',
  locale: 'tr-TR',
  status: 'published',
} as NoticeDTO;

function form(fields: FormField[], properties: Record<string, unknown>, required: string[] = []) {
  return {
    form_version_id: 'fv-3',
    version_no: 3,
    schema: { schema_version: 1, fields, description: { tr: '<p>Lütfen <b>doldur</b></p>' } },
    answers_schema: { type: 'object', additionalProperties: false, properties, required },
    consent_notices: [notice],
  } as EventFormDTO;
}

/** Go örneği (04 §E.1) + her tür. */
const sample = form(
  [
    {
      key: 'motivation',
      type: 'long_text',
      required: true,
      label: { tr: 'Neden katılmak istiyorsun?', en: 'Why?' },
      purpose: { tr: 'Başvuruları değerlendirmek için' },
    },
    {
      key: 'tshirt',
      type: 'single_select',
      required: false,
      label: { tr: 'Tişört' },
      options: [
        { value: 's', label: { tr: 'S' } },
        { value: 'm', label: { tr: 'M' } },
        { value: 'xl', label: { tr: 'XL' }, deleted: true },
      ],
    },
    {
      key: 'topics',
      type: 'multi_select',
      required: true,
      label: { tr: 'Konular' },
      options: [
        { value: 'go', label: { tr: 'Go' } },
        { value: 'ts', label: { tr: 'TS' } },
      ],
    },
    { key: 'age', type: 'number', required: false, label: { tr: 'Yaş' } },
    {
      key: 'share_sponsor',
      type: 'consent',
      required: false,
      consent_purpose: 'event_sponsor_share',
    },
  ],
  {
    motivation: { type: 'string', maxLength: 800 },
    tshirt: { type: 'string', enum: ['s', 'm'] },
    topics: {
      type: 'array',
      uniqueItems: true,
      items: { type: 'string', enum: ['go', 'ts'] },
      minItems: 1,
      maxItems: 2,
    },
    age: { type: 'integer', minimum: 16, maximum: 99 },
    share_sponsor: { type: 'boolean' },
  },
  ['motivation', 'topics'],
);

function issues(schema: z.ZodType, value: unknown) {
  const result = schema.safeParse(value, { error: zodIssueKey });
  return result.success ? [] : result.error.issues.map((i) => [i.path.join('.'), i.message]);
}

describe('buildRegistrationForm', () => {
  const model = buildRegistrationForm(sample, 'tr');

  it('alanları sayfa diliyle çizer; silinmiş seçenek gösterilmez', () => {
    expect(model.blocked).toBe(false);
    expect(model.description).toBe('Lütfen doldur');
    expect(model.fields.map((f) => [f.name, f.label, f.required])).toEqual([
      ['answers.motivation', 'Neden katılmak istiyorsun?', true],
      ['answers.tshirt', 'Tişört', false],
      ['answers.topics', 'Konular', true],
      ['answers.age', 'Yaş', false],
      ['answers.share_sponsor', 'Sponsorla paylaşım açık rıza metni', false],
    ]);
    expect(model.fields[1]?.options.map((o) => o.value)).toEqual(['s', 'm']);
    expect(model.fields[4]?.notice?.notice_version_id).toBe(notice.notice_version_id);
    expect(buildRegistrationForm(sample, 'en').fields[0]?.label).toBe('Why?');
  });

  it('kurallar answers_schema’dan: zorunlu, uzunluk, seçim, sayı', () => {
    expect(issues(model.schema, model.defaults)).toEqual([
      ['answers.motivation', FORM_ERROR_KEYS.required],
      // Boş zorunlu seçim öğrenciye dönük tek uyarı (koro-ux `ogrenci-etkinlik-sorulari`, WEB-175).
      ['answers.topics', CHOICE_ERROR_KEYS.some],
    ]);
    const filled = {
      answers: { motivation: 'x'.repeat(801), tshirt: 'xl', topics: ['go'], age: '15' },
    };
    expect(issues(model.schema, filled)).toEqual([
      ['answers.motivation', FORM_ERROR_KEYS.tooLong],
      ['answers.tshirt', FORM_ERROR_KEYS.choose],
      ['answers.age', FORM_ERROR_KEYS.tooShort],
    ]);
  });

  it('zorunlu tek seçimde boş yanıt "Yanıtını seç.", listede olmayan değer genel uyarı', () => {
    const one = buildRegistrationForm(
      {
        ...sample,
        answers_schema: {
          type: 'object',
          properties: { tshirt: { type: 'string', enum: ['s', 'm'] } },
          required: ['tshirt'],
        },
        schema: {
          ...sample.schema,
          fields: sample.schema.fields.filter((f) => f.key === 'tshirt'),
        },
      },
      'tr',
    );
    expect(issues(one.schema, one.defaults)).toEqual([['answers.tshirt', CHOICE_ERROR_KEYS.one]]);
    expect(issues(one.schema, { answers: { tshirt: 'xl' } })).toEqual([
      ['answers.tshirt', FORM_ERROR_KEYS.choose],
    ]);
  });

  it('geçerli değerler → gövde: boş isteğe bağlılar gitmez, "evet" rızası kanıt taşır', () => {
    const values = model.schema.parse({
      answers: { motivation: 'Kariyer', tshirt: '', topics: 'go', age: '21', share_sponsor: true },
    });
    expect(registrationBody(model, values)).toEqual({
      form_version_id: 'fv-3',
      answers: { motivation: 'Kariyer', topics: ['go'], age: 21, share_sponsor: true },
      consents: [
        {
          purpose_code: 'event_sponsor_share',
          notice_version_id: notice.notice_version_id,
          text_sha256: notice.body_sha256,
        },
      ],
    });
  });

  it('"hayır" rızası kanıtsız gider', () => {
    const values = model.schema.parse({
      answers: { motivation: 'a', topics: ['ts'], share_sponsor: false },
    });
    const body = registrationBody(model, values);
    expect(body.answers).toMatchObject({ share_sponsor: false });
    expect(body.consents).toBeUndefined();
  });

  it('bilinmeyen tür: isteğe bağlıysa atlanır, zorunluysa form kilitlenir', () => {
    const optional = buildRegistrationForm(
      form(
        [
          { key: 'sig', type: 'signature' as never, required: false, label: { tr: 'İmza' } },
          { key: 'name', type: 'short_text', required: true, label: { tr: 'Ad' } },
        ],
        { sig: { type: 'string' }, name: { type: 'string', maxLength: 200 } },
        ['name'],
      ),
      'tr',
    );
    expect(optional.blocked).toBe(false);
    expect(optional.fields.map((f) => f.key)).toEqual(['name']);
    expect(Object.keys(optional.defaults.answers)).toEqual(['name']);

    const required = buildRegistrationForm(
      form([{ key: 'sig', type: 'signature' as never, required: true }], { sig: {} }, ['sig']),
      'tr',
    );
    expect(required.blocked).toBe(true);
  });

  it('metni gelmeyen rıza alanı ve şemada olmayan alan desteklenmez', () => {
    const model2 = buildRegistrationForm(
      form(
        [
          // Sözleşmede olmayan amaç (eski kayıt): metni de yok.
          {
            key: 'other',
            type: 'consent',
            required: true,
            consent_purpose: 'marketing_email' as never,
          },
          { key: 'ghost', type: 'short_text', required: false },
        ],
        { other: { type: 'boolean', const: true } },
        ['other'],
      ),
      'tr',
    );
    expect(model2.fields).toEqual([]);
    expect(model2.blocked).toBe(true);
  });
});

describe('answerSchema', () => {
  it('zorunlu onay kutusu yalnız işaretliyken geçer; ileti "zorunlu"', () => {
    const s = answerSchema({ type: 'boolean', const: true }, true)!;
    expect(issues(s, false)).toEqual([['', FORM_ERROR_KEYS.required]]);
    expect(issues(s, true)).toEqual([]);
  });

  it('desen ve tarih; JS’te derlenmeyen RE2 deseni istemcide atlanır', () => {
    const code = answerSchema({ type: 'string', pattern: '^[0-9]{3}$' }, true)!;
    expect(issues(code, '12a')).toEqual([['', FORM_ERROR_KEYS.format]]);
    expect(issues(answerSchema({ type: 'string', pattern: '(?i)abc' }, true)!, 'x')).toEqual([]);
    const date = answerSchema({ type: 'string', format: 'date' }, false)!;
    expect(date.parse('')).toBeUndefined();
    expect(issues(date, '10.11.2026')).toEqual([['', FORM_ERROR_KEYS.format]]);
  });

  it('isteğe bağlı çoklu seçimde boş seçim yanıt sayılmaz; çözülemeyen tür null', () => {
    const multi = answerSchema({ type: 'array', items: { enum: ['a', 'b'] } }, false)!;
    expect(multi.parse(false)).toBeUndefined();
    expect(multi.parse(['a'])).toEqual(['a']);
    expect(answerSchema({ type: 'object' }, false)).toBeNull();
    expect(answerSchema({ type: 'string', enum: [] }, true)).toBeNull();
  });
});

describe('localized', () => {
  it('sayfa dili → tr → ilk değer', () => {
    expect(localized({ tr: 'A', en: 'B' }, 'en')).toBe('B');
    expect(localized({ tr: 'A' }, 'en')).toBe('A');
    expect(localized({ de: 'C' }, 'en')).toBe('C');
    expect(localized(undefined, 'tr')).toBeUndefined();
  });
});
