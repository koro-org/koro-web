'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { lazyForm } from '@/components/forms/lazy-form';
import { buttonVariants } from '@/components/ui/button';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { cn } from '@/lib/utils';

import type { ReportOutcome } from '../report';
import { ReportCancel } from './report-cancel';
import type { ReportFieldsProps } from './report-fields';

const COPY = {
  post: { open: 'openPost', anonymity: 'anonymityPost' },
  org: { open: 'openOrg', anonymity: 'anonymityOrg' },
  message: { open: 'openMessage', anonymity: 'anonymityMessage' },
} as const;

/**
 * "Şikâyet et" (WEB-035; 03: oturumlu her okur, anonim okur giriş bağlantısı görür). Düğme yerinde küçük bir form
 * açar: gerekçe (sözleşmenin kodları) + isteğe bağlı açıklama; şikâyet edilen kuruluşun şikâyet edeni öğrenmediği
 * formda yazılır. Sonuç yerinde duyurulur (yeni şikâyet / zaten açık şikâyetin var). Hata metinleri okur dilinden
 * (`readerErrors.*`: görünmeyen hedef "artık görüntülenemiyor"), yoksa `errors.*`. Gerçek denetim Go'da.
 * Konuşma mesajı (WEB-056) aynı formla: bilgi metni moderatöre şikâyet edilen mesajla öncesindeki 5 mesajın
 * gittiğini ve karşı tarafın şikâyet edeni görmediğini söyler.
 */
export function ReportAction({
  target,
  label: ownLabel,
  className,
}: {
  target: ReportFieldsProps['target'];
  /** Düğmenin ve formun adı; verilmezse hedef türünün adı (`COPY`). */
  label?: string;
  /** Düğmenin ek sınıfı (şirket panelinde balonun altındaki küçük düğme). */
  className?: string;
}) {
  const t = useTranslations('feed.report');
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<ReportOutcome>();
  const returnFocus = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const label = ownLabel ?? t(COPY[target.target_type].open);

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      button.current?.focus();
    }
  }, [open]);

  if (outcome) {
    return (
      <p
        role="status"
        tabIndex={-1}
        ref={focusOnMount}
        className="text-sm font-medium text-success"
      >
        {t(outcome === 'existing' ? 'existing' : 'created')}
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        ref={button}
        onClick={() => setOpen(true)}
        className={cn(buttonVariants({ variant: 'ghost' }), className)}
      >
        {label}
      </button>
    );
  }
  return (
    <ProblemAudienceProvider audience="reader">
      <ReportForm
        target={target}
        title={label}
        onDone={setOutcome}
        onCancel={() => {
          returnFocus.current = true;
          setOpen(false);
        }}
      />
    </ProblemAudienceProvider>
  );
}

const ReportFields = lazyForm<ReportFieldsProps>({
  name: 'report',
  load: () => import('./report-fields').then((module) => module.ReportFields),
  fallback: (status, { onCancel }) => (
    <div className="flex flex-col items-start gap-3">
      {status}
      <ReportCancel onCancel={onCancel} />
    </div>
  ),
});

/** Şikâyet formunun kabı: başlık (odak burada açılır) ve bilgi metni; alanlar açılınca iner (`report-fields.tsx`). */
export function ReportForm({
  target,
  title,
  note,
  onDone,
  onCancel,
}: ReportFieldsProps & {
  title: string;
  /** Kimin ne göreceği; verilmezse hedef türünün metni (`COPY`). */
  note?: string;
}) {
  const t = useTranslations('feed.report');
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={titleId} className="w-full rounded-lg border bg-card p-4">
      <p id={titleId} tabIndex={-1} ref={focusOnMount} className="font-medium">
        {title}
      </p>
      <p className="text-sm text-muted-foreground">
        {note ?? t(COPY[target.target_type].anonymity)}
      </p>
      <ReportFields target={target} onDone={onDone} onCancel={onCancel} />
    </div>
  );
}
