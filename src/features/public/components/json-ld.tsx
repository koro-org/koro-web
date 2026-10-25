import { serializeJsonLd } from '../seo';

/**
 * Yapılandırılmış veri (schema.org). Çalıştırılmayan veri bloğudur (CSP `script-src` kapsamı dışında, nonce
 * gerekmez); içerik `serializeJsonLd` ile kaçırılır.
 */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
