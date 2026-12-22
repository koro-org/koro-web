'use client';

import { BanIcon, FlagIcon, InfoIcon, MoreHorizontalIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { fieldId } from '@/components/forms/api-form';
import { OnayPenceresi } from '@/components/koro/panel/onay';
import { baglantiClassName, ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { paginationClassName } from '@/components/ui/pagination';
import { toast } from '@/components/ui/toast';
import { composerId, MessageComposer } from '@/features/conversations/components/message-composer';
import { displayText, mergeMessages, POLL_MS, shortDay } from '@/features/conversations/model';
import { eventPath, orgPath } from '@/features/public/paths';
import { Link, useRouter } from '@/i18n/navigation';
import {
  blockClubInquiryCompany,
  unblockClubInquiryCompany,
  withdrawClubInquiry,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import type {
  ClubInquiryDTO,
  ClubInquiryMessageDTO,
  ClubInquiryThreadDTO,
} from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { useReportProblem } from '@/lib/api/problem-boundary';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { orgPanelPaths } from '@/lib/routes';
import { usePageVisible } from '@/lib/use-page-visible';
import { cn } from '@/lib/utils';

import { type InquiryApi, inquiryApi, type InquirySurface, sideOf } from '../api';
import { counterpart, INQUIRY_MESSAGE_PAGE_SIZE, isActive, isOngoing, isWaiting } from '../model';
import { AnswerForm } from './answer-form';
import { InquiryChip } from './inquiry-chip';
import { InquiryReportDialog } from './inquiry-report';

/**
 * Bir talep ve iki kurumun yazışması (WEB-189; BE-289). Şirket ve kulüp/üniversite aynı ekranı görür: başlıkta konu, karşı
 * kurum, etkinlik ve durum; altında durumun ne anlama geldiği; mesajlar eskiden yeniye; en altta sıradaki iş (şirket:
 * yazma kutusu ve "Geri çek"; kulüp: önce yanıt, kabulden sonra yazma kutusu). Mesajın yazanı yalnız kurum adıyla
 * yazılır, kişi yok. Süren yazışmayı iki taraf da bitirebilir (geri alınamaz); menüde şikâyet, kulüp ve üniversitede
 * şirketten talep almayı kapatma var (WEB-203). Şirkete kapatıldığı hiçbir yerde yazılmaz. Canlı sinyal yok: açık talepte sekme görünürken `POLL_MS`'de bir yeniden okunur.
 *
 * Odak: kabulden sonra yazma alanına; bölümü kaldıran öteki sonuçlarda (ret, geri çekme, mesaj hakkı bitmesi) konu
 * başlığına gider. Durum açıklaması canlı bölgedir (`role="status"`), sonucu o söyler.
 */
export function InquiryThread({
  surface,
  first,
}: {
  surface: InquirySurface;
  first: ClubInquiryThreadDTO;
}) {
  const t = useTranslations('clubInquiries.thread');
  const tComposer = useTranslations('clubInquiries.composer');
  const { tk, has, audience } = useKeyTranslator();
  const reportProblem = useReportProblem();
  const router = useRouter();
  const api = useMemo(() => inquiryApi(surface), [surface]);
  const side = sideOf(surface);
  const [inquiry, setInquiry] = useState(first.inquiry);
  const [messages, setMessages] = useState(() => mergeMessages([], first.messages));
  const [olderCursor, setOlderCursor] = useState(first.next_cursor);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderErrorKey, setOlderErrorKey] = useState<string>();
  const [announcement, setAnnouncement] = useState('');
  const visible = usePageVisible();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<'composer' | 'heading'>(undefined);
  // Eylemden önce yola çıkan okuma, eylemin sonucunu eski hâliyle ezmesin.
  const version = useRef(0);
  const id = inquiry.club_inquiry_id;
  const other = counterpart(inquiry, side);
  const active = isActive(inquiry);

  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const refresh = useCallback(async () => {
    version.current += 1;
    const asked = version.current;
    try {
      const thread = await api.get(id, { limit: INQUIRY_MESSAGE_PAGE_SIZE });
      if (asked !== version.current) return;
      const known = new Set(messagesRef.current.map((m) => m.message_id));
      const added = thread.messages.filter(
        (m) => m.sender_side !== sideOf(surface) && !known.has(m.message_id),
      ).length;
      setInquiry(thread.inquiry);
      setMessages((current) => mergeMessages(current, thread.messages));
      if (added > 0) setAnnouncement(t('newMessages', { count: added }));
    } catch (error) {
      reportProblem(error);
      // Arka plan okuması: bir sonrakinde yeniden denenir (o zamana dek odak yerinde kalır).
      focusNext.current = undefined;
    }
  }, [api, id, reportProblem, surface, t]);

  useEffect(() => {
    if (!active || !visible) return;
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [active, visible, refresh]);

  useEffect(() => {
    const target =
      focusNext.current === 'composer'
        ? document.getElementById(fieldId(composerId(id), 'text'))
        : focusNext.current && heading.current;
    if (!target) return;
    focusNext.current = undefined;
    target.focus();
  }, [id, inquiry]);

  /** Talep, liste ve menüdeki sayı yeniden okunur. */
  const reload = (focus?: 'composer' | 'heading') => {
    focusNext.current = focus;
    void refresh();
    router.refresh();
  };
  /** Eylemin sonucu: yeni hâl hemen çizilir, gerisi arkadan yenilenir. */
  const settle = (next: ClubInquiryDTO, focus?: 'composer' | 'heading') => {
    setInquiry(next);
    reload(focus);
  };
  /** Talep başka yerde değişmiş: güncel hâli okunur, kalkan bölümün odağı başlığa gider. */
  const stale = () => {
    focusNext.current = 'heading';
    void refresh();
  };

  const loadOlder = async () => {
    if (!olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    setOlderErrorKey(undefined);
    try {
      const thread = await api.get(id, { limit: INQUIRY_MESSAGE_PAGE_SIZE, cursor: olderCursor });
      setMessages((current) => mergeMessages(current, thread.messages));
      setOlderCursor(thread.next_cursor);
    } catch (error) {
      reportProblem(error);
      setOlderErrorKey(problemMessageKey(error, has, audience));
    } finally {
      setLoadingOlder(false);
    }
  };

  // Son sözü karşı taraf söylediyse açmak onu okunmuş yaptı (Go). Yanıt bekleyen talep okununca kulübün sayısı düşmez.
  const countChanged =
    first.messages[0]?.sender_side !== side &&
    !(side === 'host' && isWaiting(first.inquiry.status));
  const waiting = isWaiting(inquiry.status);
  const spent = side === 'company' && inquiry.remaining_unanswered === 0;
  return (
    <section
      aria-labelledby="talep-konu"
      className="flex min-w-0 flex-col gap-4 rounded-2xl px-5 py-5 ring-1 ring-border ring-inset lg:px-6 [&_form]:mb-0"
    >
      <Header surface={surface} inquiry={inquiry} heading={heading}>
        {side === 'company' && waiting ? (
          <OnayPenceresi
            trigger={t('withdraw')}
            title={t('withdrawTitle')}
            body={t('withdrawBody', { name: other.name })}
            confirm={t('withdrawConfirm')}
            cancel={t('cancel')}
            run={async () => {
              try {
                return okData(await withdrawClubInquiry(surface.orgId, id));
              } catch (error) {
                if (error instanceof ApiError && error.code === 'messaging.invalid_state') stale();
                throw error;
              }
            }}
            onDone={(next) => settle(next, 'heading')}
          />
        ) : null}
        {isOngoing(inquiry) ? (
          <OnayPenceresi
            trigger={t('end')}
            title={t('endTitle')}
            body={t('endBody', { name: other.name })}
            confirm={t('end')}
            cancel={t('cancel')}
            run={async () => {
              try {
                return await api.end(id);
              } catch (error) {
                if (error instanceof ApiError && error.code === 'messaging.invalid_state') stale();
                throw error;
              }
            }}
            onDone={(next) => settle(next, 'heading')}
          />
        ) : null}
        <ThreadMenu
          surface={surface}
          api={api}
          inquiry={inquiry}
          messages={messages.filter((m) => m.sender_side !== side)}
          onBlocked={() => reload()}
        />
      </Header>
      <StatusNote surface={surface} inquiry={inquiry} />
      {countChanged ? <RefreshMenuCount /> : null}
      {side === 'host' && inquiry.company_blocked ? (
        <BlockedNote
          orgId={surface.orgId}
          company={inquiry.company}
          onOpened={() => reload('heading')}
        />
      ) : null}

      <section aria-labelledby="talep-mesajlar" className="mb-0 flex flex-col gap-3">
        <h3 id="talep-mesajlar" className="sr-only">
          {t('messages')}
        </h3>
        {olderCursor || olderErrorKey ? (
          <p className={cn(paginationClassName, 'm-0')}>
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
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {messages.map((m) => (
            <Message
              key={m.message_id}
              message={m}
              mine={m.sender_side === side}
              sender={m.sender_side === 'company' ? inquiry.company.name : inquiry.host.name}
            />
          ))}
        </ol>
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </section>

      {side === 'host' && waiting ? (
        <section aria-labelledby="talep-yanit" className="mb-0 border-t pt-4">
          <h3 id="talep-yanit" className="mt-0 mb-3 text-[15px] leading-[22px] font-bold">
            {t('answerTitle')}
          </h3>
          <AnswerForm
            orgId={surface.orgId}
            inquiryId={id}
            company={other.name}
            onAnswered={(next) =>
              settle(next, next.status === 'accepted' && next.can_send ? 'composer' : 'heading')
            }
            onStale={stale}
          />
        </section>
      ) : active ? (
        <section aria-labelledby="talep-yaz" className="mb-0 border-t pt-4">
          <h3 id="talep-yaz" className="sr-only">
            {t('writeTitle')}
          </h3>
          {inquiry.can_send && !spent ? (
            <MessageComposer
              panel
              id={id}
              send={(body, options) => api.send(id, body, options)}
              hint={
                <>
                  {side === 'company' && inquiry.remaining_unanswered !== undefined ? (
                    <span className="block">
                      {tComposer('limit', { count: inquiry.remaining_unanswered })}
                    </span>
                  ) : null}
                  <span className="block">{tComposer(`privacy.${side}`)}</span>
                </>
              }
              onSent={(message) => {
                setMessages((current) => mergeMessages(current, [message]));
                // Kalan hak yeniden okunana dek yerelde bir eksik; sınır ve `can_send` Go'nun.
                const left = inquiry.remaining_unanswered;
                settle(
                  left === undefined
                    ? inquiry
                    : { ...inquiry, remaining_unanswered: Math.max(left - 1, 0) },
                  left === 1 ? 'heading' : undefined,
                );
                setAnnouncement(t('sent'));
              }}
              onStateChanged={stale}
            />
          ) : (
            <p className="m-0 rounded-xl bg-muted p-4 text-center text-muted-foreground">
              {spent ? tComposer('spent', { name: other.name }) : tComposer('unavailable')}
            </p>
          )}
        </section>
      ) : null}
    </section>
  );
}

/** Menüdeki talep sayısı kabukta, önceki okumadan kalmadır: talep açılınca sayfa verisi bir kez yenilenir. */
function RefreshMenuCount() {
  const router = useRouter();
  useEffect(() => router.refresh(), [router]);
  return null;
}

function Header({
  surface,
  inquiry,
  heading,
  children,
}: {
  surface: InquirySurface;
  inquiry: ClubInquiryDTO;
  heading: React.RefObject<HTMLHeadingElement | null>;
  /** Sağdaki eylemler. */
  children: ReactNode;
}) {
  const t = useTranslations('clubInquiries');
  const side = sideOf(surface);
  const other = counterpart(inquiry, side);
  const orgHref = orgPath(other.kind, other.slug);
  const { event } = inquiry;
  // Kulüp kendi etkinliğinin panel sayfasına, ötekiler herkese açık sayfasına gider.
  const eventHref = event?.event_id
    ? surface.kind === 'club'
      ? orgPanelPaths('club', surface.orgId).event(event.event_id).home
      : eventPath(event.event_id, '')
    : undefined;
  const newTab = <span className="sr-only">{` (${t('thread.newTab')})`}</span>;
  const external = { target: '_blank', rel: 'noopener noreferrer' } as const;
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2
          ref={heading}
          id="talep-konu"
          tabIndex={-1}
          dir="auto"
          className="m-0 panel-baslik-2 break-words outline-none"
        >
          {displayText(inquiry.subject)}
        </h2>
        <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 break-words">
          {orgHref ? (
            <Link href={orgHref} {...external} className={baglantiClassName}>
              {other.name}
              {newTab}
            </Link>
          ) : (
            <span className="font-semibold">{other.name}</span>
          )}
          <InquiryChip inquiry={inquiry} side={side} />
        </p>
        <p className={cn(ikincilClassName, 'break-words')}>
          {t(`topics.${inquiry.topic}`)}
          {event ? (
            <>
              {' · '}
              {eventHref ? (
                <Link
                  href={eventHref}
                  {...(surface.kind === 'club' ? {} : external)}
                  className={cn(baglantiClassName, 'font-normal')}
                >
                  {displayText(event.title)}
                  {surface.kind === 'club' ? null : newTab}
                </Link>
              ) : (
                <span dir="auto">{displayText(event.title)}</span>
              )}
            </>
          ) : null}
        </p>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * Seyrek işler (öğrenci konuşmasındaki menünün panel hâli): şikâyet ve kulüpte, üniversitede şirketten talep almayı
 * kapatma. Şirkette karşı taraf henüz yazmadıysa yapılacak iş yok, düğme çizilmez.
 */
function ThreadMenu({
  surface,
  api,
  inquiry,
  messages,
  onBlocked,
}: {
  surface: InquirySurface;
  api: InquiryApi;
  inquiry: ClubInquiryDTO;
  /** Karşı tarafın mesajları. */
  messages: ClubInquiryMessageDTO[];
  onBlocked: () => void;
}) {
  const t = useTranslations('clubInquiries.thread');
  const tReport = useTranslations('clubInquiries.report');
  const button = useRef<HTMLButtonElement>(null);
  const [reporting, setReporting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const side = sideOf(surface);
  const { company } = inquiry;
  if (side === 'company' && messages.length === 0) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={button}
          aria-label={t('menu')}
          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
        >
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-55">
          <DropdownMenuItem className="min-h-11" onSelect={() => setReporting(true)}>
            <FlagIcon aria-hidden="true" />
            {tReport('title')}
          </DropdownMenuItem>
          {side === 'host' && !inquiry.company_blocked ? (
            <DropdownMenuItem
              variant="destructive"
              className="min-h-11"
              onSelect={() => setBlocking(true)}
            >
              <BanIcon aria-hidden="true" />
              {t('block')}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <InquiryReportDialog
        open={reporting}
        onOpenChange={setReporting}
        returnFocus={button}
        api={api}
        inquiryId={inquiry.club_inquiry_id}
        side={side}
        messages={messages}
      />
      {side === 'host' ? (
        <OnayPenceresi
          opened={{ open: blocking, onOpenChange: setBlocking, returnFocus: button }}
          title={t('blockTitle', { name: company.name })}
          body={t('blockBody')}
          confirm={t('blockConfirm')}
          cancel={t('cancel')}
          run={async () => okData(await blockClubInquiryCompany(surface.orgId, company.org_id))}
          onDone={onBlocked}
        />
      ) : null}
    </>
  );
}

/** Durumun ne anlama geldiği ve sıradaki adım; değişince ekran okuyucuya duyurulur. */
function StatusNote({ surface, inquiry }: { surface: InquirySurface; inquiry: ClubInquiryDTO }) {
  const t = useTranslations('clubInquiries.notes');
  const format = useFormatter();
  const side = sideOf(surface);
  return (
    <p role="status" className="m-0 flex items-start gap-2 panel-govde">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span>
        {t(
          inquiry.ended_at
            ? `${side}.ended.${inquiry.ended_by ?? 'host'}`
            : `${side}.${inquiry.status}`,
          {
            name: counterpart(inquiry, side).name,
            date: format.dateTime(new Date(inquiry.expires_at), { day: 'numeric', month: 'long' }),
          },
        )}
      </span>
    </p>
  );
}

/** Şirketten talep alınmıyor (yalnız kulüp ve üniversitede); yeniden açmak onay istemez. */
function BlockedNote({
  orgId,
  company,
  onOpened,
}: {
  orgId: string;
  company: ClubInquiryDTO['company'];
  onOpened: () => void;
}) {
  const t = useTranslations('clubInquiries.thread');
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted px-4 py-3">
      <p className="m-0 panel-govde">{t('blocked', { name: company.name })}</p>
      <ActionButton
        appearance={{ variant: 'outline', size: 'sm' }}
        run={async () => okData(await unblockClubInquiryCompany(orgId, company.org_id))}
        onDone={() => {
          toast.success(t('unblocked', { name: company.name }));
          onOpened();
        }}
      >
        {t('unblock')}
      </ActionButton>
    </div>
  );
}

/** Tek mesaj: kendi kurumunun mesajı sağda ve çerçeveli; yazan yalnız kurum adıyla (`p4-mesaj` görünümü). */
function Message({
  message: m,
  mine,
  sender,
}: {
  message: ClubInquiryMessageDTO;
  mine: boolean;
  sender: string;
}) {
  const format = useFormatter();
  return (
    <li
      className={cn(
        'flex max-w-full min-w-0 flex-col gap-0.5 rounded-2xl px-4 py-3 sm:max-w-4/5',
        mine ? 'self-end bg-card ring-[1.5px] ring-border ring-inset' : 'self-start bg-muted',
      )}
    >
      <p className="m-0 text-xs leading-4 font-bold break-words text-muted-foreground">{sender}</p>
      <p dir="auto" className="m-0 panel-govde break-words whitespace-pre-wrap">
        {displayText(m.text)}
      </p>
      <p className={ikincilClassName}>
        <time dateTime={m.created_at}>
          {`${shortDay(format, m.created_at)}, ${format.dateTime(new Date(m.created_at), { hour: '2-digit', minute: '2-digit' })}`}
        </time>
      </p>
    </li>
  );
}
