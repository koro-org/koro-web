import { describe, expect, it } from 'vitest';

import type { EventFormDTO } from '@/lib/api/generated/model';

import { answerRows, consentRows } from './answers';

const form = {
  schema: {
    schema_version: 1,
    fields: [
      { key: 'motivation', type: 'long_text', required: true, label: { tr: 'Neden?' } },
      {
        key: 'topics',
        type: 'multi_select',
        required: false,
        label: { tr: 'Konular' },
        options: [
          { value: 'go', label: { tr: 'Go dili' } },
          { value: 'ts', label: { tr: 'TypeScript' } },
        ],
      },
      { key: 'bus', type: 'checkbox', required: false, label: { tr: 'Servis' } },
    ],
  },
  consent_notices: [{ purpose_code: 'event_sponsor_share', title: 'Sponsorla paylaşım' }],
} as unknown as EventFormDTO;

describe('answerRows', () => {
  it('form sırası, etiket ve seçenek metinleri; bilinmeyen anahtar ve değer olduğu gibi', () => {
    expect(
      answerRows(
        form,
        { old_field: 'x', topics: ['ts', 'rust'], motivation: 'Kariyer', bus: false, empty: '' },
        'tr',
      ),
    ).toEqual([
      { key: 'motivation', label: 'Neden?', value: { kind: 'text', text: 'Kariyer' } },
      { key: 'topics', label: 'Konular', value: { kind: 'text', text: 'TypeScript, rust' } },
      { key: 'bus', label: 'Servis', value: { kind: 'bool', value: false } },
      { key: 'old_field', label: 'old_field', value: { kind: 'text', text: 'x' } },
    ]);
  });

  it('form yoksa anahtarlarla; yanıt yoksa boş', () => {
    expect(answerRows(null, { a: 3 }, 'tr')).toEqual([
      { key: 'a', label: 'a', value: { kind: 'text', text: '3' } },
    ]);
    expect(answerRows(form, undefined, 'tr')).toEqual([]);
  });
});

describe('consentRows', () => {
  it('amaç → metin başlığı (yoksa amaç kodu)', () => {
    expect(consentRows(form, { event_sponsor_share: true, other: false })).toEqual([
      {
        key: 'event_sponsor_share',
        label: 'Sponsorla paylaşım',
        value: { kind: 'bool', value: true },
      },
      { key: 'other', label: 'other', value: { kind: 'bool', value: false } },
    ]);
  });
});
