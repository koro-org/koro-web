import { describe, expect, it } from 'vitest';

import { inquiry } from '@/test/fixtures/inquiry';

import {
  answerFormSchema,
  currentInquiry,
  hasAnswer,
  inquiryAccess,
  inquiryFormSchema,
  isActive,
  isWaiting,
} from './model';

describe('iş birliği talebi kuralları (WEB-189)', () => {
  it('kabul edilen talep de açıktır; yalnız gönderilen ve görülen yanıt bekler', () => {
    const statuses = ['sent', 'seen', 'accepted', 'declined', 'withdrawn', 'expired'] as const;
    expect(statuses.filter((status) => isActive({ status }))).toEqual(['sent', 'seen', 'accepted']);
    expect(statuses.filter(isWaiting)).toEqual(['sent', 'seen']);
  });

  it('gösterilecek talep: açık olan, yoksa en son hareketli; etkinliksiz hedefte etkinlikli talepler sayılmaz', () => {
    const declined = inquiry({ club_inquiry_id: 'a', status: 'declined' });
    const accepted = inquiry({ club_inquiry_id: 'b', status: 'accepted' });
    expect(currentInquiry([declined, accepted])).toBe(accepted);
    expect(currentInquiry([declined])).toBe(declined);
    expect(currentInquiry([])).toBeUndefined();
    const plain = inquiry({ club_inquiry_id: 'c', event: undefined, status: 'expired' });
    expect(currentInquiry([accepted, plain], { withoutEvent: true })).toBe(plain);
  });

  it('bitirilen yazışma "kabul edildi" kalır ama açık değildir (WEB-203)', () => {
    const ended = inquiry({ status: 'accepted', ended_at: '2026-12-21T09:00:00Z' });
    expect(isActive(ended)).toBe(false);
    const waiting = inquiry({ club_inquiry_id: 'b', status: 'seen' });
    expect(currentInquiry([ended, waiting])).toBe(waiting);
    expect(currentInquiry([ended])).toBe(ended);
  });

  it('"Yanıt geldi": kabul, ret ya da okunmamış mesaj (WEB-203)', () => {
    const statuses = ['sent', 'seen', 'accepted', 'declined', 'withdrawn', 'expired'] as const;
    expect(statuses.filter((status) => hasAnswer({ status, unread_count: 0 }))).toEqual([
      'accepted',
      'declined',
    ]);
    expect(hasAnswer({ status: 'seen', unread_count: 1 })).toBe(true);
  });

  it('yazabilme ipucu şirketin durumundan', () => {
    expect(inquiryAccess('active')).toBe('ready');
    expect(inquiryAccess('pending_review')).toBe('pending');
    expect(inquiryAccess('suspended')).toBe('suspended');
  });

  it('talep formu: boşluklar kırpıldıktan sonra sözleşmenin sınırları; görünmeyen karakter yok', () => {
    const valid = { topic: 'booth', subject: '  Stant  ', message: ' Stant açmak istiyoruz. ' };
    expect(inquiryFormSchema.parse(valid)).toEqual({
      topic: 'booth',
      subject: 'Stant',
      message: 'Stant açmak istiyoruz.',
    });
    const bad = (over: object) => inquiryFormSchema.safeParse({ ...valid, ...over }).success;
    expect(bad({ topic: '' })).toBe(false);
    expect(bad({ subject: '  a  ' })).toBe(false);
    expect(bad({ message: 'kısa' })).toBe(false);
    expect(bad({ message: 'x'.repeat(2001) })).toBe(false);
    expect(bad({ message: 'Merhaba \u202e dünya' })).toBe(false);
  });

  it('yanıt mesajı isteğe bağlı: boşluk gönderilmez', () => {
    expect(answerFormSchema.parse({ message: '   ' })).toEqual({ message: undefined });
    expect(answerFormSchema.parse({ message: ' Olur ' })).toEqual({ message: 'Olur' });
    expect(answerFormSchema.safeParse({ message: 'x'.repeat(2001) }).success).toBe(false);
  });
});
