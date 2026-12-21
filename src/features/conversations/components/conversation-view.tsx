'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { BanIcon, BellIcon, BellOffIcon, FlagIcon, MoreHorizontalIcon, XIcon } from 'lucide-react';
import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { isTermsAcceptanceRequired } from '@/components/forms/terms-retry';
import { useStepUpGuard } from '@/components/forms/step-up';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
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
import { Link } from '@/i18n/navigation';
import { blockCompany } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ConversationDTO, MessageDTO, MessageList } from '@/lib/api/generated/model';
import { useApiAction } from '@/lib/actions/use-api-action';
import { okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useReportProblem } from '@/lib/api/problem-boundary';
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
  shortDay,
  studentName,
} from '../model';
import { useConversationLive, usePageVisible } from '../use-live';
import { ConversationReportDialog } from './conversation-report';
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
 *
 * İki yüzeyin görünümü ayrı (WEB-143), davranışı ve istekleri ortak: öğrenci sitesi (koro-design `konusma.html`) mor
 * balon ve `⋯` menüsü (WEB-145: sessize al, kapat, şikâyet et [mesaj ya da şirket, `ConversationReportDialog`],
 * şirketi engelle [onaylı]; balonda düğme yok, iletişim bilgisi notu yazma kutusunun altında); şirket paneli
 * (`mesajlar.html` `p4-konusma`) çizgili kart, başlıkta ad + "Kapat"/"Sessize al",
 * çerçeveli kendi mesajı, gönderen adı ve balonun altında şikâyet. Sessize almanın kapsamı panelde yalnız sessizdeyken
 * başlığın altında yazar.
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
  const tComposer = useTranslations('conversations.composer');
  const blockT = useTranslations('kvkk.blocks');
  const { tk, has, audience } = useKeyTranslator();
  const reportProblem = useReportProblem();
  const api = useMemo(() => conversationApi(surface), [surface]);
  const id = initial.conversation_id;

  const [conversation, setConversation] = useState(initial);
  const [messages, setMessages] = useState(() => mergeMessages([], first.items));
  const [olderCursor, setOlderCursor] = useState(first.next_cursor);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderErrorKey, setOlderErrorKey] = useState<string>();
  const [announcement, setAnnouncement] = useState('');
  const [closing, setClosing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const closeAction = useApiAction();
  const blockAction = useApiAction();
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
    } catch (error) {
      reportProblem(error);
      // Diğer hatalar sessiz: bir sonraki yoklamada yeniden denenir (sayfa açıkken ağ kopabilir).
    }
  }, [api, id, reportProblem, t]);

  const panel = surface.kind === 'org';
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
      reportProblem(error);
      // İşaret düşmediyse bir sonraki görünür mesajda yeniden denenir (koşul kapısında değil).
      if (isTermsAcceptanceRequired(error)) markBlocked.current = true;
      if (marked.current === target) marked.current = undefined;
    });
  }, [api, id, messages, reportProblem, visible]);

  const loadOlder = async () => {
    if (!olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    setOlderErrorKey(undefined);
    try {
      const page = await api.messages(id, { limit: MESSAGE_PAGE_SIZE, cursor: olderCursor });
      setMessages((current) => mergeMessages(current, page.items));
      setOlderCursor(page.next_cursor);
    } catch (error) {
      reportProblem(error);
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

  // Şirketi engelle (öğrenci): Go konuşmayı kapatır; şirket engeli öğrenmez, kapanışı "öğrenci kapattı" görür.
  const blockIt = async (orgId: string) => {
    const result = await blockAction.run(async () => okData(await blockCompany(orgId)));
    if (!result.ok) return;
    setBlocking(false);
    toast.info(t('blockedDone'));
    await refresh();
    onChanged?.();
  };

  const toggleMute = async () => {
    const result = await muteAction.run(() => api.setMuted(id, !conversation.muted));
    if (!result.ok) return;
    toast.info(conversation.muted ? t('unmutedDone') : t('mutedDone'));
    setConversation((c) => ({ ...c, muted: !c.muted }));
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

  const systemItems = systemLines.map((line) => (
    <li
      key={line}
      className="self-center rounded-full bg-secondary px-3 py-1 text-center text-sm leading-5 text-muted-foreground"
    >
      {line}
    </li>
  ));

  const muteLabel = conversation.muted ? t('unmute') : t('mute');
  const blockTarget = conversation.company;
  const muteError = muteAction.errorKey ? (
    <FieldError role="alert">{tk(muteAction.errorKey)}</FieldError>
  ) : null;
  // Panelde konuşmanın başlığı h2'dir (öğrenci adı), mesajlar ve yazma kutusu onun altında.
  const SubHeading = panel ? 'h3' : 'h2';

  const body = (
    <>
      <section aria-labelledby="conversation-messages" className="mb-0">
        {panel ? (
          <SubHeading id="conversation-messages" className="sr-only">
            {t('messagesTitle')}
          </SubHeading>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <SubHeading
                id="conversation-messages"
                className="my-0 text-[15px] leading-[22px] font-bold text-muted-foreground"
              >
                {t('messagesTitle')}
              </SubHeading>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={t('menu')}
                  className={buttonVariants({ variant: 'ghost', size: 'icon' })}
                >
                  <MoreHorizontalIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-55">
                  <DropdownMenuItem
                    className={menuItemClassName}
                    onSelect={() => void toggleMute()}
                  >
                    {conversation.muted ? (
                      <BellIcon aria-hidden="true" />
                    ) : (
                      <BellOffIcon aria-hidden="true" />
                    )}
                    {muteLabel}
                  </DropdownMenuItem>
                  {open ? (
                    <DropdownMenuItem
                      className={menuItemClassName}
                      onSelect={() => setClosing(true)}
                    >
                      <XIcon aria-hidden="true" />
                      {t('close')}
                    </DropdownMenuItem>
                  ) : null}
                  {conversation.company || messages.some((m) => m.sender_side === 'company') ? (
                    <DropdownMenuItem
                      className={menuItemClassName}
                      onSelect={() => setReporting(true)}
                    >
                      <FlagIcon aria-hidden="true" />
                      {t('report')}
                    </DropdownMenuItem>
                  ) : null}
                  {conversation.company ? (
                    <DropdownMenuItem
                      variant="destructive"
                      className={menuItemClassName}
                      onSelect={() => setBlocking(true)}
                    >
                      <BanIcon aria-hidden="true" />
                      {blockT('block')}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {muteError}
          </>
        )}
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
          <ol className={cn('flex list-none flex-col gap-3 p-0', panel ? 'm-0' : 'my-4')}>
            {open ? systemItems : null}
            {messages.map((m) => (
              <MessageItem key={m.message_id} message={m} surface={surface} api={api} />
            ))}
            {open ? null : systemItems}
          </ol>
        ) : null}
        {messages.length > 0 ? null : (
          <p className={cn('text-muted-foreground', panel ? 'm-0' : 'my-4')}>{t('noMessages')}</p>
        )}
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </section>

      <section
        aria-labelledby="conversation-reply"
        className={cn('mb-0 pt-3', panel ? 'border-t' : 'border-t-[1.5px]')}
      >
        <SubHeading id="conversation-reply" className="sr-only">
          {t('replyTitle')}
        </SubHeading>
        {conversation.can_send ? (
          <MessageComposer
            panel={panel}
            id={id}
            send={(body, options) => api.send(id, body, options)}
            hint={
              // "Kalan: N" yalnız Go kalan hakkı gönderdiyse (BE-266); 0 iken kutu hiç çizilmez (`can_send`).
              !panel
                ? undefined
                : conversation.remaining_unanswered === undefined
                  ? tComposer('hintCompany')
                  : tComposer('hintCompanyRemaining', { count: conversation.remaining_unanswered })
            }
            onSent={(message) => {
              // Gönderim kapıdan geçti: koşullar kabul edilmiş, okundu işareti yeniden açık.
              markBlocked.current = false;
              marked.current = message.message_id;
              setMessages((current) => mergeMessages(current, [message]));
              // Kalan hak (BE-266) yeniden okunana dek yerelde bir eksik; sınır ve `can_send` Go'dan.
              setConversation((c) =>
                c.remaining_unanswered === undefined
                  ? c
                  : { ...c, remaining_unanswered: Math.max(c.remaining_unanswered - 1, 0) },
              );
              toast.success(t('sentDone'));
              // Şirketin yanıtsız sınırı (5) ya da durum değişmiş olabilir: `can_send` Go'dan.
              void refresh();
            }}
            onStateChanged={() => void refresh()}
          />
        ) : (
          <p
            role="status"
            className={cn(
              'rounded-xl bg-muted p-4 text-center text-muted-foreground',
              panel && 'mb-0',
            )}
          >
            {t(cannotSendKey(conversation, surface))}
          </p>
        )}
        {panel ? null : (
          <p role="note" className="mt-2 mb-0 text-[13px] leading-[18px] text-muted-foreground">
            {t('contactNotice')}
          </p>
        )}
      </section>
    </>
  );

  return (
    <>
      {panel ? (
        <section
          aria-labelledby="konusma-ad"
          className="flex min-w-0 flex-col gap-4 rounded-2xl px-5 py-5 ring-1 ring-border ring-inset lg:px-6"
        >
          <PanelHeader conversation={conversation} studentProfileHref={studentProfileHref}>
            {open ? (
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setClosing(true)}
                className={buttonVariants({ variant: 'destructive', size: 'sm' })}
              >
                {t('closeShort')}
              </button>
            ) : null}
            {open || conversation.muted ? (
              <button
                type="button"
                aria-disabled={muteAction.blocked || undefined}
                onClick={() => void toggleMute()}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {muteLabel}
              </button>
            ) : null}
          </PanelHeader>
          {muteError}
          {body}
        </section>
      ) : (
        <>
          {conversation.muted ? (
            <p className="mb-3 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{t('mutedBadge')}</Badge>
            </p>
          ) : null}
          {body}
          <ConversationReportDialog
            open={reporting}
            onOpenChange={setReporting}
            api={api}
            messages={messages}
            company={conversation.company}
          />
          {blockTarget ? (
            <AlertDialog
              open={blocking}
              onOpenChange={(next) => !blockAction.pending && setBlocking(next)}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{blockT('block')}</AlertDialogTitle>
                  <AlertDialogDescription>{blockT('blockConfirm')}</AlertDialogDescription>
                </AlertDialogHeader>
                {blockAction.errorKey ? (
                  <FieldError role="alert">{tk(blockAction.errorKey)}</FieldError>
                ) : null}
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                  <button
                    type="button"
                    className={buttonVariants({ variant: 'destructive' })}
                    aria-disabled={blockAction.blocked || undefined}
                    onClick={() => void blockIt(blockTarget.org_id)}
                  >
                    {blockT('block')}
                  </button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}
        </>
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

/** Öğrenci menüsünün öğesi (koro-design `koro-konusma__menu-oge`): 44 px satır, 15 px kalın yazı. */
const menuItemClassName = 'min-h-11 text-[15px] font-semibold';

/**
 * Panelde konuşmanın başlığı (koro-design `p4-konusma__ust`): öğrencinin adı yalnız Go `student_name` verdiyse
 * (`studentName`), yoksa "Öğrenci konuşması"; altında konu ve düzey 3 profil bağlantısı. Sessizdeyken neyin sustuğu
 * yazılır.
 */
function PanelHeader({
  conversation: c,
  studentProfileHref,
  children,
}: {
  conversation: ConversationDTO;
  studentProfileHref?: string;
  /** Eylemler: "Kapat", "Sessize al". */
  children: ReactNode;
}) {
  const t = useTranslations('conversations.detail');
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
      <div className="flex min-w-0 flex-col">
        <h2 id="konusma-ad" dir="auto" className="m-0 panel-baslik-2 break-words">
          {studentName(c) ?? t('studentTitle')}
        </h2>
        {c.subject || studentProfileHref ? (
          <p className={ikincilClassName}>
            {c.subject ? <span dir="auto">{displayText(c.subject)}</span> : null}
            {c.subject && studentProfileHref ? ' · ' : null}
            {studentProfileHref ? (
              <Link href={studentProfileHref}>{t('studentProfile')}</Link>
            ) : null}
          </p>
        ) : null}
        {c.muted ? (
          <p className={cn(ikincilClassName, 'mt-1')}>
            <BellOffIcon aria-hidden="true" className="mr-1 inline size-3.5 align-[-2px]" />
            <span className="font-semibold">{t('mutedBadge')}.</span> {t('muteHintCompany')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/**
 * Yazılamıyorsa nedeni. Kapalıda kimin kapattığı (öğrencinin engellemesi şirkete "öğrenci kapattı" görünür; engel
 * söylenmez). Açık ama `can_send=false`: şirkette kalan hak (`remaining_unanswered`, BE-266) 0 ise öğrencinin yanıtı
 * bekleniyor; değilse yanıtsız sınır ya da askıdaki şirket (Go nedeni ayrıca vermez); öğrencide şirketin durumu.
 */
export function cannotSendKey(
  conversation: Pick<ConversationDTO, 'status' | 'closed_by' | 'remaining_unanswered'>,
  surface: ConversationSurface,
) {
  const me = surface.kind === 'me';
  if (conversation.status === 'closed') {
    if (!conversation.closed_by) return 'closed' as const;
    if ((conversation.closed_by === 'student') === me) return 'closedByYou' as const;
    return me ? ('closedByCompany' as const) : ('closedByStudent' as const);
  }
  if (me) return 'cannotSendStudent' as const;
  return conversation.remaining_unanswered === 0
    ? ('awaitingStudentReply' as const)
    : ('cannotSendCompany' as const);
}

/**
 * Tek mesaj: kendi mesajı sağda. Gönderen metinle de yazılır (renk tek ipucu değil). Şirket görünümünde başka ekip
 * üyesinin mesajı "ekip" diye ayrılır (Go `mine`; üye kimliği gösterilmez). Panelde (`p4-mesaj`) gönderen görünür
 * yazılır, kendi mesajı dolgusuz çerçeveli kutudur, "Mesajı şikâyet et" balonun altındadır. Öğrenci sitesinde
 * (`koro-balon`) balonda düğme yok: mesaj şikâyeti konuşma menüsündeki "Şikâyet et"tedir (WEB-145).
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
  const reportable = m.sender_side !== ownSide(surface);
  if (surface.kind === 'org') {
    return (
      <li
        className={cn(
          'flex max-w-full min-w-0 flex-col gap-0.5 sm:max-w-4/5',
          m.mine ? 'items-end self-end' : 'items-start self-start',
        )}
      >
        <div
          className={cn(
            'flex max-w-full min-w-0 flex-col gap-0.5 rounded-2xl px-4 py-3',
            m.mine ? 'bg-card ring-[1.5px] ring-border ring-inset' : 'bg-muted',
          )}
        >
          <p className="m-0 text-xs leading-4 font-bold text-muted-foreground">{sender}</p>
          <p dir="auto" className="m-0 panel-govde break-words whitespace-pre-wrap">
            {displayText(m.text)}
          </p>
          <p className={ikincilClassName}>
            <time dateTime={m.created_at}>
              {`${shortDay(format, m.created_at)}, ${format.dateTime(new Date(m.created_at), { hour: '2-digit', minute: '2-digit' })}`}
            </time>
          </p>
        </div>
        {reportable ? (
          <MessageReport
            api={api}
            message={m}
            label={t('reportMessage')}
            className="panel:px-2 panel:text-[13px] lg:panel:min-h-8"
          />
        ) : null}
      </li>
    );
  }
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
    </li>
  );
}

/**
 * Mesajı şikâyet et (BE-162b): yalnız karşı tarafın mesajında (kendi tarafın mesajı Go'da 422). Gövde gönderi
 * şikâyetiyle aynı (`ReportReasonBody`); `Idempotency-Key` gövdeye bağlı (ağ hatasından sonra yeniden deneme ikinci
 * kopya açmaz). Şirketin yöneticisi MFA'lı oturum ister (`useStepUpGuard`). Mesaj metni gövdeye girmez: Go şikâyet
 * edilen mesajı ve öncesindeki 5 mesajı kendi kopyalar.
 */
function MessageReport({
  api,
  message,
  ...look
}: {
  api: ConversationApi;
  message: MessageDTO;
} & Pick<ComponentProps<typeof ReportAction>, 'label' | 'className'>) {
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  return (
    <ReportAction
      {...look}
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
