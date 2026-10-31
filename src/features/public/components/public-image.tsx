/**
 * Public medya görseli (BE-120: kalıcı logo/kapak adresi, `publicMediaUrl` süzgecinden geçmiş). Düz `<img>`:
 * `next/image` optimizasyon vekili adresi kendi origin'ine çeker ve `remotePatterns` ister; içerik adresli kalıcı
 * nesne zaten değişmez önbellek başlığıyla sunulur. CSP `img-src` yalnız `KORO_PUBLIC_MEDIA_ORIGIN`'i yükler.
 * Boyut/biçim tasarımla gelir; referrer gönderilmez.
 */
export function PublicImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  /** Boyut/kırpma (WEB-048b; ör. logo `size-16 rounded-md object-cover`). */
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- kalıcı public medya, optimizasyon vekili istenmiyor (yukarıda)
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}
