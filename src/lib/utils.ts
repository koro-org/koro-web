import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * Tema dosyasındaki özel ölçüler (`globals.css` `@theme`, WEB-093): Koro köşeleri ve kart gölgesi. tailwind-merge
 * bunları tanımazsa `rounded-lg` ile `rounded-koro-kart` çakışmayı çözmez, ikisi de kalır.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ['koro-kart', 'koro-pano', 'koro-sayfa-dis', 'koro-sayfa-sirt'],
      shadow: ['card'],
    },
  },
});

/** Sınıf birleştirici (shadcn/ui `cn`): koşullu sınıflar + çakışan Tailwind sınıflarında sonuncusu kazanır. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
