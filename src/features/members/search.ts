/**
 * Üye listesinde ada göre arama (WEB-177, `kulup-uyeler`; saf). Sözleşmede ad süzgeci yok (kişiyi adlandıran ölçüt
 * adrese girmez, `POST …/search` uç yok): arama tarayıcıda, yüklenmiş satırlarda yapılır ve değer adrese yazılmaz.
 * Türkçe büyük/küçük harf ve aksan farkı yok sayılır ("yilmaz" → "Yılmaz", "ISIK" → "Işık").
 */
export function foldName(value: string): string {
  return value
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesName(name: string, query: string): boolean {
  const q = foldName(query);
  return q === '' || foldName(name).includes(q);
}
