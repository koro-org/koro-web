import { describe, expect, it } from 'vitest';

import type { OfferingDTO } from '@/lib/api/generated/model';

import {
  createOfferingBody,
  deliverablesFromText,
  newOfferingDefaults,
  offeringDefaults,
  offeringFormSchema,
  offeringPatchBody,
} from './model';

const SERVICE = '0190a000-0000-7000-8000-00000000005a';
const EVENT = '0190a000-0000-7000-8000-00000000e001';

const offering = (over: Partial<OfferingDTO> = {}): OfferingDTO => ({
  offering_id: '0190a000-0000-7000-8000-00000000000a',
  title: 'Bahar Şenliği Stant Paketi',
  status: 'draft',
  currency: 'TRY',
  unit_price_amount: 1000050,
  vat_rate_bp: 2000,
  quantity_remaining: 5,
  per_buyer_limit: 1,
  deliverables: [
    { key: 'booth_3x3', label: '3x3 stant alanı' },
    { key: 'logo_on_banner', label: 'Afişte logo' },
  ],
  service: {
    service_id: SERVICE,
    name: 'Stant',
    code: 'booth',
    category: 'booth',
    fulfillment_type: 'event_bound',
  },
  seller: { org_id: '0190a000-0000-7000-8000-00000000c001', name: 'Veri Kulübü', kind: 'club' },
  event: { event_id: EVENT, title: 'Bahar Şenliği', starts_at: '2026-11-10T12:00:00Z' },
  sales_end_at: '2026-11-10T21:00:00Z',
  approval: {
    created_by: '0190a000-0000-7000-8000-0000000000b9',
    quantity_total: 5,
    quantity_sold: 0,
    invoice_trigger: 'on_fulfillment',
    blocked_sponsor_flags: ['alcohol'],
    requires_university_approval: false,
    university_approval_status: 'not_required',
    created_at: '2026-10-20T09:00:00Z',
    updated_at: '2026-10-20T09:00:00Z',
  },
  ...over,
});

describe('teklif formu modeli', () => {
  it('paket içeriği: satır başına kalem, mevcut anahtar korunur, yenisi tekil', () => {
    const existing = offering().deliverables;
    expect(
      deliverablesFromText('Afişte logo\n\n  Sahnede konuşma  \n3x3 stant alanı', existing),
    ).toEqual([
      { key: 'logo_on_banner', label: 'Afişte logo' },
      { key: 'item_2', label: 'Sahnede konuşma' },
      { key: 'booth_3x3', label: '3x3 stant alanı' },
    ]);
    // Aynı etiket iki kez: ikincisi yeni anahtar alır (Go tekil anahtar ister).
    expect(deliverablesFromText('A\nA').map((d) => d.key)).toEqual(['item_1', 'item_2']);
  });

  it('yeni teklif gövdesi: fiyat kuruş, boş isteğe bağlı alan yok, zaman ISO', () => {
    const values = offeringFormSchema().parse({
      ...newOfferingDefaults(),
      service_id: SERVICE,
      title: 'Stant paketi',
      description: 'Bir paragraf.\n\nİkinci paragraf.',
      deliverables: '3x3 stant\nAfişte logo',
      unit_price_amount: '10.000,50',
      quantity_total: '5',
      event_id: EVENT,
      sales_end_at: '2026-11-10T21:00',
      blocked_sponsor_flags: ['alcohol', 'tobacco'],
    });
    const body = createOfferingBody(values);
    expect(body).toEqual({
      service_id: SERVICE,
      title: 'Stant paketi',
      deliverables: [
        { key: 'item_1', label: '3x3 stant' },
        { key: 'item_2', label: 'Afişte logo' },
      ],
      unit_price_amount: 1000050,
      quantity_total: 5,
      event_id: EVENT,
      sales_end_at: '2026-11-10T18:00:00.000Z',
      invoice_trigger: 'on_fulfillment',
      requires_university_approval: false,
      blocked_sponsor_flags: ['alcohol', 'tobacco'],
      description_json: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Bir paragraf.' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'İkinci paragraf.' }] },
        ],
      },
    });
  });

  it('fiyat biçim dışıysa ya da paket içeriği boşsa geçmez', () => {
    const base = { ...newOfferingDefaults(), service_id: SERVICE, title: 'Stant paketi' };
    const r = offeringFormSchema().safeParse({
      ...base,
      deliverables: '',
      unit_price_amount: '1,250.50',
    });
    expect(r.success).toBe(false);
    const fields = r.error!.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['deliverables', 'unit_price_amount']));
  });

  it('düzenleme: başlangıç değerleri Go alanlarından; PATCH yalnız değişeni ve boşaltılanı taşır', () => {
    const o = offering();
    const { values: initial } = offeringDefaults(o);
    expect(initial.unit_price_amount).toBe('10000,50');
    expect(initial.deliverables).toBe('3x3 stant alanı\nAfişte logo');
    expect(initial.quantity_total).toBe('5');
    expect(initial.sales_end_at).toBe('2026-11-11T00:00');
    const values = offeringFormSchema(o.deliverables).parse({
      ...initial,
      unit_price_amount: '12.000',
      quantity_total: '',
      deliverables: '3x3 stant alanı\nAfişte logo\nSosyal medya paylaşımı',
    });
    const body = offeringPatchBody(values, {
      unit_price_amount: true,
      quantity_total: true,
      deliverables: true,
    });
    expect(body).toEqual({
      unit_price_amount: 1200000,
      deliverables: [
        { key: 'booth_3x3', label: '3x3 stant alanı' },
        { key: 'logo_on_banner', label: 'Afişte logo' },
        { key: 'item_3', label: 'Sosyal medya paylaşımı' },
      ],
      clear: ['quantity_total'],
    });
  });

  it('sponsor kategorilerinin hepsi kaldırılınca boş dizi gider (temizlenemez alan)', () => {
    const o = offering();
    const values = offeringFormSchema(o.deliverables).parse({
      ...offeringDefaults(o).values,
      blocked_sponsor_flags: [],
    });
    expect(offeringPatchBody(values, { blocked_sponsor_flags: true })).toEqual({
      blocked_sponsor_flags: [],
    });
  });
});
