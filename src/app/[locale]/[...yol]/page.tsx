import { notFound } from 'next/navigation';

/**
 * Eşleşmeyen her adres (WEB-119): `[locale]` altında hiçbir rotaya uymayan yol `notFound()` ile `[locale]/not-found`
 * sınırına düşer; böylece yazım hatalı adres de site kabuklu 404'ü (B33) çizer, Next'in kabuksuz varsayılan 404'ünü
 * değil. Statik ve dinamik rotalar her zaman bu yakalayıcıdan önce eşleşir.
 */
export default function Bulunamadi() {
  notFound();
}
