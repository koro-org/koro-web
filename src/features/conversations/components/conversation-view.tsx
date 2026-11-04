'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { isTermsAcceptanceRequired } from '@/components/forms/terms-retry';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { paginationClassName } from '@/components/ui/pagination';
import { ReportAction } from '@/features/feed/components/report-action';
import { reportReasonBody } from '@/features/feed/report';
import { BlockCompanyButton } from '@/features/kvkk/components/access-grants';
import { Link } from '@/i18n/navigation';
import type { ConversationDTO, MessageDTO, MessageList } from '@/lib/api/generated/model';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

import { type ConversationApi, conversationApi, type ConversationSurface, ownSide } from '../api';
import {
  displayText,
  MESSAGE_PAGE_SIZE,
  mergeMessages,
  newIncomingCount,
  POLL_MS,
  readMarkTarget,
} from '../model';
import { useConversationLive, usePageVisible } from '../use-live';
import { MessageComposer } from './message-composer';

/**
 * Konuşma ekranı (WEB-047, BE-162): mesajlar eskiden yeniye (Go en yeni önce verir; "daha eski" `next_cursor` ile),
 * yazma kutusu `can_send`'e göre, sessize al/aç, kalıcı kapat (onaylı). Gerçek zamanlı sinyal (BE-162b, WEB-056):
 * açık konuşmada sekme görünürken WebSocket (`useConversationLive`); bu konuşmanın sinyalinde konuşma + ilk mesaj
 * sayfası REST'ten yeniden okunur (sinyal metin taşımaz). Bağlantı yokken yedek yoklama `POLL_MS`; sekme görünür
 * olunca hemen okunur. Ekranda görünen en yeni karşı taraf mesajıyla okundu işareti (`mark…Read`; karşı tarafa
 * gösterilmez). Mesaj metni düz metindir (`displayText` + `dir="auto"`: HTML yok, yön karakteri görsel yanıltma
 * yapamaz). Karşı tarafın mesajı şikâyet edilebilir (BE-162b; kapalı konuşmada da). Öğrenci yüzeyinde şirketi
 * engelleme (konuşmayı kapatır; şirket engeli öğrenmez) ve şirketi şikâyet (`target_type=org`).
 */
