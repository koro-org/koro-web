'use client';

import { BookmarkIcon, EyeOffIcon, FlagIcon, HeartIcon, MoreHorizontalIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { KoroSheet, KoroSheetContent } from '@/components/koro/koro-sheet';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';
import type { ViewerDTO } from '@/lib/api/generated/model';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

import { runMeAction } from '../../me/actions';
import { HiddenPostToggle } from './hide-post-button';
import { ReportForm } from './report-action';

export type PostHideMode = 'refresh' | 'status' | 'undo';

const iconButton =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-[15px] font-bold text-foreground hover:bg-secondary focus-visible:outline-3 focus-visible:outline-ring aria-disabled:opacity-60 [&_svg]:size-5';

/**
 * Gönderi kartının eylem satırı (koro-design `koro-akis-gonderi__eylemler`, WEB-111): beğen (kalp + sayı,
 * `aria-pressed`), kaydet (yer imi, `aria-pressed`), sağda "Gönderi menüsü" (`⋯`: Gizle → onay penceresi
 * "Gizlediklerinden geri alabilirsin."; Şikâyet et → sheet'te gerekçe formu). Gizlenenler'de "Gizlemeyi geri al".
 * Beğen/kaydet idempotent ve geri alınabilir: onaysız, sonuç kısa bildirimle. Beğeni sayısı Go'nun `like_count`'u,
 * yalnız okurun kendi beğenisi kadar yerinde değişir. Hata okur dilinden (`readerErrors`).
 */
export function PostActionsBar({
  postId,
  viewer,
  likeCount,
  hide,
}: {
  postId: string;
  viewer?: ViewerDTO;
  likeCount?: number;
  hide?: PostHideMode;
}) {
  return (
    <ProblemAudienceProvider audience="reader">
      <Bar postId={postId} viewer={viewer} likeCount={likeCount} hide={hide} />
    </ProblemAudienceProvider>
  );
}

function Bar({
  postId,
  viewer,
  likeCount,
  hide,
}: {
  postId: string;
  viewer?: ViewerDTO;
  likeCount?: number;
  hide?: PostHideMode;
}) {
  const t = useTranslations('feed');
  const { tk } = useKeyTranslator();
  const router = useRouter();
  const api = useApiAction();
  const [liked, setLiked] = useState(viewer?.liked ?? false);
  const [saved, setSaved] = useState(viewer?.saved ?? false);
  const [count, setCount] = useState(likeCount);
  const [hiding, setHiding] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState<string>();

  const toggleLike = async () => {
    if (api.blocked) return;
    const next = !liked;
    const result = await api.run(() => runMeAction({ kind: next ? 'like' : 'unlike', postId }));
    if (!result.ok) return;
    setLiked(next);
    setCount((c) => (c === undefined ? c : Math.max(0, c + (next ? 1 : -1))));
    toast.success(t(next ? 'liked' : 'unliked'));
  };
  const toggleSave = async () => {
    if (api.blocked) return;
    const next = !saved;
    const result = await api.run(() => runMeAction({ kind: next ? 'save' : 'unsave', postId }));
    if (!result.ok) return;
    setSaved(next);
    toast.success(t(next ? 'saved' : 'unsaved'));
  };
  const confirmHide = async () => {
    const result = await api.run(() => runMeAction({ kind: 'hide', postId }));
    if (!result.ok) return;
    setHiding(false);
    toast.info(t('hide.done'));
    if (hide === 'refresh') router.refresh();
    else setHidden(true);
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          className={iconButton}
          aria-pressed={liked}
          aria-disabled={api.blocked || undefined}
          onClick={() => void toggleLike()}
        >
          <HeartIcon aria-hidden="true" className={cn(liked && 'fill-current text-primary')} />
          <span className="sr-only">{t('like')}</span>
          {count !== undefined ? (
            <span>
              {count}
              <span className="sr-only"> {t('likesSuffix')}</span>
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className={iconButton}
          aria-pressed={saved}
          aria-disabled={api.blocked || undefined}
          onClick={() => void toggleSave()}
        >
          <BookmarkIcon aria-hidden="true" className={cn(saved && 'fill-current text-primary')} />
          <span className="sr-only">{t('saveToList')}</span>
        </button>
        {hide === 'undo' ? <HiddenPostToggle postId={postId} /> : null}
        {hidden ? (
          <p role="status" className="m-0 text-sm text-muted-foreground">
            {t('hide.done')}
          </p>
        ) : null}
        {reported ? (
          <p role="status" className="m-0 text-sm font-medium text-success">
            {reported}
          </p>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t('menu')}
            className={buttonVariants({
              variant: 'secondary',
              size: 'icon',
              className: 'ms-auto',
            })}
          >
            <MoreHorizontalIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {hide && hide !== 'undo' && !hidden ? (
              <DropdownMenuItem onSelect={() => setHiding(true)}>
                <EyeOffIcon aria-hidden="true" />
                {t('hide.action')}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => setReporting(true)}>
              <FlagIcon aria-hidden="true" />
              {t('report.openPost')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {api.errorKey && !hiding ? <FieldError role="alert">{tk(api.errorKey)}</FieldError> : null}

      <AlertDialog open={hiding} onOpenChange={(next) => !api.pending && setHiding(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('hide.title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('hide.confirm')}</AlertDialogDescription>
          </AlertDialogHeader>
          {api.errorKey ? <FieldError role="alert">{tk(api.errorKey)}</FieldError> : null}
          <AlertDialogFooter>
            <AlertDialogCancel>{t('hide.cancel')}</AlertDialogCancel>
            <button
              type="button"
              className={buttonVariants({ variant: 'destructive' })}
              aria-disabled={api.blocked || undefined}
              onClick={() => void confirmHide()}
            >
              {t('hide.action')}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <KoroSheet open={reporting} onOpenChange={setReporting}>
        <KoroSheetContent title={t('report.sheetTitle')}>
          <ReportForm
            target={{ target_type: 'post', target_id: postId }}
            title={t('report.openPost')}
            onDone={(outcome) => {
              setReporting(false);
              const message = t(outcome === 'existing' ? 'report.existing' : 'report.created');
              setReported(message);
              toast.success(message);
            }}
            onCancel={() => setReporting(false)}
          />
        </KoroSheetContent>
      </KoroSheet>
    </div>
  );
}
