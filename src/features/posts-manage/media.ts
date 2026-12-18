import { uploadAndAttach } from '@/features/files/upload';
import type { UploadKeeper } from '@/features/files/upload-keeper';

/**
 * Gönderi görselleri (`post_media`, org'un dosyası; WEB-011): dosyalar sırayla yüklenir, hepsi bitince kimlikleriyle
 * kayda bağlanır (`attach`). Ortak `uploadAndAttach` iç içe çağrılır: bağlama (ya da sonraki yükleme) başarısız olursa
 * o ana kadar yüklenen her dosya silinir ve ilk hata fırlar (kopya temizlik kodu yok).
 * Sonuç belirsizse silinmezler; `keeper` aynı gönderinin yeniden denemesinde aynı kimlikleri verir (WEB-136).
 * `awaitScan`: kayıt aynı istekte yayımlanacaksa her görselin virüs taraması beklenir.
 */
export function uploadImagesAndAttach<T>(
  files: readonly File[],
  orgId: string,
  attach: (fileIds: string[]) => Promise<T>,
  options: { awaitScan?: boolean; keeper?: UploadKeeper } = {},
  uploaded: readonly string[] = [],
): Promise<T> {
  const [first, ...rest] = files;
  if (!first) return attach([...uploaded]);
  return uploadAndAttach(
    first,
    'post_media',
    (fileId) => uploadImagesAndAttach(rest, orgId, attach, options, [...uploaded, fileId]),
    { orgId, ...options },
  );
}
