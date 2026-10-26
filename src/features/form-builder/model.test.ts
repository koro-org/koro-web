import { describe, expect, it } from 'vitest';

import type { FormSchema } from '@/lib/api/generated/model';

import { builderSchema, newField, newOption, toBuilderValues, toDraftSchema } from './model';

const schema = {
  schema_version: 1,
  description: { tr: '<p>Hoş geldin</p>' },
  fields: [
    {
      key: 'tshirt',
      type: 'single_select',
      required: true,
      label: { tr: 'Beden', en: 'Size' },
      purpose: { tr: 'Tişört için' },
      options: [
        { value: 's', label: { tr: 'S' } },
        { value: 'xl', label: { tr: 'XL' }, deleted: true },
      ],
    },
    {
      key: 'bio',
      type: 'long_text',
      required: false,
      label: { tr: 'Kendini anlat' },
      validation: { max_length: 500, future_rule: 'x' },
      future_prop: { a: 1 },
    },
    { key: 'face', type: 'face_scan', required: true, label: { tr: 'Yüz' }, magic: true },
    { key: 'sponsor', type: 'consent', required: false, consent_purpose: 'event_sponsor_share' },
  ],
} as unknown as FormSchema;

describe('form oluşturucu modeli', () => {
  it('değiştirmeden gidip gelen şema aynıdır (veri kaybı yok: bilinmeyen tür, özellik ve kural korunur)', () => {
    expect(toDraftSchema(toBuilderValues(schema))).toEqual(schema);
  });

  it('bilinmeyen tür düzenlenemez, olduğu gibi gönderilir', () => {
    const values = toBuilderValues(schema);
    const face = values.draft_schema.fields[2]!;
    expect(face.editable).toBe(false);
    face.label = { tr: 'değişti', en: '' };
    expect(toDraftSchema(values).fields[2]).toEqual(schema.fields[2]);
  });

  it('yayımlanmış alan ve seçenek kilitlenir; yalnız taslakta olan serbest', () => {
    const published = {
      schema_version: 1,
      fields: [
        {
          key: 'tshirt',
          type: 'single_select',
          required: true,
          options: [{ value: 's', label: { tr: 'S' } }],
        },
      ],
    } as unknown as FormSchema;
    const values = toBuilderValues(schema, published);
    const [tshirt, bio] = values.draft_schema.fields;
    expect(tshirt!.existing).toBe(true);
    expect(tshirt!.options.map((o) => o.existing)).toEqual([true, false]);
    expect(bio!.existing).toBe(false);
  });

  it('türün almadığı kural gönderilmez; boş dil düşer; rıza alanı hep isteğe bağlı', () => {
    const values = toBuilderValues(schema);
    const bio = values.draft_schema.fields[1]!;
    bio.validation = { ...bio.validation, max_length: '300', pattern: '^a$', min_select: '2' };
    bio.label = { tr: 'Hakkında', en: '' };
    const consent = values.draft_schema.fields[3]!;
    consent.required = true;
    const out = toDraftSchema(values);
    expect(out.fields[1]).toEqual({
      key: 'bio',
      type: 'long_text',
      required: false,
      label: { tr: 'Hakkında' },
      validation: { max_length: 300, future_rule: 'x' },
      future_prop: { a: 1 },
    });
    expect(out.fields[3]).toMatchObject({ type: 'consent', required: false });
  });

  it('yeni alan ve seçenek kullanılmayan anahtarla; tanımlı alan adları', () => {
    expect(newField('short_text', ['short_text_1']).key).toBe('short_text_2');
    expect(newField('consent', []).consent_purpose).toBe('event_sponsor_share');
    expect(newOption(['secenek-1']).value).toBe('secenek-2');
    const values = toBuilderValues({ schema_version: 1, fields: [] } as unknown as FormSchema);
    values.draft_schema.fields.push(newField('number', []));
    values.draft_schema.fields[0]!.label.tr = 'Yaş';
    values.draft_schema.fields[0]!.validation.integer = true;
    values.draft_schema.fields[0]!.validation.min = '18';
    expect(toDraftSchema(values)).toEqual({
      schema_version: 1,
      fields: [
        {
          key: 'number_1',
          type: 'number',
          required: false,
          label: { tr: 'Yaş' },
          validation: { integer: true, min: 18 },
        },
      ],
    });
  });

  it('erken geri bildirim: anahtar biçimi, Türkçe etiket, tekrarlanan anahtar, sayı', () => {
    const values = toBuilderValues({ schema_version: 1, fields: [] } as unknown as FormSchema);
    const a = newField('short_text', []);
    a.key = 'Kötü anahtar';
    const b = newField('number', []);
    b.label.tr = 'Yaş';
    b.validation.max = 'çok';
    const c = { ...newField('number', []), key: 'number_1', label: { tr: 'X', en: '' } };
    values.draft_schema.fields.push(a, b, c);
    const result = builderSchema.safeParse(values);
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(
      expect.arrayContaining([
        'draft_schema.fields.0.key',
        'draft_schema.fields.0.label.tr',
        'draft_schema.fields.1.validation.max',
        'draft_schema.fields.2.key',
      ]),
    );
    // Düzenlenemeyen alan denetlenmez.
    const unknown = toBuilderValues(schema);
    expect(builderSchema.safeParse(unknown).success).toBe(true);
  });
});
