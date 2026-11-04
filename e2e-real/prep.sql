-- e2e-real/prep.sql (WEB-055): gerçek backend'li uçtan uca testin atılık veritabanı hazırlığı, `koro seed demo`dan
-- sonra postgres süper kullanıcısıyla bir kez (scripts/e2e-real-stack.sh). Başka hiçbir yerde koşturulmaz.
--
-- Normalde yönetim yüzeyinden (parola sıfırlama + TOTP + dört göz) gelen üç şey ve keşif eşiğini dolduran arka plan
-- öğrencileri (4) doğrudan yazılır; akışın kullanıcı eylemlerinin hepsi (demo öğrencinin keşfe açılması, iletişim talebi,
-- kabul, mesaj) testte gerçek API'den geçer. Kalıp koro-backend loadtest/prep.sql. İdempotent; metinler sentetik.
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

-- 4. Keşif eşiği (WEB-055 düzeltmesi): Go keşif aramasını toplamda 10'dan az öğrenci eşleşirse boş döner
--    (`below_threshold`, T-68; koro-backend students.KThreshold). Demo seed'de keşfe açık öğrenci yok; testte yalnız
--    demo öğrenci açılır, o yüzden arama hep boştu. Ana üniversite DIŞINDAN 10 yetişkin, doğrulaması etkin demo öğrenci
--    keşfe açılır (rıza kaydı + ayar satırı; Go'nun yazdığı biçimde). Demo öğrenci kendi üniversitesinden tek keşfe açık
--    öğrenci kalır; 06 onu profildeki üniversiteyle seçer (takma ad şirkete özgü, öğrenci kendi takma adını göremez).
CREATE TEMP TABLE e2e_discovery_background AS
SELECT u.id AS user_id
FROM users u
JOIN student_profiles sp ON sp.user_id = u.id AND sp.audience_eligible AND sp.status = 'active'
WHERE u.signup_persona = 'student' AND u.status = 'active' AND u.email LIKE '%@example.test'
  AND u.email NOT IN ('demo.ogrenci@example.test', 'demo.kulup@example.test')
  AND sp.university_id <> (SELECT p.university_id FROM student_profiles p JOIN users d ON d.id = p.user_id
                           WHERE d.email = 'demo.ogrenci@example.test')
  AND EXISTS (SELECT 1 FROM edu_verifications v WHERE v.user_id = u.id AND v.status = 'verified'
              AND v.expires_at > now())
ORDER BY u.email
LIMIT 10;

DO $$
BEGIN
  IF (SELECT count(*) FROM e2e_discovery_background) < 10 THEN
    RAISE EXCEPTION 'e2e-real/prep.sql: keşif eşiği için 10 uygun demo öğrenci yok';
  END IF;
END $$;

INSERT INTO consents (user_id, purpose_code, action, notice_version_id, text_sha256, channel)
SELECT b.user_id, 'discovery_profile', 'granted', n.id, n.body_sha256, 'web'
FROM e2e_discovery_background b
CROSS JOIN LATERAL (SELECT id, body_sha256 FROM notice_versions
                    WHERE kind = 'consent_text' AND purpose_code = 'discovery_profile' AND audience = 'student'
                      AND locale = 'tr-TR' AND published_at IS NOT NULL AND retired_at IS NULL
                    ORDER BY published_at DESC LIMIT 1) n
WHERE NOT EXISTS (SELECT 1 FROM consent_current c WHERE c.user_id = b.user_id
                  AND c.purpose_code = 'discovery_profile' AND c.action = 'granted');

INSERT INTO student_privacy_settings (user_id, discoverable)
SELECT user_id, true FROM e2e_discovery_background
ON CONFLICT (user_id) DO UPDATE SET discoverable = true;
