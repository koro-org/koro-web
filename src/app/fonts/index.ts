import localFont from 'next/font/local';

/**
 * Lexend Deca (WEB-093; koro-design `design-system/fonts`, OFL 1.1 — lisans `OFL.txt` bu klasörde). Türkçe karakterli
 * alt küme, değişken ağırlık 100–900, 44 KB. Kendi sunucumuzdan gelir: CSP `font-src 'self'`, dış yazı tipi sunucusu
 * yok. `next/font` `@font-face`'i derlenen CSS dosyasına yazar (satır içi `<style>` yok); `--font-lexend-deca`
 * değişkeni `globals.css` `--font-sans`'ta.
 */
export const lexendDeca = localFont({
  src: './LexendDeca-Variable.woff2',
  weight: '100 900',
  display: 'swap',
  variable: '--font-lexend-deca',
});
