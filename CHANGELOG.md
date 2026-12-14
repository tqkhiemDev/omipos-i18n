# Changelog

All notable changes to `@omipos/i18n` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.1] - 2026-12-14

### Added

- `Trans` component returned by `createI18nClient`: renders a translation directly from its key, with the same key autocomplete as `t`.
    - `components` maps tags written in the translation (`<b>...</b>`, `<link>...</link>`, self-closing `<br/>`, nested tags) to React elements or `(children) => ReactNode` functions.
    - `options` accepts the reserved options (`c`, `index`, `s`, `t`) and interpolation variables, which may be React nodes.
    - Interpolated values are inserted after tags are parsed, so user input is never interpreted as a tag. Unknown, unmatched and unclosed tags are rendered as text.
- `TransComponent`, `TransComponents` and `TransOptions` types exported from `@omipos/i18n/client`.
- `FixedTranslateKey` type: the keys accepted by a translator fixed to a set of namespaces.

## [1.3.0] - 2026-12-10

### Added

- `resources` prop on `I18nProvider` to preload resources, so client components render translated text during SSR and on first paint instead of raw keys.
- `getResources(locale?, namespaces?)` returned by `createI18nServer`: loads the default, initial and requested namespaces and returns them as plain data for `I18nProvider`.
- `I18nInstance.addResources` and `I18nInstance.getResources` to store and read already-loaded resources.
- `I18nClient.addResources` and `I18nClient.hydrate` for render-time initialization.
- `PreloadedResources` type.

### Changed

- During SSR, `I18nProvider` creates a separate client per render, so concurrent requests with different locales never share state. The browser still uses the shared `i18n` instance.

## [1.2.0] - 2026-12-08

### Added

- `e` translation option: sanitizes interpolated values for HTML output. It keeps basic formatting tags without attributes, removes everything else and escapes stray `<`/`>`.
- `sanitizeHtml` and `escapeHtml` helpers exported from `@omipos/i18n`.

### Changed

- Interpolation runs in a single pass: a value containing `{{other}}` is inserted literally and never re-interpolated.

## [1.1.2] - 2026-09-22

### Added

- JSDoc for `TranslateOptions` and its reserved options.
- `repository`, `bugs` and `homepage` fields in `package.json`.

## [1.1.1] - 2026-09-07

### Fixed

- Type resolution of `@omipos/i18n/client` and `@omipos/i18n/server` for TypeScript setups without `exports` support (`typesVersions`).

## [1.1.0] - 2026-09-07

### Changed

- Translation return types are flattened, so editor hovers show the resolved string instead of the internal helper types.

## [1.0.10] - 2026-09-07

### Added

- `useTranslation()` without arguments defaults to `[defaultNamespace, ...initialNamespaces]` and is typed accordingly.

### Changed

- Translators returned by `useTranslation`, `getTranslation` and `getFixedT` also accept keys from the default and initial namespaces.

## [1.0.9] - 2026-09-05

### Fixed

- Translation return types are always strings.

## [1.0.8] - 2026-09-05

### Changed

- Package renamed from `@khiemtq/i18n` to `@omipos/i18n` and published as a public scoped package.

### Added

- Vitest test suite for the runtime and the React hook.

## [1.0.7] - 2026-09-03

### Added

- Initial release as `@khiemtq/i18n`: typed configuration (`defineI18nConfig`, `isSupportedLocale`), the framework-neutral `I18nInstance`, the React client (`createI18nClient`, `I18nProvider`, `useTranslation`) and the server translator (`createI18nServer`, `getTranslation`).
- Lazy, deduplicated namespace loading, `namespace:key` prefixes, nested and array keys, interpolation, `Intl.PluralRules` pluralization, text formatting, strict missing-key handling and `joinTranslations`.

[Unreleased]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.3.1...HEAD
[1.3.1]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.1.2...v1.2.0
[1.1.2]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.0.10...v1.1.0
[1.0.10]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.0.9...v1.0.10
[1.0.9]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.0.8...v1.0.9
[1.0.8]: https://github.com/tqkhiemDev/omipos-i18n/compare/v1.0.7...v1.0.8
[1.0.7]: https://github.com/tqkhiemDev/omipos-i18n/releases/tag/v1.0.7
