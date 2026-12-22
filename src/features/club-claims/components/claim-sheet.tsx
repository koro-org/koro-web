'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { lazyForm } from '@/components/forms/lazy-form';
import {
  KoroSheet,
  KoroSheetClose,
  KoroSheetContent,
  KoroSheetTrigger,
} from '@/components/koro/koro-sheet';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { CLUB_CLAIMS_PATH } from '@/lib/routes';

const ClubClaimForm = lazyForm({
  name: 'club-claim',
  load: () => import('./club-claim-form').then((module) => module.ClubClaimForm),
});

/**
 * Kulüp sayfasının en altındaki "Bu kulübü yönetiyor musun? **Sahiplen**" (koro-design S1 `#sahiplen-sheet`) ve
 * sahiplenilmiş kulüpte başlığın `⋯` menüsündeki "Yönetici olmak için başvur" (koro-design#3 D2): pencere
 * oturum kapalıysa giriş istemi ("Sahiplenmek için giriş yap." + Giriş yap; dönüşte bu sayfa), açıksa sahiplenme
 * başvurusu (`ClubClaimForm`: kulüpteki görev + kanıt), gönderilince sonuç ("Başvurunu aldık." + Kulüp sayfasına dön ·
 * Kulüplerim'e git). Kim başvurabilir (doğrulanmış, reşit, aynı üniversite) Go'nun kuralı; ret formun hata yolundan.
 */
export function ClaimSheet({
  clubId,
  signInHref,
  trigger,
  appearance = 'link',
}: {
  clubId: string;
  /** Oturum kapalıysa giriş adresi (`?next=` bu sayfa); açıksa yok. */
  signInHref?: { pathname: string; query: Record<string, string> };
  /** Tetikleyici metni ("Sahiplen" ya da "Yönetici olmak için başvur"). */
  trigger: string;
  /** `link`: sayfa sonundaki altı çizili metin; `menu`: `⋯` menüsünün öğesi (şikâyet et ile aynı görünüm). */
  appearance?: 'link' | 'menu';
}) {
  const t = useTranslations('clubClaims.sheet');
  const [done, setDone] = useState(false);
  return (
    <KoroSheet onOpenChange={(open) => (open ? undefined : setDone(false))}>
      <KoroSheetTrigger asChild>
        <button
          type="button"
          className={
            appearance === 'menu'
              ? buttonVariants({ variant: 'ghost' })
              : 'inline-flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold text-foreground underline underline-offset-[3px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring'
          }
        >
          {trigger}
        </button>
      </KoroSheetTrigger>
      <KoroSheetContent
        title={t('title')}
        actions={
          done ? (
            <>
              <KoroSheetClose className={buttonVariants({ variant: 'secondary' })}>
                {t('back')}
              </KoroSheetClose>
              <Link href={CLUB_CLAIMS_PATH} className={buttonVariants()}>
                {t('toMyClubs')}
              </Link>
            </>
          ) : undefined
        }
      >
        {signInHref ? (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-lg font-bold">{t('signInTitle')}</p>
            <p className="m-0 text-[15px] text-muted-foreground">{t('signInBody')}</p>
            <p className="mt-2 mb-0">
              <Link href={signInHref} rel="nofollow" className={buttonVariants()}>
                {t('signIn')}
              </Link>
            </p>
          </div>
        ) : done ? (
          <div role="status" className="flex flex-col gap-2">
            <p className="m-0 text-xl font-bold tracking-[-0.015em]">{t('doneTitle')}</p>
            <p className="m-0 text-[15px] text-muted-foreground">{t('doneBody')}</p>
          </div>
        ) : (
          <ClubClaimForm clubId={clubId} onClaimed={() => setDone(true)} />
        )}
      </KoroSheetContent>
    </KoroSheet>
  );
}
