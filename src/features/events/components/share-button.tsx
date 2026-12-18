'use client';

import { Share2Icon } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/toast';

/**
 * Detaydaki ikincil "Paylaş" simgesi (07 §4.2): tarayıcının paylaşım sayfası (`navigator.share`), yoksa bağlantı
 * panoya kopyalanır ve toast ile söylenir. Adres sayfanın kanonik adresidir; kişisel veri taşımaz.
 */
export function ShareButton({
  url,
  title,
  label,
  copied,
  appearance = 'icon',
}: {
  url: string;
  title: string;
  label: string;
  /** Panoya kopyalanınca toast metni. */
  copied: string;
  /**
   * `icon`: yalnız simge (başlıkta beyaz yuvarlak, S1 `koro-ikon-dugme--sessiz`); `text`: simgeli küçük ikincil düğme
   * (etkinlik ayrıntısı, S1 `koro-detay__eylemler`).
   */
  appearance?: 'icon' | 'text';
}) {
  async function share() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
      } catch {
        // Kullanıcı vazgeçti; sessiz.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(copied);
    } catch {
      // Pano izni yok; sessiz (adres çubuğunda zaten var).
    }
  }
  if (appearance === 'text') {
    return (
      <button
        type="button"
        onClick={share}
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
      >
        <Share2Icon aria-hidden="true" />
        {label}
      </button>
    );
  }
  return (
    <button
      type="button"
      data-slot="share-button"
      onClick={share}
      aria-label={label}
      title={label}
      className={cn(buttonVariants({ size: 'icon' }), 'bg-card text-foreground hover:bg-accent')}
    >
      <Share2Icon aria-hidden="true" />
    </button>
  );
}
