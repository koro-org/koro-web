import { useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { EtkinlikKarti } from '@/components/koro/etkinlik-karti';
import { EtkinlikListesi, EtkinlikSatiri } from '@/components/koro/etkinlik-satiri';
import { FilterBar } from '@/components/koro/filter-bar';
import { InstagramGlifi } from '@/components/koro/instagram-glifi';
import { KaynakRozeti, KaynakSatiri } from '@/components/koro/kaynak';
import { KIRPMA_KADRAJLARI, KirpmaKapak } from '@/components/koro/kirpma-kapak';
import { KulupKarti, UniversiteKutusu } from '@/components/koro/kulup-karti';
import { DATE_PARAM, isDatePreset } from '@/components/koro/dates';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

import { KoroSaveDemo } from './koro-save-demo';
import {
  SAMPLE_CLUBS,
  SAMPLE_EVENTS,
  SAMPLE_FILTER_CATEGORIES,
  SAMPLE_FILTER_UNIVERSITIES,
  SAMPLE_NOW,
  SAMPLE_UNIVERSITIES,
} from './koro-sample-data';

/** Önizleme yolu (istemci dosyasındaki `PREVIEW_PATH` ile aynı; sunucu modülü istemci dosyasından değer almaz). */
const PATH = '/bilesenler';

export type KoroPreviewSearch = Record<string, string | string[] | undefined>;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const oneOf = <T extends string>(value: string | undefined, options: readonly { value: T }[]) =>
  options.find((option) => option.value === value)?.value;

/**
 * Keşif bileşenlerinin önizlemesi (WEB-097): `/bilesenler`'de katmanların altında, sunucuda çizilir (filtre çubuğu
 * gerçek GET formu; adres değişince seçili çipler ve etkin filtreler görünür). WEB-098/099/100 örnek kullanımı
 * buradan alır. Koyu tema örneği `data-theme="gece"` alt ağacında.
 */
export function KoroPreview({ search }: { search: KoroPreviewSearch }) {
  const t = useTranslations('componentPreview.koro');
  const tSource = useTranslations('koro.source');
  const date = one(search[DATE_PARAM]);
  const [first, second, third] = SAMPLE_EVENTS;

  return (
    <section aria-labelledby="bilesen-kesif" className="mb-8">
      <h2 id="bilesen-kesif">{t('title')}</h2>

      <h3>{t('filters')}</h3>
      <FilterBar
        path={PATH}
        search={{ label: t('searchEvents'), value: one(search.ara), minLength: 2, maxLength: 100 }}
        fields={[
          {
            kind: 'select',
            name: 'universite',
            label: t('university'),
            value: oneOf(one(search.universite), SAMPLE_FILTER_UNIVERSITIES),
            options: SAMPLE_FILTER_UNIVERSITIES,
          },
          {
            kind: 'select',
            name: 'kategori',
            label: t('category'),
            value: oneOf(one(search.kategori), SAMPLE_FILTER_CATEGORIES),
            options: SAMPLE_FILTER_CATEGORIES,
          },
        ]}
        more={[
          {
            kind: 'text',
            name: 'sehir',
            label: t('city'),
            value: one(search.sehir),
            maxLength: 60,
          },
        ]}
        dates={{ value: isDatePreset(date) ? date : undefined }}
        chips={[
          {
            name: 'ucretsiz',
            label: t('price'),
            value: one(search.ucretsiz) === '1' ? '1' : undefined,
            options: [{ value: '1', label: t('free') }],
          },
        ]}
      />

      <h3>{t('cards')}</h3>
      <p className="text-sm text-muted-foreground">{t('grid')}</p>
      <ul className="mb-6 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {SAMPLE_EVENTS.map((event, index) => (
          <li key={event.id} id={event.id} className="min-w-0">
            <EtkinlikKarti
              event={event}
              headingLevel={4}
              now={SAMPLE_NOW}
              showAdded={event.kind === 'imported'}
              save={index < 2 ? <KoroSaveDemo title={event.title} /> : undefined}
            />
          </li>
        ))}
      </ul>

      <h3>{t('strip')}</h3>
      <ul className="mb-6 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {[first!, second!].map((event) => (
          <li key={event.id} className="min-w-0">
            <EtkinlikKarti event={event} layout="vertical" headingLevel={4} now={SAMPLE_NOW} />
          </li>
        ))}
      </ul>

      <h3>{t('calendar')}</h3>
      <div className="mb-6 flex flex-wrap items-end gap-8 rounded-koro-kart bg-muted p-6 pt-8">
        <TakvimYapragi date={first!.startsAt} timeZone={first!.timeZone} />
        <TakvimYapragi date={second!.startsAt} timeZone={second!.timeZone} framed />
        <TakvimYapragi date={third!.startsAt} timeZone={third!.timeZone} size="sm" />
      </div>

      <h3>{t('covers')}</h3>
      <ul className="mb-6 grid list-none grid-cols-2 gap-4 p-0 lg:grid-cols-4">
        {KIRPMA_KADRAJLARI.map((kadraj, index) => (
          <li key={kadraj} className="min-w-0">
            <KirpmaKapak
              kadraj={kadraj}
              label={[t('category'), t('university'), t('free'), t('city')][index]}
              className="rounded-koro-kart"
            />
          </li>
        ))}
      </ul>

      <h3>{t('rows')}</h3>
      <EtkinlikListesi className="mb-6">
        <EtkinlikSatiri event={first!} status="registered" headingLevel={4} />
        <EtkinlikSatiri event={second!} status="new" headingLevel={4} />
        <EtkinlikSatiri event={SAMPLE_EVENTS[3]!} status="full" headingLevel={4} />
      </EtkinlikListesi>

      <h3>{t('clubs')}</h3>
      <ul className="mb-4 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {SAMPLE_CLUBS.map((club) => (
          <li key={club.id} className="min-w-0">
            <KulupKarti
              club={club}
              headingLevel={4}
              action={
                <Link href={`${PATH}#${club.id}`} className={buttonVariants({ size: 'sm' })}>
                  {t('follow')}
                </Link>
              }
            />
          </li>
        ))}
      </ul>
      <ul className="mb-6 grid list-none gap-4 p-0 sm:grid-cols-2">
        {SAMPLE_UNIVERSITIES.map((university) => (
          <li key={university.id} className="min-w-0">
            <UniversiteKutusu university={university} headingLevel={4} />
          </li>
        ))}
      </ul>

      <h3>{t('source')}</h3>
      <div className="mb-6 flex flex-col gap-3">
        {second!.source ? (
          <KaynakSatiri source={second!.source} timeZone="Europe/Istanbul" />
        ) : null}
        {third!.source ? <KaynakSatiri source={third!.source} timeZone="Europe/Istanbul" /> : null}
        <p className="flex gap-4">
          {second!.source ? <KaynakRozeti source={second!.source} /> : null}
          {third!.source ? <KaynakRozeti source={third!.source} /> : null}
        </p>
        <p className="flex flex-wrap items-center">
          <a
            href="https://www.instagram.com/ornekkulup/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center font-semibold text-foreground underline-offset-2 hover:underline"
          >
            <InstagramGlifi label={null} />
            {tSource('followOnInstagram')}
          </a>
          <InstagramGlifi size="lg" />
        </p>
      </div>

      <h3>{t('empty')}</h3>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <BosDurum
          kind="start"
          title={t('emptyStart')}
          action={
            <Link href={PATH} className={buttonVariants()}>
              {t('emptyStartAction')}
            </Link>
          }
        />
        <BosDurum
          kind="no-results"
          title={t('emptyNoResults')}
          action={
            <Link href={PATH} className={buttonVariants({ variant: 'outline' })}>
              {t('emptyNoResultsAction')}
            </Link>
          }
        />
      </div>

      <div
        data-theme="gece"
        className="grid grid-cols-1 gap-4 rounded-koro-pano border bg-background p-4 text-foreground sm:grid-cols-2 sm:p-6"
      >
        <EtkinlikKarti event={second!} layout="vertical" headingLevel={4} now={SAMPLE_NOW} />
        {/* `min-w-0` + `grid-cols-1`: satırın kırpılan başlığı ızgara öğesini 360 px'den genişletmesin. */}
        <div className="flex min-w-0 flex-col gap-4">
          <EtkinlikListesi>
            <EtkinlikSatiri event={first!} status="registered" headingLevel={4} />
          </EtkinlikListesi>
          <KulupKarti club={SAMPLE_CLUBS[0]!} headingLevel={4} />
        </div>
      </div>
    </section>
  );
}
