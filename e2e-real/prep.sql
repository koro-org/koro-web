-- e2e-real/prep.sql (WEB-055): gerçek backend'li uçtan uca testin atılık veritabanı hazırlığı, `koro seed demo`dan
-- sonra postgres süper kullanıcısıyla bir kez (scripts/e2e-real-stack.sh). Başka hiçbir yerde koşturulmaz.
--
-- Yalnız normalde yönetim yüzeyinden (parola sıfırlama + TOTP + dört göz) gelen üç şey doğrudan yazılır; kullanıcı
-- eylemlerinin hepsi (keşfe açılma, iletişim talebi, kabul, mesaj) testte gerçek API'den geçer. Kalıp koro-backend
-- loadtest/prep.sql. İdempotent; metinler sentetik.
\set ON_ERROR_STOP on

-- 1. discovery_profile için yayımlı açık rıza metni (öğrencinin keşfe açılması bunu ister; demo seed yalnız
--    aydınlatma metni ve kullanım koşullarını yayımlar).
INSERT INTO notice_versions (kind, purpose_code, audience, locale, version, title, body_md, body_sha256, published_at, created_by)
SELECT 'consent_text', 'discovery_profile', 'student', 'tr-TR', '2026.11.01',
       'Keşif açık rıza metni (uçtan uca test, sentetik)', t.body, sha256(convert_to(t.body, 'UTF8')),
       now() - interval '1 day', u.id
FROM (SELECT 'Uçtan uca test ortamının sentetik açık rıza metnidir; gerçek bir kişiye ait değildir.'::text AS body) t
CROSS JOIN users u
WHERE u.email = 'demo.yonetici1@example.test'
  AND NOT EXISTS (SELECT 1 FROM notice_versions n WHERE n.kind = 'consent_text' AND n.purpose_code = 'discovery_profile'
                  AND n.audience = 'student' AND n.locale = 'tr-TR' AND n.published_at IS NOT NULL AND n.retired_at IS NULL);

-- 2. Demo şirkete keşif erişimi (yönetici hakkı; demo seed yalnız targeted_post verir).
INSERT INTO entitlements (org_id, feature, kind, valid_from, valid_to, status, source_type, granted_by, activated_at)
SELECT m.org_id, 'discovery_access', 'access', now() - interval '1 day', now() + interval '30 days', 'active',
       'admin_grant', a.id, now() - interval '1 day'
FROM users c
JOIN org_members m ON m.user_id = c.id AND m.role = 'company_owner'
CROSS JOIN users a
WHERE c.email = 'demo.sirket@example.test' AND a.email = 'demo.yonetici1@example.test'
  AND NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.org_id = m.org_id AND e.feature = 'discovery_access'
                  AND e.status = 'active');

-- 3. Demo şirkete iletişim talebi kotası (her talep bir birim harcar; geri verilmez).
INSERT INTO entitlements (org_id, feature, kind, quantity_total, quantity_used, valid_from, valid_to, status,
                          source_type, granted_by, activated_at)
SELECT m.org_id, 'contact_request', 'quota', 10, 0, now() - interval '1 day', now() + interval '30 days', 'active',
       'admin_grant', a.id, now() - interval '1 day'
FROM users c
JOIN org_members m ON m.user_id = c.id AND m.role = 'company_owner'
CROSS JOIN users a
WHERE c.email = 'demo.sirket@example.test' AND a.email = 'demo.yonetici1@example.test'
  AND NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.org_id = m.org_id AND e.feature = 'contact_request'
                  AND e.status = 'active');
