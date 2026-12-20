import { z } from 'zod';

// Boş alanı adıyla belirt. Uzunluk ve parola kuralları üretilen şemada ve Go'da kalır.
export function accountPassword(schema: z.ZodString) {
  return z.string().min(1, 'auth.fields.passwordRequired').pipe(schema);
}

export function accountEmail(schema: z.ZodString) {
  return z.string().min(1, 'auth.fields.emailRequired').pipe(schema);
}
