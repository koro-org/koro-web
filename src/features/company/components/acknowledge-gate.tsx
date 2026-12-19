'use client';

import { type ReactNode, useId, useState } from 'react';

import { fieldClasses } from '@/components/ui/field';

/**
 * Geri alınamaz işlemin açık onay kapısı (WEB-013: sahiplik devri, şirketi kapatma). Uyarı metni her zaman görünür;
 * form (`children`) yalnız kullanıcı "anladım" kutusunu işaretleyince çizilir. Kutu kaldırılınca form ve içindeki
 * girdiler (ör. yeniden doğrulama kanıtı) bellekten atılır. Asıl koruma Go'dadır (aynı istekte yeniden doğrulama
 * kanıtı, `x-koro-reauth`); bu kapı yanlışlıkla gönderimi önler.
 */
export function AcknowledgeGate({
  warning,
  label,
  disabled,
  children,
}: {
  warning: string;
  label: string;
  /** İstek sürerken onayı kaldırıp gönderilen formu sökmeyi engeller. */
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [acknowledged, setAcknowledged] = useState(false);
  return (
    <div>
      <p id={`${id}-warning`}>{warning}</p>
      <div className={fieldClasses.choice}>
        <input
          id={`${id}-ack`}
          type="checkbox"
          className={fieldClasses.choiceInput}
          checked={acknowledged}
          disabled={disabled}
          aria-describedby={`${id}-warning`}
          onChange={(event) => setAcknowledged(event.target.checked)}
        />
        <label htmlFor={`${id}-ack`} className={fieldClasses.choiceLabel}>
          {label}
        </label>
      </div>
      {acknowledged ? children : null}
    </div>
  );
}
