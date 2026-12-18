/**
 * Kayıt ve doğrulama e-postasını yeniden göndermenin 429'u (BE-263): Go bu uçları ağ adresine göre değil, e-posta
 * adresine göre sayar (kayıtta saatte 5, yeniden göndermede saatte 3). Metin adresi söyler; süre `Retry-After`'dan
 * (`withRateLimitMessage`).
 */
export const ADDRESS_RATE_LIMITED = 'auth.addressRateLimited';
