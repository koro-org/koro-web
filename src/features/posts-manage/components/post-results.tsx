import { useFormatter, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { dagitimSayaci } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import { DurumCipi, type DurumTonu, YalinKart } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
import { Link } from '@/i18n/navigation';
import type { DispatchDTO, PostManageDTO } from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

/**
 * Duyuru sonuçları tablosu (WEB-113; prototip P2 `gonderiler.html`, brief 04 §4.9): başlık (+ Tanıtım), tür, kitle
 * (hedefli gönderide Go'nun yayımlanmış tahmini "yaklaşık N"), durum, yayın günü, beğeni, kaydetme ve gönderim (aynı
 * sayfadaki `listDispatches` ile `dispatch_id` üzerinden yalnız birleştirme: durum çipi gönderim çekmecesini açar, ulaşan
 * "en az N"). 1280 px altında sekiz sütun sığmaz: tür ayrı sütun değil, başlığın altında (WEB-206). Satır eylemleri (yayımla, sil, kitleye bildir) gönderinin sayfasında.
 */

const POST_TONU: Partial<Record<PostManageDTO['status'], DurumTonu>> = {
  published: 'basari',
  pending_review: 'uyari',
  hidden: 'notr',
  removed: 'hata',
};

const GONDERIM_TONU: Partial<Record<DispatchDTO['status'], DurumTonu>> = {
  completed: 'basari',
  failed: 'hata',
};

export function PostResultsTable({
  items,
  dispatches,
  paths,
  dispatchHref,
}: {
  items: readonly PostManageDTO[];
  dispatches: ReadonlyMap<string, DispatchDTO>;
  paths: Pick<OrgPanelPaths, 'post'>;
  /** Gönderim çekmecesinin adresi (listenin süzgeci ve sayfası korunur). */
  dispatchHref: (dispatchId: string) => string;
}) {
  const t = useTranslations('postsManage');
  const tDispatch = useTranslations('outreach.statuses');
  const format = useFormatter();
  const s = 'sonuclar.sutun' as const;
  return (
    <Table>
      <TableCaption className="sr-only">{t('sonuclar.tablo')}</TableCaption>
      <TableHead>
        <tr>
          <TableHeader scope="col">{t(`${s}.baslik`)}</TableHeader>
          <TableHeader scope="col" className="tablo:max-xl:hidden">
            {t(`${s}.tur`)}
          </TableHeader>
          <TableHeader scope="col">{t(`${s}.kitle`)}</TableHeader>
          <TableHeader scope="col">{t(`${s}.durum`)}</TableHeader>
          <TableHeader scope="col">{t(`${s}.yayin`)}</TableHeader>
          <TableHeader scope="col" className="text-end">
            {t(`${s}.begeni`)}
          </TableHeader>
          <TableHeader scope="col" className="text-end">
            {t(`${s}.kaydetme`)}
          </TableHeader>
          <TableHeader scope="col">{t(`${s}.gonderim`)}</TableHeader>
        </tr>
      </TableHead>
      <TableBody>
        {items.map((post) => {
          const dispatch = post.dispatch_id ? dispatches.get(post.dispatch_id) : undefined;
          return (
            <TableRow key={post.post_id}>
              <TableRowHeader>
                <span className="flex flex-col">
                  <Link
                    href={paths.post(post.post_id)}
                    className="font-medium text-foreground hover:text-primary hover:underline"
                  >
                    {post.title || t(`form.kinds.${post.kind}`)}
                  </Link>
                  <span className="panel-govde-kucuk font-normal text-muted-foreground">
                    {post.title ? (
                      <span className="hidden tablo:max-xl:inline">
                        {t(`form.kinds.${post.kind}`)}
                        {post.commercial_label ? ' · ' : null}
                      </span>
                    ) : null}
                    {post.commercial_label ? t('sonuclar.tanitim') : null}
                  </span>
                </span>
              </TableRowHeader>
              <TableCell label={t(`${s}.tur`)} className="tablo:max-xl:hidden">
                {t(`form.kinds.${post.kind}`)}
              </TableCell>
              <TableCell label={t(`${s}.kitle`)}>
                <span className="flex flex-col">
                  <span>{t(`sonuclar.hedef.${post.audience_kind}`)}</span>
                  <span className="panel-govde-kucuk text-muted-foreground">
                    {post.audience_kind === 'segment' &&
                    post.audience_size_estimate !== undefined ? (
                      <SayiMetni sayi={{ tur: 'yaklasik', deger: post.audience_size_estimate }} />
                    ) : (
                      '—'
                    )}
                  </span>
                </span>
              </TableCell>
              <TableCell label={t(`${s}.durum`)}>
                <DurumCipi ton={POST_TONU[post.status] ?? 'notr'}>
                  {t(`statuses.${post.status}`)}
                </DurumCipi>
              </TableCell>
              <TableCell label={t(`${s}.yayin`)} className="whitespace-nowrap">
                {post.published_at
                  ? // Prototip "Sal 1 Ara": gün adı önce.
                    `${format.dateTime(new Date(post.published_at), { weekday: 'short', timeZone: 'Europe/Istanbul' })} ${format.dateTime(new Date(post.published_at), { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' })}`
                  : '—'}
              </TableCell>
              <TableCell
                label={t(`${s}.begeni`)}
                className="text-muted-foreground tabular-nums md:text-end"
              >
                {format.number(post.like_count)}
              </TableCell>
              <TableCell
                label={t(`${s}.kaydetme`)}
                className="text-muted-foreground tabular-nums md:text-end"
              >
                {format.number(post.save_count)}
              </TableCell>
              <TableCell label={t(`${s}.gonderim`)}>
                {dispatch ? (
                  <span className="flex flex-col items-start gap-1">
                    <Link
                      href={dispatchHref(dispatch.dispatch_id)}
                      scroll={false}
                      data-gonderim={dispatch.dispatch_id}
                      className="rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <DurumCipi ton={GONDERIM_TONU[dispatch.status] ?? 'notr'}>
                        {tDispatch(dispatch.status)}
                      </DurumCipi>
                    </Link>
                    {dispatch.sent_count !== null && dispatch.sent_count !== undefined ? (
                      <span className="panel-govde-kucuk text-muted-foreground">
                        {t.rich('sonuclar.ulasti', {
                          sayi: () => (
                            <SayiMetni
                              sayi={dagitimSayaci(
                                dispatch.sent_count,
                                Boolean(dispatch.started_at),
                              )}
                            />
                          ),
                        })}
                      </span>
                    ) : null}
                  </span>
                ) : post.dispatch_id ? (
                  <Link
                    href={dispatchHref(post.dispatch_id)}
                    scroll={false}
                    data-gonderim={post.dispatch_id}
                  >
                    {t('sonuclar.gonderimGor')}
                  </Link>
                ) : (
                  <span className="panel-govde-kucuk text-muted-foreground">
                    {t('sonuclar.gonderimYok')}
                  </span>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** Hiç duyuru yok (prototip `bos`) ya da durum sekmesi boş (`filtre-bos`). */
export function PostResultsEmpty({
  filtered,
  newHref,
  clearHref,
}: {
  filtered: boolean;
  newHref: string;
  clearHref: string;
}) {
  const t = useTranslations('postsManage.sonuclar');
  return filtered ? (
    <BosDurum
      kind="no-results"
      title={t('filtreBos')}
      action={
        <Link href={clearHref} className={buttonVariants()}>
          {t('temizle')}
        </Link>
      }
    />
  ) : (
    <YalinKart>
      <BosDurum
        kind="start"
        title={t('bos')}
        description={t('bosMetin')}
        action={
          <Link href={newHref} className={buttonVariants()}>
            {t('yaz')}
          </Link>
        }
      />
    </YalinKart>
  );
}
