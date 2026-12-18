import { uploadAndAttach } from '@/features/files/upload';

/**
 * Gönderi görselleri (`post_media`, org'un dosyası; WEB-011): dosyalar sırayla yüklenir, hepsi bitince kimlikleriyle
 * kayda bağlanır (`attach`). Ortak `uploadAndAttach` iç içe çağrılır: bağlama (ya da sonraki yükleme) başarısız olursa
 * o ana kadar yüklenen her dosya silinir ve ilk hata fırlar (kopya temizlik kodu yok).
 * `awaitScan`: kayıt aynı istekte yayımlanacaksa her görselin virüs taraması beklenir.
 */
export function uploadImagesAndAttach<T>(
  files: readonly File[],
  orgId: string,
  attach: (fileIds: string[]) => Promise<T>,
  options: { awaitScan?: boolean } = {},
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
