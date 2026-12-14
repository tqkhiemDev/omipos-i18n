# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

`@omipos/i18n` — a small, typed i18n toolkit (npm package) with three entry points: root (`@omipos/i18n`), `/client` (React), `/server` (async server translator). React is a peer dependency and is externalized in the build.

## Commands

```sh
npm install                    # root deps
npm install --prefix playground # playground deps (first time only)

npm run typecheck              # tsc --noEmit over src/, tests/, vite.config.ts, vitest.config.ts
npm run build                  # typecheck + vite build (ESM/CJS/sourcemaps) + tsc declarations (tsconfig.build.json) -> dist/
npm test                       # vitest run (jsdom environment)
npm run test:watch             # vitest watch mode
npx vitest run tests/i18n.test.ts          # run one test file
npx vitest run -t "<test name pattern>"    # run tests matching a name

npm run dev                    # Next.js playground (imports directly from src/i18n)
npm run build:playground
npm run pack:dry-run           # inspect package contents; prepack runs `npm test && npm run build`
```

Tests import directly from `src/i18n` (no build needed). `tests/i18n.test.ts` covers runtime/instance/server logic; `tests/useTranslation.test.ts` renders the React hook with `@testing-library/react`.

## Architecture

Source lives in [src/i18n/](src/i18n/) (flat, small):

- **types.ts** — all shared types plus the entire type-level key inference engine. `TranslateKeyWithNamespace` builds the autocomplete union (plain keys from requested namespaces + `namespace:key` prefixed keys); `TranslateReturnType` resolves the literal return type of a known key per namespace/array/prefixed case. Change behavior here first — runtime code is typed against it.
- **instance.ts** — `I18nInstance`, the framework-neutral runtime: resource cache (`Map<locale, Map<namespace, resource>>`), deduplicated in-flight loader promises (failed loaders are evicted so later calls retry), key resolution (`namespace:` prefix, dot-path lookup incl. array indices), interpolation, `Intl.PluralRules` pluralization, text formatting (`t` option), strict-mode missing-key handling. Also exports `joinTranslations`.
- **config.ts** — `defineI18nConfig` (identity function at runtime; validates defaultLocale/defaultNamespace membership) and `isSupportedLocale` type guard.
- **client.ts** — `I18nClient` wraps `I18nInstance` with a locale + active-namespaces set, a version counter driving `useSyncExternalStore`, and race-safe `changeLanguage` (monotonic request id; loads all active namespaces before publishing the new locale). `createI18nClient` returns `I18nProvider` / `useTranslation` / shared `i18n`. The hook's `t`/namespace loading are keyed off mount only — the namespace argument is treated as stable per component instance. The hook returns `{ ready, i18n, langue, t, j }` — `langue` (sic) is public API; don't rename it casually.
- **server.ts** — `createI18nServer` returns `getTranslation(locale?, namespaces?)` which awaits default + initial + explicitly requested namespaces, then hands back `{ locale, t, j }`. Namespaces default to `DefaultNamespaces<typeof config>` (inferred from `defaultNamespace` + `initialNamespaces`).

Layering: `types.ts` <- `instance.ts` <- {`client.ts`, `server.ts`}; `index.ts` re-exports config + instance + all types. Build entries (in [vite.config.ts](vite.config.ts)) are `index`, `client`, `server`, matching the `exports` map in package.json.

### Key runtime conventions

- Short reserved translation options (`c` count, `index`, `s` strict, `t` format, `e` sanitize HTML in values) are documented in README and destructured in `I18nInstance.translate`; remaining option keys become interpolation variables (`{{name}}`).
- Keys containing whitespace or `@` are returned as literal text, untranslated.
- Namespace fallback always appends `defaultNamespace` to the tried list; there is no cross-locale fallback.
- The generics `DefaultNS`/`InitialNS` on `I18nConfig` exist to carry the literal types of `defaultNamespace`/`initialNamespaces` through to `getTranslation`/`useTranslation`'s default namespace type — preserve them when touching signatures.

## Formatting

Prettier config in [.prettierrc](.prettierrc): **4-space indentation, single quotes, printWidth 120, trailing commas everywhere**. Most of `src/i18n` and `tests/` follow it, but `config.ts`, `server.ts`, `vite.config.ts`, and playground files still use 2-space/double-quote style — match the file you edit rather than reformatting unrelated code. VS Code formats on save with organize-imports.

## Playground

[playground/](playground/) is a private Next.js App Router app that imports directly from `src/i18n` (via the shared turbopack root in [playground/next.config.mjs](playground/next.config.mjs)), so library edits hot-reload without rebuilding `dist`. Use it to verify React/RSC behavior end-to-end (locale cookie, server actions, client provider).

Per [playground/AGENTS.md](playground/AGENTS.md): the playground's Next.js version has breaking changes relative to older versions — read the relevant guide in `playground/node_modules/next/dist/docs/` before writing Next.js code there.

## Other

- `.npmrc` points npm cache at local `.npm-cache/`; `dist/` and `playground/.next/` are gitignored. Only `dist`, `README.md`, `CHANGELOG.md`, `LICENSE` are published (`files` in package.json).
- [test-types.ts](test-types.ts) is a scratch type-inference check, not covered by tsconfig `include` — not part of build or tests.
- Record user-facing changes under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) (Keep a Changelog format); on a version bump, rename it to the new version with the date and add its compare link.
- Version bumps happen via commits like `1.1.2`; publishing uses `npm publish` (public scoped package) after `npm run pack:dry-run`.
