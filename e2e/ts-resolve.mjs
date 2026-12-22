import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Node'un kendi TypeScript desteğine `tsconfig` yollarını (`@/…`) ve uzantısız içe aktarmayı ekler (WEB-206). */
const SRC = new URL('../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    const base = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), SRC)
      : /^\.\.?\//.test(specifier) && context.parentURL
        ? new URL(specifier, context.parentURL)
        : undefined;
    if (!base || base.pathname.includes('/node_modules/')) return next(specifier, context);
    const path = fileURLToPath(base);
    const file = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find(
      (p) => existsSync(p) && statSync(p).isFile(),
    );
    return next(file ? pathToFileURL(file).href : specifier, context);
  },
});
