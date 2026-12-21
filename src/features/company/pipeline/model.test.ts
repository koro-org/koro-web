import { describe, expect, it } from 'vitest';

import { pipelineItem } from '@/test/fixtures/pipeline';

import {
  activityKey,
  boardColumns,
  isKoroEntry,
  initials,
  itemFieldsOf,
  moveCounts,
  patchBody,
  pipelineListParams,
  pipelineQuery,
  readPipelineParams,
  suggestsWon,
} from './model';

describe('izleme modeli (WEB-187)', () => {
  it('adres: varsayılan Pano; aşama ve sıra yalnız listede; gecikmis=1 = adim=gecikmis; bilinmeyen yok sayılır', () => {
    expect(readPipelineParams({})).toEqual({ view: 'pano', filters: {} });
    expect(
      readPipelineParams({ asama: 'won', sirala: 'sonraki-adim', sorumlu: 'ben', adim: 'x' }),
    ).toEqual({ view: 'pano', filters: { assignee: 'ben' } });
    expect(
      readPipelineParams({ gorunum: 'liste', gecikmis: '1', sorumlu: 'sahipsiz', asama: 'lost' }),
    ).toEqual({
      view: 'liste',
      filters: { assignee: 'sahipsiz', due: 'gecikmis', stage: 'lost' },
    });
  });

  it('Go sorgusu ve adres sorgusu', () => {
    expect(
      pipelineListParams({ assignee: 'ben', due: 'hafta', stage: 'won', sort: 'etkinlik-tarihi' }),
    ).toEqual({ stage: ['won'], assignee: 'me', due: 'week', sort: 'event_starts_at' });
    expect(pipelineListParams({})).toEqual({});
    expect(pipelineQuery({ view: 'pano', filters: { due: 'bugun' } })).toEqual({ adim: 'bugun' });
    expect(pipelineQuery({ view: 'liste', filters: { assignee: 'sahipsiz' } })).toEqual({
      gorunum: 'liste',
      sorumlu: 'sahipsiz',
    });
  });

  it('pano sütunları: sonraki adım tarihi (boş sonda), sonra son hareket; kapalılar son 90 gün', () => {
    const items = [
      pipelineItem(1, { next_step_on: '2026-12-30' }),
      pipelineItem(2),
      pipelineItem(3, { next_step_on: '2026-12-22' }),
      pipelineItem(4),
      pipelineItem(5, { stage: 'won', closed_at: '2026-12-01T10:00:00Z' }),
      pipelineItem(6, { stage: 'lost', closed_at: '2026-08-01T10:00:00Z' }),
    ];
    const columns = boardColumns(items, '2026-12-21');
    expect(columns.interested.map((i) => i.item_id.at(-1))).toEqual(['3', '1', '4', '2']);
    expect(columns.won).toHaveLength(1);
    expect(columns.lost).toHaveLength(0);
    expect(columns.contacted).toEqual([]);
  });

  it('PATCH gövdesi yalnız değişen alanlar; boş dize boşaltır; neden yalnız Vazgeçildi ile; değişiklik yoksa null', () => {
    const before = itemFieldsOf(
      pipelineItem(1, {
        next_step: 'Ara',
        next_step_on: '2026-12-22',
        assignee: { user_id: 'u1', display_name: 'Ayşe K.' },
      }),
    );
    expect(patchBody(before, { ...before })).toBeNull();
    expect(patchBody(before, { ...before, next_step: '  Ara ' })).toBeNull();
    expect(
      patchBody(before, {
        ...before,
        stage: 'negotiating',
        next_step_on: '',
        assignee_user_id: '',
      }),
    ).toEqual({ stage: 'negotiating', next_step_on: '', assignee_user_id: '' });
    expect(patchBody(before, { ...before, lost_reason: 'budget' })).toBeNull();
    expect(patchBody(before, { ...before, stage: 'lost', lost_reason: 'budget' })).toEqual({
      stage: 'lost',
      lost_reason: 'budget',
    });
  });

  it('sayaçlar, baş harfler, zaman çizelgesi anahtarı', () => {
    const counts = { interested: 2, contacted: 0, negotiating: 1, won: 0, lost: 0 };
    expect(moveCounts(counts, 'interested', 'contacted')).toEqual({
      ...counts,
      interested: 1,
      contacted: 1,
    });
    expect(moveCounts(undefined, 'interested', 'won')).toBeUndefined();
    expect(initials('Ayşe K.')).toBe('AK');
    expect(initials('ilker')).toBe('İ');
    expect(initials(undefined)).toBe('');
    expect(activityKey({ kind: 'next_step_set', to_value: '' })).toBe('next_step_cleared');
    expect(activityKey({ kind: 'next_step_set', to_value: '2026-12-22' })).toBe('next_step_set');
    expect(activityKey({ kind: 'yeni_tur' })).toBe('other');
  });
});

describe('Koro bağlantıları (WEB-188)', () => {
  it('zaman çizelgesi anahtarı: süresi dolan sipariş ve tarihi değişen etkinlik', () => {
    expect(activityKey({ kind: 'order_cancelled', to_value: 'cancelled' })).toBe('order_cancelled');
    expect(activityKey({ kind: 'order_cancelled', to_value: 'expired' })).toBe('order_expired');
    expect(activityKey({ kind: 'event_rescheduled', from_value: 'a', to_value: 'b' })).toBe(
      'event_rescheduled_from',
    );
    expect(activityKey({ kind: 'event_rescheduled', to_value: 'b' })).toBe('event_rescheduled_to');
    expect(activityKey({ kind: 'event_rescheduled' })).toBe('event_rescheduled');
  });

  it('zaman çizelgesi anahtarı: iş birliği talebinin yanıtı (WEB-189)', () => {
    expect(activityKey({ kind: 'inquiry_sent' })).toBe('inquiry_sent');
    expect(activityKey({ kind: 'inquiry_answered', to_value: 'accepted' })).toBe(
      'inquiry_accepted',
    );
    expect(activityKey({ kind: 'inquiry_answered', to_value: 'declined' })).toBe(
      'inquiry_declined',
    );
    expect(activityKey({ kind: 'inquiry_answered' })).toBe('inquiry_answered');
  });

  it('Koro satırı: aktörsüz sistem satırı Koro türündeyse ya da sistemin açtığı kayıtsa', () => {
    expect(isKoroEntry({ kind: 'order_placed', system: true })).toBe(true);
    expect(isKoroEntry({ kind: 'created', system: true })).toBe(true);
    expect(isKoroEntry({ kind: 'stage_changed', system: true })).toBe(false);
    expect(
      isKoroEntry({
        kind: 'order_placed',
        system: false,
        actor: { user_id: 'u', display_name: 'A' },
      }),
    ).toBe(false);
  });

  it('"Anlaşıldı" önerisi: açık kayıt ve ödenmiş sipariş', () => {
    const paid = { status: 'paid' } as never;
    expect(suggestsWon({ stage: 'negotiating', orders: [paid] })).toBe(true);
    expect(suggestsWon({ stage: 'interested', orders: [{ status: 'completed' } as never] })).toBe(
      true,
    );
    expect(suggestsWon({ stage: 'won', orders: [paid] })).toBe(false);
    expect(
      suggestsWon({ stage: 'contacted', orders: [{ status: 'awaiting_payment' } as never] }),
    ).toBe(false);
    expect(suggestsWon({ stage: 'contacted' })).toBe(false);
  });
});
