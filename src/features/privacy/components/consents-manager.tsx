'use client';

import { ChevronDownIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { QueryStatus } from '@/components/actions/query-status';
import { LoadMore } from '@/components/load-more';
import { NoticeText } from '@/features/consent/notice-text';
import { collectableConsents, consentProof } from '@/features/consent/notices';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { useRouter } from '@/i18n/navigation';
import { listMyConsents, useRecordMyConsent } from '@/lib/api/generated/endpoints/consent/consent';
import type {
  ConsentDTO,
  ConsentStateDTO,
  ListCurrentNoticesAudience,
  MyConsentsDTO,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import { PRIVACY_CONSENT_PURPOSES } from './privacy-form';

/**
 * İzinler (koro-design B26 "İzinler" `koro-izinler`; WEB-111, WEB-120): `listMyConsents` + yürürlükteki rıza metinleri
 * tek satır listesi. Satır: amacın adı (verilebilenlerde altında "Rıza metnini oku"), sağda durum ("Açık"/"Kapalı")
 * ve metin düğmesi: "İzin ver" (gösterilen metnin kanıtıyla) ya da "Geri çek" (her zaman serbest). Gizlilik ayarlarının
 * aynası olan amaçlar (keşfedilebilirlik, iletişim paylaşımı) aynı sayfanın "Görünürlük" anahtarlarında yönetilir: o
 * form varsa burada tekrarlanmaz. Form yoksa (öğrenci doğrulaması yok ya da düştü) burada görünür: verilmişse geri
 * çekilir (WEB-130, KVKK; `recordMyConsent` doğrulama aramaz, Go ayarı ve iletişim paylaşımlarını da kapatır),
 * verilemez (ayar öğrenci profiline bağlı). Toplanamayan ya da etkinlik kaydına bağlı (`scope_id`) güncel rızalar aynı
 * listede, yalnız geri çekilebilir; kayıt başına verilen amaçların metni çıkmaz (`collectableConsents`). İsteğe bağlı
 * rızalar kayıt formunda sorulmaz (Q-101), ilk kez burada verilir. Tarihçe ("Geçmiş") açılır bölümde, imleçle
 * sayfalanır.
 */
const MIRRORED = new Set<string>(Object.values(PRIVACY_CONSENT_PURPOSES));

const stateKey = (c: { purpose_code: string; scope_id?: string }) =>
  `${c.purpose_code}:${c.scope_id ?? ''}`;

/** Satır içi metin düğmesi (`koro-metin-dugme`): "Geri çek", "İzin ver". */
const metinDugme =
  'inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 text-[15px] font-semibold text-foreground underline underline-offset-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

export function ConsentsManager({
  consents,
  audience,
  mirroredInForm = true,
}: {
  consents: MyConsentsDTO;
  audience: ListCurrentNoticesAudience;
  /** Ayna amaçlar sayfadaki gizlilik formunda yönetiliyor mu (öğrenci profili varsa evet). */
  mirroredInForm?: boolean;
}) {
  const t = useTranslations('privacy.consents');
  const notices = useCurrentNotices(audience);
  const router = useRouter();
  const { mutateAsync } = useRecordMyConsent();
  const refresh = () => router.refresh();

  const current = new Map(consents.current.map((c) => [stateKey(c), c]));
  const texts = collectableConsents(notices.data ?? []);
  const titles = new Map(texts.map((n) => [n.purpose_code, n.title]));
  const shownKeys = new Set(texts.map((n) => stateKey(n)));
  // Metinler yüklenmeden "diğer" satırlar kurulmaz (yoksa her izin bir an metinsiz görünür).
  const others = notices.data ? consents.current.filter((c) => !shownKeys.has(stateKey(c))) : [];
  const title = (purpose: string) => titles.get(purpose) ?? purpose;
  const hidden = (purpose: string) => mirroredInForm && MIRRORED.has(purpose);
  const rows = texts.filter((n) => !hidden(n.purpose_code));
  const otherRows = others.filter((c) => !hidden(c.purpose_code));

  const withdraw = (c: ConsentStateDTO) => () =>
    mutateAsync({
      data: { action: 'withdrawn', purpose_code: c.purpose_code, scope_id: c.scope_id },
    });

  return (
    <div className="flex flex-col gap-6">
      <QueryStatus query={notices} loading={t('loading')} />
      {notices.isSuccess && rows.length === 0 && otherRows.length === 0 ? (
        <p className="m-0 rounded-2xl bg-muted p-5 text-muted-foreground">{t('noTexts')}</p>
      ) : null}
      {rows.length > 0 || otherRows.length > 0 ? (
        <ul className="m-0 list-none p-0">
          {rows.map((notice) => {
            const state = current.get(stateKey(notice));
            const granted = state?.state === 'granted';
            const id = `consent-${notice.purpose_code}`;
            return (
              <IzinSatiri
                key={notice.notice_version_id}
                id={id}
                title={notice.title}
                granted={granted}
                text={<NoticeText notice={notice} summary={t('readText')} />}
                action={
                  granted ? (
                    <ActionButton run={withdraw(state)} onDone={refresh} className={metinDugme}>
                      {t('withdraw')}
                    </ActionButton>
                  ) : MIRRORED.has(notice.purpose_code) ? null : (
                    <ActionButton
                      run={() =>
                        mutateAsync({
                          data: {
                            action: 'granted',
                            purpose_code: notice.purpose_code,
                            ...consentProof(notice),
                          },
                        })
                      }
                      onDone={refresh}
                      className={metinDugme}
                    >
                      {t('grant')}
                    </ActionButton>
                  )
                }
              />
            );
          })}
          {otherRows.map((c) => (
            <IzinSatiri
              key={stateKey(c)}
              id={`consent-${stateKey(c).replace(/[^A-Za-z0-9_-]/g, '-')}`}
              title={
                c.scope_id ? `${title(c.purpose_code)} (${t('scoped')})` : title(c.purpose_code)
              }
              granted={c.state === 'granted'}
              action={
                c.state === 'granted' ? (
                  <ActionButton run={withdraw(c)} onDone={refresh} className={metinDugme}>
                    {t('withdraw')}
                  </ActionButton>
                ) : null
              }
            />
          ))}
        </ul>
      ) : null}
      <ConsentHistory first={consents} title={title} />
    </div>
  );
}

/** İzin satırı (`koro-ayar-satiri` + `koro-izinler__sag`): ad (ve rıza metni), sağda durum ve eylem. */
function IzinSatiri({
  id,
  title,
  granted,
  text,
  action,
}: {
  id: string;
  title: string;
  granted: boolean;
  text?: ReactNode;
  action: ReactNode;
}) {
  const t = useTranslations('privacy.consents');
  return (
    <li
      aria-labelledby={id}
      className="flex min-h-13 items-center justify-between gap-4 border-t-[1.5px] py-2 text-[15px] [&_details]:text-sm [&_summary]:min-h-11 [&_summary]:font-semibold"
    >
      <div className="flex min-w-0 flex-col">
        <span id={id}>{title}</span>
        {text}
      </div>
      <span className="inline-flex shrink-0 items-center gap-3 text-muted-foreground">
        {granted ? t('stateOn') : t('stateOff')}
        {action}
      </span>
    </li>
  );
}

function ConsentHistory({
  first,
  title,
}: {
  first: MyConsentsDTO;
  title: (purpose: string) => string;
}) {
  const t = useTranslations('privacy.consents');
  const format = useFormatter();
  const pages = useCursorPages<ConsentDTO>(first, (cursor) => listMyConsents({ cursor }));
  return (
    <details className="group border-t-[1.5px] [&>summary]:flex [&>summary]:min-h-13 [&>summary]:cursor-pointer [&>summary]:list-none [&>summary]:items-center [&>summary]:justify-between [&>summary]:gap-3 [&>summary]:font-bold [&>summary::-webkit-details-marker]:hidden">
      <summary>
        {t('historyTitle')}
        <ChevronDownIcon
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      {pages.items.length === 0 ? (
        <p className="m-0 pb-4 text-muted-foreground">{t('historyEmpty')}</p>
      ) : (
        <ol className="m-0 mb-4 list-none p-0 text-sm text-muted-foreground [&>li]:py-1.5">
          {pages.items.map((item) => (
            <li key={item.consent_id}>
              <time dateTime={item.occurred_at}>
                {format.dateTime(new Date(item.occurred_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>{' '}
              {t(item.action === 'granted' ? 'historyGranted' : 'historyWithdrawn', {
                purpose: title(item.purpose_code),
              })}
            </li>
          ))}
        </ol>
      )}
      <LoadMore pages={pages} />
    </details>
  );
}
