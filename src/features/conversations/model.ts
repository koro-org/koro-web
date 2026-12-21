import type { useFormatter } from 'next-intl';
import { z } from 'zod';

import { sendMyConversationMessageBodyTextMax } from '@/lib/api/generated/zod/messaging/messaging.zod';
import type { ConversationDTO, MessageDTO } from '@/lib/api/generated/model';

/**
 * Konuşma ekranının saf kuralları (WEB-047, BE-162 / Q-40; birim testli). Yetki, gönderme hakkı (`can_send`),
 * okunmamış sayısı Go'dan gelir; istemci yalnız gösterimi düzenler.
 */

/** Konuşma listesinin sayfa boyu (sözleşme varsayılanı). */
export const CONVERSATION_PAGE_SIZE = 25;

/** Bir sayfadaki mesaj sayısı (sözleşme varsayılanı 25, üst sınır 100). */
export const MESSAGE_PAGE_SIZE = 30;

/**
 * Açık konuşmada yeni mesaj yoklaması (BE-162 Web notu: gerçek zamanlı kanal BE-162b'de; 10–15 sn, sekme görünürken).
 * Yoklama iki okuma yapar (konuşma + ilk mesaj sayfası; `read_default` sınıfı).
 */
export const POLL_MS = 15_000;

/** Okunmamış sayacı için okunan konuşma sayısı (en yeni etkinlikli 100 açık konuşma; sözleşmenin üst sınırı). */
export const UNREAD_SCAN_LIMIT = 100;

/**
 * Mesajları en eskiden en yeniye, kimliğe göre tekilleştirerek birleştirir (Go en yeni önce verir; yoklama ve "daha
 * eski" sayfaları aynı mesajı yeniden getirebilir). Sıra `created_at`, eşitlikte kimlik (uuidv7, zamana göre artar).
 */
export function mergeMessages<T extends Pick<MessageDTO, 'message_id' | 'created_at'>>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  const byId = new Map<string, T>();
  for (const m of current) byId.set(m.message_id, m);
  for (const m of incoming) byId.set(m.message_id, m);
  return [...byId.values()].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.message_id.localeCompare(b.message_id),
  );
}

/** `incoming` içinde `current`'ta olmayan karşı taraf mesajlarının sayısı (yeni mesaj duyurusu). */
export function newIncomingCount(
  current: readonly MessageDTO[],
  incoming: readonly MessageDTO[],
): number {
  const known = new Set(current.map((m) => m.message_id));
  return incoming.filter((m) => !m.mine && !known.has(m.message_id)).length;
}

/**
 * Okundu işareti gerekiyor mu (BE-162: ekranda gösterilen en yeni mesajla çağrılır; işaret yalnız ileri gider). Kendi
 * mesajı gönderende işareti zaten ilerletir; aynı mesaj için ikinci çağrı yapılmaz.
 */
export function readMarkTarget(
  messages: readonly MessageDTO[],
  marked: string | undefined,
): string | undefined {
  const newest = messages.at(-1);
  if (!newest || newest.mine || newest.message_id === marked) return undefined;
  return newest.message_id;
}

/**
 * Şirket görünümünde öğrencinin adı (BE-162b): Go `student_name`'i yalnız şirket öğrenciyi o an düzey 3'te görürken
 * verir (izin geri alınınca düşer); yoksa `undefined` ve ekran "Öğrenci" yazar. İstemci adı başka yerden tamamlamaz.
 */
export function studentName(
  conversation: Pick<ConversationDTO, 'student_name'>,
): string | undefined {
  const name = conversation.student_name;
  if (!name) return undefined;
  const full = displayText(`${name.first_name} ${name.last_name}`).trim();
  return full || undefined;
}

/** Kısa gün, gün adı önce ("Çar 2 Ara"; koro-design panel `mesajlar.html`): konuşma listesi ve paneldeki mesaj saati. */
export function shortDay(format: ReturnType<typeof useFormatter>, iso: string): string {
  const date = new Date(iso);
  return `${format.dateTime(date, { weekday: 'short' })} ${format.dateTime(date, { day: 'numeric', month: 'short' })}`;
}

/** Okunmamış sayacı: Go'nun konuşma başına `unread_count`'larının toplamı. */
export function unreadTotal(items: readonly Pick<ConversationDTO, 'unread_count'>[]): number {
  return items.reduce((sum, c) => sum + Math.max(0, c.unread_count), 0);
}

/**
 * Gösterimde yön (bidi) gömme/geçersiz kılma/yalıtma karakterleri (U+202A–202E, U+2066–2069) ve satır sonu/sekme
 * dışındaki kontrol karakterleri görünür yer tutucuya (U+FFFD) çevrilir: Go yenilerini reddeder (422), ama eski ya da
 * beklenmedik bir metin "U+202E" ile görsel yanıltma yapamaz. Metin ayrıca `dir="auto"` öğede yalıtılır.
 */
const UNSAFE_DISPLAY =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu;

export function displayText(text: string): string {
  return text.replace(UNSAFE_DISPLAY, '\ufffd');
}

/** Gönderimde Go'nun reddettiği karakterler (satır sonu ve sekme serbest): kontrol ve yön karakterleri. */
export const UNSAFE_INPUT =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;

/** Go uzunluğu kod noktasıyla sayar (`utf8.RuneCountInString`); `string.length` emojiyi iki sayar. */
const codePoints = (text: string) => [...text].length;

/**
 * Mesaj yazma formu: metin 1–2000 karakter (sınır sözleşmeden), yalnız boşluk değil, kontrol/yön karakteri yok. Asıl
 * denetim Go'da; bu yalnız erken geri bildirim.
 */
export const messageFormSchema = z.object({
  text: z
    .string()
    .refine((text) => text.trim().length > 0, { message: 'forms.errors.required' })
    .refine((text) => codePoints(text) <= sendMyConversationMessageBodyTextMax, {
      message: 'forms.errors.tooLong',
    })
    .refine((text) => !UNSAFE_INPUT.test(text), {
      message: 'conversations.composer.unsafeCharacters',
    }),
});

export const MESSAGE_TEXT_MAX = sendMyConversationMessageBodyTextMax;
