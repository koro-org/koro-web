import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Sınıf birleştirici (shadcn/ui `cn`): koşullu sınıflar + çakışan Tailwind sınıflarında sonuncusu kazanır. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