export function ConversationView({
  surface,
  initial,
  first,
  studentProfileHref,
}: {
  surface: ConversationSurface;
  initial: ConversationDTO;
  first: MessageList;
  /** Şirket görünümünde düzey 3 profil bağlantısı (Go `student_user_id` verdiyse). */
  studentProfileHref?: string;
}) {
  const t = useTranslations('conversations.detail');
  const tStatus = useTranslations('conversations.statuses');
  const { tk, has, audience } = useKeyTranslator();
  const api = useMemo(() => conversationApi(surface), [surface]);
  const id = initial.conversation_id;

  const [conversation, setConversation] = useState(initial);
  const [messages, setMessages] = useState(() => mergeMessages([], first.items));
  const [olderCursor, setOlderCursor] = useState(first.next_cursor);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderErrorKey, setOlderErrorKey] = useState<string>();
  const [announcement, setAnnouncement] = useState('');
  const visible = usePageVisible();
  const marked = useRef(initial.last_read_message_id);
  // Koşul kabulü bekleniyorsa (Go 403) okundu işareti kabul edilene dek yeniden denenmez.
  const markBlocked = useRef(false);
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const refresh = useCallback(async () => {
    try {
      const [next, page] = await Promise.all([
        api.get(id),
        api.messages(id, { limit: MESSAGE_PAGE_SIZE }),
      ]);
      const added = newIncomingCount(messagesRef.current, page.items);
      setConversation(next);
      setMessages((current) => mergeMessages(current, page.items));
      if (added > 0) setAnnouncement(t('newMessages', { count: added }));
    } catch {
      // Sessiz: bir sonraki yoklamada yeniden denenir (sayfa açıkken ağ kopabilir).
    }
  }, [api, id, t]);

  const open = conversation.status === 'open';
  const live = useConversationLive(surface, open && visible, {
    onSignal: (signal) => {
      if (signal.conversationId === id) void refresh();
    },
    onReconnect: () => void refresh(),
  });

  // Yedek yoklama: yalnız canlı bağlantı yokken.
  useEffect(() => {
    if (!open || !visible || live.connected) return;
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [open, visible, live.connected, refresh]);

  // Sekmeye geri dönülünce beklemeden yenile (ilk çizimde değil: veri sunucudan taze geldi).
  const wasVisible = useRef(true);
  useEffect(() => {
    if (visible && !wasVisible.current && open) void refresh();
    wasVisible.current = visible;
  }, [visible, open, refresh]);

  useEffect(() => {
    const target = readMarkTarget(messages, marked.current);
    if (!target || !visible || markBlocked.current) return;
    marked.current = target;
    api.markRead(id, target).catch((error: unknown) => {
      // İşaret düşmediyse bir sonraki görünür mesajda yeniden denenir (koşul kapısında değil).
      if (isTermsAcceptanceRequired(error)) markBlocked.current = true;
      if (marked.current === target) marked.current = undefined;
    });
  }, [api, id, messages, visible]);

  const loadOlder = async () => {
    if (!olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    setOlderErrorKey(undefined);
    try {
      const page = await api.messages(id, { limit: MESSAGE_PAGE_SIZE, cursor: olderCursor });
      setMessages((current) => mergeMessages(current, page.items));
      setOlderCursor(page.next_cursor);
    } catch (error) {
      setOlderErrorKey(problemMessageKey(error, has, audience));
    } finally {
      setLoadingOlder(false);
    }
  };

  return (
    <>
      {conversation.subject ? (
        <p className="text-muted-foreground">
          {t('subject')} <span dir="auto">{displayText(conversation.subject)}</span>
        </p>
      ) : null}
      <p className="flex flex-wrap items-center gap-2">
        <Badge variant={statusBadgeVariant(conversation.status)}>
          {tStatus(conversation.status)}
        </Badge>
        {conversation.muted ? <Badge variant="outline">{t('mutedBadge')}</Badge> : null}
        {studentProfileHref ? <Link href={studentProfileHref}>{t('studentProfile')}</Link> : null}
      </p>
      {surface.kind === 'me' ? (
        <Notice role="note" className="mb-4">
          {t('contactNotice')}
        </Notice>
      ) : null}

      <SectionCard aria-labelledby="conversation-messages">
        <h2 id="conversation-messages">{t('messagesTitle')}</h2>
        {olderCursor || olderErrorKey ? (
          <p className={paginationClassName}>
            {olderCursor ? (
              <button
                type="button"
                className={buttonVariants({ variant: 'outline' })}
                aria-disabled={loadingOlder || undefined}
                onClick={() => void loadOlder()}
              >
                {loadingOlder ? t('loadingOlder') : t('loadOlder')}
              </button>
            ) : null}
            {olderErrorKey ? (
              <span role="alert" className="text-sm font-medium text-destructive">
                {tk(olderErrorKey)}
              </span>
            ) : null}
          </p>
        ) : null}
        {messages.length > 0 ? (
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {messages.map((m) => (
              <MessageItem key={m.message_id} message={m} surface={surface} api={api} />
            ))}
          </ol>
        ) : (
          <p className="text-muted-foreground">{t('noMessages')}</p>
        )}
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </SectionCard>

      <SectionCard aria-labelledby="conversation-reply">
        <h2 id="conversation-reply">{t('replyTitle')}</h2>
        {conversation.can_send ? (
          <MessageComposer
            api={api}
            conversationId={id}
            onSent={(message) => {
              // Gönderim kapıdan geçti: koşullar kabul edilmiş, okundu işareti yeniden açık.
              markBlocked.current = false;
              marked.current = message.message_id;
              setMessages((current) => mergeMessages(current, [message]));
              // Şirketin yanıtsız sınırı (5) ya da durum değişmiş olabilir: `can_send` Go'dan.
              void refresh();
            }}
            onStateChanged={() => void refresh()}
          />
        ) : (
          <Notice role="status">{t(cannotSendKey(conversation, surface))}</Notice>
        )}
      </SectionCard>

      <SectionCard aria-labelledby="conversation-actions">
        <h2 id="conversation-actions">{t('actionsTitle')}</h2>
        <ul className="m-0 flex list-none flex-wrap items-start gap-2 p-0">
          <li>
            <ActionButton
              run={() => api.setMuted(id, !conversation.muted)}
              onDone={() => setConversation((c) => ({ ...c, muted: !c.muted }))}
            >
              {conversation.muted ? t('unmute') : t('mute')}
            </ActionButton>
          </li>
          {open ? (
            <li>
              <ActionButton
                run={() => api.close(id)}
                onDone={(closed) => setConversation(closed)}
                confirm={t('closeConfirm')}
              >
                {t('close')}
              </ActionButton>
            </li>
          ) : null}
          {surface.kind === 'me' && conversation.company ? (
            <>
              <li>
                <BlockCompanyButton
                  orgId={conversation.company.org_id}
                  onDone={() => void refresh()}
                />
              </li>
              <li>
                <ReportAction
                  target={{ target_type: 'org', target_id: conversation.company.org_id }}
                />
              </li>
            </>
          ) : null}
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">
          {t(surface.kind === 'me' ? 'muteHintStudent' : 'muteHintCompany')}
        </p>
      </SectionCard>
    </>
  );
}

/**
 * Yazılamıyorsa nedeni. Kapalıda kimin kapattığı (öğrencinin engellemesi şirkete "öğrenci kapattı" görünür; engel
 * söylenmez). Açık ama `can_send=false`: şirkette yanıtsız sınır (5) ya da askıdaki şirket, öğrencide şirketin
 * durumu; Go nedeni ayrıca vermez.
 */
export function cannotSendKey(
  conversation: Pick<ConversationDTO, 'status' | 'closed_by'>,
  surface: ConversationSurface,
) {
  const me = surface.kind === 'me';
  if (conversation.status === 'closed') {
    if (!conversation.closed_by) return 'closed' as const;
    if ((conversation.closed_by === 'student') === me) return 'closedByYou' as const;
    return me ? ('closedByCompany' as const) : ('closedByStudent' as const);
  }
  return me ? ('cannotSendStudent' as const) : ('cannotSendCompany' as const);
}

/**
 * Tek mesaj: kendi mesajı sağda. Gönderen metinle de yazılır (renk tek ipucu değil). Şirket görünümünde başka ekip
 * üyesinin mesajı "ekip" diye ayrılır (Go `mine`; üye kimliği gösterilmez).
 */
function MessageItem({
  message: m,
  surface,
  api,
}: {
  message: MessageDTO;
  surface: ConversationSurface;
  api: ConversationApi;
}) {
  const t = useTranslations('conversations.detail');
  const format = useFormatter();
  const sender = m.mine
    ? t('senderYou')
    : m.sender_side === 'student'
      ? t('senderStudent')
      : surface.kind === 'me'
        ? t('senderCompany')
        : t('senderTeam');
  return (
    <li
      className={cn(
        'max-w-[min(36rem,90%)] min-w-0 rounded-lg border px-3 py-2',
        m.mine ? 'ms-auto border-primary/30 bg-primary/5' : 'me-auto bg-card',
      )}
    >
      <p className="m-0 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{sender}</span> ·{' '}
        <time dateTime={m.created_at}>
          {format.dateTime(new Date(m.created_at), { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </p>
      <p dir="auto" className="m-0 mt-1 break-words whitespace-pre-wrap">
        {displayText(m.text)}
      </p>
      {m.sender_side !== ownSide(surface) ? (
        <div className="mt-1">
          <MessageReport api={api} message={m} />
        </div>
      ) : null}
    </li>
  );
}

/**
 * Mesajı şikâyet et (BE-162b): yalnız karşı tarafın mesajında (kendi tarafın mesajı Go'da 422). Gövde gönderi
 * şikâyetiyle aynı (`ReportReasonBody`); `Idempotency-Key` gövdeye bağlı (ağ hatasından sonra yeniden deneme ikinci
 * kopya açmaz). Şirketin yöneticisi MFA'lı oturum ister (`useStepUpGuard`). Mesaj metni gövdeye girmez: Go şikâyet
 * edilen mesajı ve öncesindeki 5 mesajı kendi kopyalar.
 */
function MessageReport({ api, message }: { api: ConversationApi; message: MessageDTO }) {
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  return (
    <ReportAction
      target={{
        target_type: 'message',
        target_id: message.message_id,
        send: (values) =>
          guard(() => {
            const body = reportReasonBody(values);
            return api.report(message.conversation_id, message.message_id, body, {
              headers: idempotency.headers(body),
            });
          }),
      }}
    />
  );
}
