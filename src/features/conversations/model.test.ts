import { describe, expect, it } from 'vitest';

import type { MessageDTO } from '@/lib/api/generated/model';

import { conversationHref } from './api';
import {
  displayText,
  MESSAGE_TEXT_MAX,
  mergeMessages,
  messageFormSchema,
  newIncomingCount,
  readMarkTarget,
  unreadTotal,
} from './model';

const C = '0192f0a4-0000-7000-8000-0000000000c1';
const ORG = '0192f0a4-0000-7000-8000-0000000000a1';

function msg(n: number, mine = false, at = `2026-11-01T10:0${n}:00Z`): MessageDTO {
  return {
    message_id: `0192f0a4-0000-7000-8000-00000000000${n}`,
    conversation_id: C,
    sender_side: mine ? 'student' : 'company',
    mine,
    text: `mesaj ${n}`,
    created_at: at,
  };
}

describe('mesaj birleştirme', () => {
  it('en yeni önce gelen sayfaları eskiden yeniye, tekil sıralar', () => {
    const firstPage = [msg(3), msg(2)];
    const olderPage = [msg(2), msg(1)];
    expect(mergeMessages(mergeMessages([], firstPage), olderPage).map((m) => m.text)).toEqual([
      'mesaj 1',
      'mesaj 2',
      'mesaj 3',
    ]);
  });

  it('aynı zamanda kimlik sırası (uuidv7) belirler', () => {
    const at = '2026-11-01T10:00:00Z';
    expect(mergeMessages([msg(5, false, at)], [msg(4, false, at)]).map((m) => m.text)).toEqual([
      'mesaj 4',
      'mesaj 5',
    ]);
  });

  it('yeni gelen karşı taraf mesajları sayılır (kendi mesajı ve bilinen mesaj sayılmaz)', () => {
    expect(newIncomingCount([msg(1)], [msg(3), msg(2, true), msg(1)])).toBe(1);
  });
});

describe('okundu işareti', () => {
  it('ekrandaki en yeni karşı taraf mesajıyla; aynı mesaj ve kendi mesajı için çağrı yok', () => {
    expect(readMarkTarget([msg(1), msg(2)], undefined)).toBe(msg(2).message_id);
    expect(readMarkTarget([msg(1), msg(2)], msg(2).message_id)).toBeUndefined();
    expect(readMarkTarget([msg(1), msg(2, true)], undefined)).toBeUndefined();
    expect(readMarkTarget([], undefined)).toBeUndefined();
  });

  it('okunmamış sayacı Go sayılarının toplamı', () => {
    expect(unreadTotal([{ unread_count: 2 }, { unread_count: 0 }, { unread_count: 3 }])).toBe(5);
  });
});

describe('güvenli gösterim', () => {
  it('yön (bidi) ve kontrol karakterleri görünür yer tutucuya çevrilir; satır sonu ve sekme kalır', () => {
    // BE-162 testindeki U+202E (sağdan sola geçersiz kılma) "exe.txt" gibi bir görsel yanıltma yapamaz.
    expect(displayText('fatura\u202Etxt.exe')).toBe('fatura\uFFFDtxt.exe');
    expect(displayText('a\u2066b\u2069c\u0007d')).toBe('a\uFFFDb\uFFFDc\uFFFDd');
    expect(displayText('satır 1\nsatır 2\tson')).toBe('satır 1\nsatır 2\tson');
    expect(displayText('<b>kalın</b>')).toBe('<b>kalın</b>');
  });
});

describe('mesaj formu', () => {
  const valid = (text: string) => messageFormSchema.safeParse({ text }).success;
  const message = (text: string) => messageFormSchema.safeParse({ text }).error?.issues[0]?.message;

  it('boş ya da yalnız boşluk gönderilmez', () => {
    expect(message('')).toBe('forms.errors.required');
    expect(message('  \n ')).toBe('forms.errors.required');
    expect(valid('Merhaba\nnasılsın?')).toBe(true);
  });

  it('sınır sözleşmeden ve kod noktasıyla (Go `utf8.RuneCountInString`)', () => {
    expect(MESSAGE_TEXT_MAX).toBe(2000);
    expect(valid('😀'.repeat(MESSAGE_TEXT_MAX))).toBe(true);
    expect(message('a'.repeat(MESSAGE_TEXT_MAX + 1))).toBe('forms.errors.tooLong');
  });

  it('kontrol ve yön karakterleri erken reddedilir (Go 422)', () => {
    expect(message('abc\u202Edef')).toBe('conversations.composer.unsafeCharacters');
    expect(message('abc\u0000')).toBe('conversations.composer.unsafeCharacters');
  });
});

describe('konuşma yolları', () => {
  it('öğrenci ve şirket yüzeyi', () => {
    expect(conversationHref({ kind: 'me' }, C)).toBe(`/mesajlar/konusmalar/${C}`);
    expect(conversationHref({ kind: 'org', orgId: ORG }, C)).toBe(`/sirket/${ORG}/konusmalar/${C}`);
  });
});
