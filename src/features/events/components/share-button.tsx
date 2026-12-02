'use client';

import { Share2Icon } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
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
}: {
  url: string;
  title: string;
  label: string;
  /** Panoya kopyalanınca toast metni. */
  copied: string;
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
  return (
    <button
      type="button"
      onClick={share}
      aria-label={label}
      title={label}
      className={buttonVariants({ variant: 'ghost', size: 'icon' })}
    >
      <Share2Icon aria-hidden="true" />
    </button>
  );
}
