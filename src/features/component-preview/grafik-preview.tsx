import { CircleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Basamak } from '@/components/koro/grafik/basamak';
import { Bolumlu, BolumluCubuk } from '@/components/koro/grafik/bolumlu';
import { CubukListesi } from '@/components/koro/grafik/cubuk-listesi';
import { GrafikIskelet } from '@/components/koro/grafik/grafik';
import { OlcerListesi } from '@/components/koro/grafik/olcer';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import { kitleTahmini, metrikSayisi, ulasilanKitle } from '@/components/koro/grafik/sayi';

import {
  SAMPLE_GONDERIM_DURUMLARI,
  SAMPLE_HAKLAR,
  SAMPLE_KITLELER,
  SAMPLE_TALEPLER,
  SAMPLE_TESLIM,
  SAMPLE_ULASIM,
  SAMPLE_ULASIM_ESIK_ALTI,
} from './grafik-sample-data';

const kart = 'flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-5';

/**
 * Panel grafiklerinin önizlemesi (WEB-108): `/bilesenler`'de keşif bileşenlerinin altında, panel yoğunluğunda; beyaz ve
 * gece (`data-theme="gece"` alt ağacı) alt alta. WEB-113/114 örnek kullanımı buradan alır.
 */
export function GrafikPreview() {
  const t = useTranslations('componentPreview.grafik');
  return (
    <section aria-labelledby="bilesen-grafik" className="mb-8" data-density="panel">
      <h2 id="bilesen-grafik">{t('title')}</h2>
      <GrafikOrnekleri />
      <div
        data-theme="gece"
        className="mt-6 rounded-koro-pano border bg-background p-4 text-foreground sm:p-6"
      >
        <GrafikOrnekleri />
      </div>
    </section>
  );
}

function GrafikOrnekleri() {
  const t = useTranslations('componentPreview.grafik');
  const durumlar = SAMPLE_GONDERIM_DURUMLARI.map((satir) =>
    satir.anahtar === 'failed'
      ? {
          ...satir,
          ad: (
            <>
              <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0 text-destructive" />
              {satir.ad}
            </>
          ),
        }
      : satir,
  );
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className={kart}>
        <h3>{t('bolumlu')}</h3>
        <Bolumlu
          etiket={t('teslimEtiketi')}
          parcalar={SAMPLE_TESLIM}
          palet="teslim"
          tablo={{ ad: t('teslimDurumu'), deger: t('sayi') }}
        />
        <Bolumlu
          etiket={t('talepEtiketi')}
          parcalar={SAMPLE_TALEPLER}
          palet="talep"
          tablo={{ ad: t('durum'), deger: t('sayi') }}
        />
        <p className="flex items-center gap-3 text-sm text-muted-foreground">
          <BolumluCubuk
            etiket={t('teslimEtiketi')}
            parcalar={SAMPLE_TESLIM}
            palet="teslim"
            olcu="ince"
            className="max-w-32"
          />
          {t('ince')}
        </p>
      </div>

      <div className={kart}>
        <h3>{t('basamak')}</h3>
        <Basamak
          baslik={t('basamakBaslik')}
          baslikGizli
          adimlar={SAMPLE_ULASIM}
          tablo={{ ad: t('adim'), deger: t('kisi') }}
        />
        <Basamak
          baslik={t('basamakEsikBaslik')}
          adimlar={SAMPLE_ULASIM_ESIK_ALTI}
          tablo={{ ad: t('adim'), deger: t('kisi') }}
        />
      </div>

      <div className={kart}>
        <h3>{t('cubukListesi')}</h3>
        <CubukListesi
          baslik={t('kitleBaslik')}
          satirlar={SAMPLE_KITLELER}
          tablo={{ ad: t('kitle'), deger: t('tahmin') }}
        />
        <CubukListesi
          baslik={t('durumBaslik')}
          satirlar={durumlar}
          tablo={{ ad: t('durum'), deger: t('sayi') }}
        />
      </div>

      <div className={kart}>
        <h3>{t('olcer')}</h3>
        <OlcerListesi
          baslik={t('olcerBaslik')}
          baslikGizli
          olcerler={SAMPLE_HAKLAR}
          tablo={{ ad: t('hak') }}
        />
      </div>

      <div className={kart}>
        <h3>{t('sayilar')}</h3>
        <ul className="flex flex-col gap-2 text-sm">
          <li>
            <SayiMetni
              sayi={ulasilanKitle({ count: 1800, below_threshold: false })}
              niteleyiciClassName="text-muted-foreground"
            />
          </li>
          <li>
            <SayiMetni
              sayi={kitleTahmini({ count: 1250, below_threshold: false })}
              birim="ogrenci"
            />
          </li>
          <li>
            <SayiMetni
              sayi={kitleTahmini({ count: null, below_threshold: true })}
              birim="ogrenci"
            />
          </li>
          <li>
            <SayiMetni sayi={metrikSayisi({ format: 'rate', value: 0.5 })} />
          </li>
          <li>
            <SayiMetni sayi={metrikSayisi({ format: 'rate', value: null })} />
          </li>
        </ul>
      </div>

      <div className={kart} aria-busy="true">
        <h3>{t('iskelet')}</h3>
        <span className="sr-only">{t('yukleniyor')}</span>
        <GrafikIskelet />
      </div>
    </div>
  );
}
