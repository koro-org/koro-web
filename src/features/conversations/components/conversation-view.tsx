'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { BellIcon, BellOffIcon, MoreHorizontalIcon, XIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { isTermsAcceptanceRequired } from '@/components/forms/terms-retry';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { paginationClassName } from '@/components/ui/pagination';
import { ReportAction } from '@/features/feed/components/report-action';
import { reportReasonBody } from '@/features/feed/report';
import { BlockCompanyButton } from '@/features/kvkk/components/access-grants';
import { Link } from '@/i18n/navigation';
import type { ConversationDTO, MessageDTO, MessageList } from '@/lib/api/generated/model';
import { useApiAction } from '@/lib/actions/use-api-action';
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
  onChanged,
}: {
  surface: ConversationSurface;
  initial: ConversationDTO;
  first: MessageList;
  /** Konuşma kapanınca (sayfa başındaki durum rozeti ve gelen kutusu için; öğrencide `router.refresh`). */
  onChanged?: () => void;
  /** Şirket görünümünde düzey 3 profil bağlantısı (Go `student_user_id` verdiyse). */
  studentProfileHref?: string;
}) {
  const t = useTranslations('conversations.detail');
  const { tk, has, audience } = useKeyTranslator();
  const api = useMemo(() => conversationApi(surface), [surface]);
  const id = initial.conversation_id;

  const [conversation, setConversation] = useState(initial);
  const [messages, setMessages] = useState(() => mergeMessages([], first.items));
  const [olderCursor, setOlderCursor] = useState(first.next_cursor);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderErrorKey, setOlderErrorKey] = useState<string>();
  const [announcement, setAnnouncement] = useState('');
  const [closing, setClosing] = useState(false);
  const closeAction = useApiAction();
  const muteAction = useApiAction();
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

  const closeIt = async () => {
    const result = await closeAction.run(() => api.close(id));
    if (!result.ok) return;
    setConversation(result.value);
    setClosing(false);
    toast.info(t('closedDone'));
    onChanged?.();
  };

  // Sistem satırları (S1 `koro-balon-sistem`, BE-242; yalnız öğrencide): açık konuşmanın başı yüklendiyse kabul ve
  // yürürlükteki e-posta paylaşımı, kapalıda yalnız kapanış.
  const company = conversation.company?.name;
  const systemLines =
    surface.kind !== 'me'
      ? []
      : !open
        ? [t('system.closed')]
        : olderCursor
          ? []
          : [
              t('system.accepted'),
              ...(conversation.contact_shared_at && company
                ? [t('system.emailShared', { company })]
                : []),
            ];

  return (
    <>
      {studentProfileHref || conversation.muted ? (
        <p className="mb-3 flex flex-wrap items-center gap-2">
          {conversation.muted ? <Badge variant="outline">{t('mutedBadge')}</Badge> : null}
          {studentProfileHref ? <Link href={studentProfileHref}>{t('studentProfile')}</Link> : null}
        </p>
      ) : null}

      <section aria-labelledby="conversation-messages" className="mb-0">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="conversation-messages"
            className="my-0 text-[15px] leading-[22px] font-bold text-muted-foreground"
          >
            {t('messagesTitle')}
          </h2>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t('menu')}
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              <MoreHorizontalIcon aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  void muteAction
                    .run(() => api.setMuted(id, !conversation.muted))
                    .then((result) => {
                      if (!result.ok) return;
                      toast.info(conversation.muted ? t('unmutedDone') : t('mutedDone'));
                      setConversation((c) => ({ ...c, muted: !c.muted }));
                    });
                }}
              >
                {conversation.muted ? (
                  <BellIcon aria-hidden="true" />
                ) : (
                  <BellOffIcon aria-hidden="true" />
                )}
                {conversation.muted ? t('unmute') : t('mute')}
              </DropdownMenuItem>
              {open ? (
                <DropdownMenuItem onSelect={() => setClosing(true)}>
                  <XIcon aria-hidden="true" />
                  {t('close')}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {muteAction.errorKey ? (
          <FieldError role="alert">{tk(muteAction.errorKey)}</FieldError>
        ) : null}
        {olderCursor || olderErrorKey ? (
          <p className={paginationClassName}>
            {olderCursor ? (
              <button
                type="button"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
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
        {messages.length > 0 || systemLines.length > 0 ? (
          <ol className="my-4 flex list-none flex-col gap-3 p-0">
            {systemLines.map((line) => (
              <li
                key={line}
                className="self-center rounded-full bg-secondary px-3 py-1 text-center text-sm leading-5 text-muted-foreground"
              >
                {line}
              </li>
            ))}
            {messages.map((m) => (
              <MessageItem key={m.message_id} message={m} surface={surface} api={api} />
            ))}
          </ol>
        ) : null}
        {messages.length > 0 ? null : (
          <p className="my-4 text-muted-foreground">{t('noMessages')}</p>
        )}
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </section>

      <section aria-labelledby="conversation-reply" className="mb-0 border-t-[1.5px] pt-3">
        <h2 id="conversation-reply" className="sr-only">
          {t('replyTitle')}
        </h2>
        {conversation.can_send ? (
          <MessageComposer
            api={api}
            conversationId={id}
            onSent={(message) => {
              // Gönderim kapıdan geçti: koşullar kabul edilmiş, okundu işareti yeniden açık.
              markBlocked.current = false;
              marked.current = message.message_id;
              setMessages((current) => mergeMessages(current, [message]));
              toast.success(t('sentDone'));
              // Şirketin yanıtsız sınırı (5) ya da durum değişmiş olabilir: `can_send` Go'dan.
              void refresh();
            }}
            onStateChanged={() => void refresh()}
          />
        ) : (
          <p role="status" className="rounded-xl bg-muted p-4 text-center text-muted-foreground">
            {t(cannotSendKey(conversation, surface))}
          </p>
        )}
      </section>

      {surface.kind === 'me' ? (
        <>
          <p role="note" className="mt-4 text-sm text-muted-foreground">
            {t('contactNotice')}
          </p>
          {conversation.company ? (
            <ul className="m-0 flex list-none flex-wrap items-start gap-2 p-0">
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
            </ul>
          ) : null}
        </>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{t('muteHintCompany')}</p>
      )}

      <AlertDialog open={closing} onOpenChange={(next) => !closeAction.pending && setClosing(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('closeTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('closeConfirm')}</AlertDialogDescription>
          </AlertDialogHeader>
          {closeAction.errorKey ? (
            <FieldError role="alert">{tk(closeAction.errorKey)}</FieldError>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <button
              type="button"
              className={buttonVariants({ variant: 'destructive' })}
              aria-disabled={closeAction.blocked || undefined}
              onClick={() => void closeIt()}
            >
              {t('close')}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
        'max-w-[min(80%,520px)] min-w-0 rounded-[18px] px-4 py-3',
        m.mine
          ? 'self-end rounded-br-md bg-koro-mor text-koro-mor-ustu'
          : 'self-start rounded-bl-md bg-secondary text-secondary-foreground',
      )}
    >
      <p className="sr-only">{sender}</p>
      <p dir="auto" className="m-0 text-base leading-6 break-words whitespace-pre-wrap">
        {displayText(m.text)}
      </p>
      <p
        className={cn('m-0 mt-0.5 text-[13px] leading-[18px]', !m.mine && 'text-muted-foreground')}
      >
        <time dateTime={m.created_at}>
          {format.dateTime(new Date(m.created_at), { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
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
