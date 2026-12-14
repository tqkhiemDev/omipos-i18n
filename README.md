# @omipos/i18n

A small, typed i18n toolkit for React clients and JavaScript servers. It lazy-loads translations by locale and namespace, provides key autocomplete from TypeScript resources, and ships ESM, CommonJS, and TypeScript declarations.

## Features

- One shared configuration for client and server code
- An explicit, typed registry of supported namespaces
- Lazy, deduplicated resource loading by locale and namespace
- TypeScript autocomplete for nested translation keys while still accepting dynamic keys
- **Automatic type inference from `defaultNamespace` and `initialNamespaces`**
- **Type-safe namespace prefixes (`namespace:key`) with multiple namespace support**
- React 18 and 19 provider/hook API and a `Trans` component for rich-text translations
- Server-preloaded resources for translated SSR and first paint, without key flashes
- Framework-neutral and server APIs
- Interpolation, locale-aware plural rules, text formatting, namespace fallback, and strict missing-key handling
- **Array translation values with index access** (`t("weekdays.0")` or `{ index: 0 }`)

## Installation

```sh
npm install @omipos/i18n react
```

The package exposes three entry points:

| Import                | Purpose                                                                   |
| --------------------- | ------------------------------------------------------------------------- |
| `@omipos/i18n`        | Configuration, utilities, types, and the framework-neutral `I18nInstance` |
| `@omipos/i18n/client` | React client, provider, and hook                                          |
| `@omipos/i18n/server` | Async server translator                                                   |

## Quick start

### 1. Create translation resources

Keep resources as `const` objects to get autocomplete for their keys.

```ts
// locales/en/common.ts
import type { TranslationResource } from '@omipos/i18n';

export default {
    greeting: 'Hello, {{name}}!',
    navigation: {
        settings: 'Settings',
    },
    items: {
        one: '{{count}} item',
        other: '{{count}} items',
    },
    weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
} as const satisfies TranslationResource;
```

```ts
// locales/vi/common.ts
import type { TranslationResource } from '@omipos/i18n';

export default {
    greeting: 'Xin chào, {{name}}!',
    navigation: {
        settings: 'Cài đặt',
    },
    items: {
        other: '{{count}} mục',
    },
    weekdays: ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'],
} as const satisfies TranslationResource;
```

Add another file for each namespace, for example `locales/en/dashboard.ts` and `locales/vi/dashboard.ts`.

### 2. Define the shared configuration

```ts
// i18n-config.ts
import { defineI18nConfig, type ResourceLoaders } from '@omipos/i18n';

export const locales = ['en', 'vi'] as const;
export const namespaces = ['common', 'dashboard'] as const;

export type Locale = (typeof locales)[number];
export type Namespace = (typeof namespaces)[number];

export const i18nConfig = defineI18nConfig({
    locales,
    namespaces,
    defaultLocale: 'en',
    defaultNamespace: 'common',
    initialNamespaces: ['dashboard'],
    resources: {
        en: {
            common: async () => (await import('./locales/en/common')).default,
            dashboard: async () => (await import('./locales/en/dashboard')).default,
        },
        vi: {
            common: async () => (await import('./locales/vi/common')).default,
            dashboard: async () => (await import('./locales/vi/dashboard')).default,
        },
    } satisfies ResourceLoaders<Locale, Namespace>,
});
```

A resource loader may return a translation object directly or through a promise. Dynamic imports let the runtime load only the requested locale and namespaces.

`locales` and `namespaces` are the authoritative lists used to infer the `Locale` and `Namespace` unions. Declaring them with `as const` constrains the defaults, initial namespaces, resource loaders, and client/server namespace arguments.

Every locale must define a loader for every configured namespace. `defineI18nConfig` also verifies at runtime that `defaultLocale` belongs to `locales` and `defaultNamespace` belongs to `namespaces`.

Listing a namespace does not load it eagerly. The client and server helpers load only the default, initial, and explicitly requested namespaces.

### 3. Create the React client

```ts
// i18n-client.ts
'use client'; // Required by frameworks such as Next.js App Router.

import { createI18nClient } from '@omipos/i18n/client';
import { i18nConfig } from './i18n-config';

export const { I18nProvider, i18n, Trans, useTranslation } = createI18nClient(i18nConfig);
```

Wrap the client part of the app with the generated provider. The optional `locale` prop is useful when a framework resolves the locale on the server.

```tsx
<I18nProvider locale='vi'>{children}</I18nProvider>
```

#### Preloading resources (SSR without key flashes)

Without preloaded resources, namespaces load in an effect after mount: server-rendered HTML and the first client render show the raw keys, then the translations appear. Load the resources on the server with `getResources` (see [step 4](#4-translate-on-the-server)) and pass them to the provider. The provider stores them before its children render, so `ready` is `true` and `t` returns translations on the very first render, both during SSR and hydration:

```tsx
// app/layout.tsx (Next.js App Router, server component)
import { I18nProvider } from './i18n-client';
import { getResources } from './i18n-server';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    const locale = await getServerLocale();
    const resources = await getResources(locale, ['dashboard']);

    return (
        <html lang={locale}>
            <body>
                <I18nProvider
                    locale={locale}
                    resources={resources}
                >
                    {children}
                </I18nProvider>
            </body>
        </html>
    );
}
```

- `getResources` always includes the default and initial namespaces; list any extra namespaces your client components use on first render.
- Resources are serialized into the page payload, so pass only the namespaces the page needs. Namespaces that are not preloaded still lazy-load on mount as before.
- During SSR the provider creates a separate client per render, so concurrent requests with different locales never share state. In the browser it uses the shared `i18n` instance.
- When the server re-renders with a new `locale` and `resources` (for example after changing a locale cookie and refreshing), the new resources are stored immediately and `changeLanguage` switches without running the loaders again.

Call `useTranslation` with one namespace or a readonly namespace array:

```tsx
'use client';

import { useTranslation } from './i18n-client';

export function Welcome() {
    const { i18n, j, langue, ready, t } = useTranslation(['common', 'dashboard'] as const);

    if (!ready) return null;

    return (
        <section>
            <p>{t('greeting', { name: 'Khiem' })}</p>
            <p>{t('navigation.settings')}</p>
            <p>{t('dashboard:title')}</p>
            <p>{j(['greeting', { name: 'Khiem' }], 'dashboard:ready')}</p>

            <button onClick={() => void i18n.changeLanguage('vi')}>Current locale: {langue}</button>
        </section>
    );
}
```

**Note:** When you pass multiple namespaces (e.g., `["common", "dashboard"]`), TypeScript will automatically infer the correct return type for translation keys:

- Keys without prefix (e.g., `t("greeting")`) will be typed from all provided namespaces
- Keys with namespace prefix (e.g., `t("dashboard:title")`) will be typed specifically from that namespace
- If a key exists in only one namespace, the return type will be properly inferred from that namespace's resource

The hook returns:

| Value              | Description                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `t(key, options?)` | Translator fixed to the requested namespace or namespaces                                          |
| `j(...entries)`    | Translates entries and joins them with a single space; returns `""` until the namespaces are ready |
| `ready`            | `true` when every requested namespace is loaded for the active locale                              |
| `langue`           | The active locale                                                                                  |
| `i18n`             | The underlying `I18nClient` instance                                                               |

`I18nProvider` loads the default and initial namespaces (unless they were preloaded through `resources`). Each hook lazily loads its requested namespaces on mount, so treat the namespace argument as stable for that component instance. `changeLanguage` loads the active namespaces before publishing the new locale to subscribers.

#### `Trans` component

`Trans` renders a translation directly from its key, and can turn tags written in the translation into React elements:

```ts
// locales/en/common.ts
export default {
    greeting: 'Hello, {{name}}!',
    terms: 'Read the <link>terms</link> and <b>accept</b> them.',
    cart: { one: '<b>{{count}}</b> item', other: '<b>{{count}}</b> items' },
    lines: 'First line<br/>Second line',
} as const satisfies TranslationResource;
```

```tsx
'use client';

import { Trans } from './i18n-client';

export function Terms({ count }: { count: number }) {
    return (
        <>
            <Trans
                i18nKey='greeting'
                options={{ name: <em>Khiem</em> }}
            />
            <Trans
                i18nKey='terms'
                components={{
                    link: <a href='/terms' />,
                    b: (children) => <strong className='accent'>{children}</strong>,
                }}
            />
            <Trans
                i18nKey='cart'
                options={{ c: count }}
                components={{ b: <b /> }}
            />
            <Trans
                i18nKey='lines'
                components={{ br: <br /> }}
            />
            <Trans
                ns='dashboard'
                i18nKey='dashboard:title'
            />
        </>
    );
}
```

| Prop         | Description                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `i18nKey`    | Translation key with the same autocomplete as `t` (`key` or `namespace:key`)                                                    |
| `ns`         | Namespace or readonly namespace array to load and search, like the `useTranslation` argument (stable per instance)              |
| `options`    | Translation options: reserved `c`, `index`, `s`, `t` work as with `t`; other entries fill `{{variable}}` and can be React nodes |
| `components` | Map of tag name to a React element (its children are replaced by the tag content) or a `(children) => ReactNode` function       |

- `<tag>...</tag>` and self-closing `<tag/>` are rendered with `components[tag]`; nested tags are supported. Tags without a matching component, unmatched closing tags and unclosed tags stay as literal text.
- Interpolated values are inserted after the tags are parsed, so a value such as user input is never interpreted as a tag. No HTML is injected; everything is rendered as React nodes.
- `Trans` renders nothing until its namespaces are ready; preload them with `resources` on `I18nProvider` to render translated SSR output.

### 4. Translate on the server

```ts
// i18n-server.ts
import { createI18nServer } from '@omipos/i18n/server';
import { i18nConfig } from './i18n-config';

export const { getResources, getTranslation, i18n } = createI18nServer(i18nConfig);
```

`getTranslation` loads the default namespace, every initial namespace, and every namespace requested by the call before returning.

```ts
const { j, locale, t } = await getTranslation('vi', ['common', 'dashboard'] as const);

t('greeting', { name: 'Khiem' });
t('dashboard:title');
j(['greeting', { name: 'Khiem' }], 'dashboard:ready');
```

Both arguments are optional. When `namespaces` is omitted, it automatically defaults to `[defaultNamespace, ...initialNamespaces]` from your config:

```ts
// If config has defaultNamespace: "common" and initialNamespaces: ["dashboard"]
const { t } = await getTranslation('vi');
// t is typed with ["common", "dashboard"]
// t("greeting") works and is typed from common.greeting
// t("dashboard:title") works and is typed from dashboard.title
```

You can also omit both arguments to use the default locale:

```ts
const { t } = await getTranslation();
// Uses defaultLocale and [defaultNamespace, ...initialNamespaces]
```

`getResources` loads the same set of namespaces and returns the loaded resources as plain data, ready to pass to `<I18nProvider resources>` (see [Preloading resources](#preloading-resources-ssr-without-key-flashes)):

```ts
const resources = await getResources('vi', ['dashboard']);
// { common: { ... }, dashboard: { ... } }
```

## Translation syntax

### Nested keys and namespaces

Use dot notation for nested values:

```ts
t('navigation.settings');
```

A fixed translator searches its requested namespaces in order, then falls back to `defaultNamespace`. Prefix a key with `namespace:` to select a namespace explicitly:

```ts
t('dashboard:title');
t('common:greeting', { name: 'Khiem' });
```

Make sure the selected namespace has been requested by `useTranslation`, `getTranslation`, or `loadNamespaces` before translating from it.

Namespace fallback never crosses locale boundaries; translations do not fall back from one locale to another.

### Interpolation

Pass values for `{{variable}}` placeholders through the options object:

```ts
// Resource: "Hello, {{name}}!"
t('greeting', { name: 'Khiem' }); // "Hello, Khiem!"
```

All occurrences of a supplied placeholder are replaced in a single pass, so a value that itself contains `{{other}}` is inserted literally and never re-interpolated. `null` and `undefined` values become an empty string; placeholders without a matching option remain unchanged.

### HTML output and XSS

Interpolated values are inserted **as-is** by default. That is safe when rendering through React text (`<p>{t('greeting', { name })}</p>`) or `textContent`, but not when the result is assigned to `innerHTML` or `dangerouslySetInnerHTML` and a value comes from user input or an API.

Pass `e: true` to sanitize every interpolated value. Basic formatting tags (`b`, `strong`, `i`, `em`, `u`, `s`, `small`, `mark`, `sub`, `sup`, `br`) are kept with all attributes removed; `script`, `style`, `iframe`, `svg`, and similar elements are dropped along with their content; every other tag (`link`, `img`, `a`, `meta`, ...) is removed while its text is kept; stray `<`, `>`, `&`, and quotes are escaped. Markup written in the translation resource itself is left untouched.

```tsx
// Resource: "Hello <strong>{{name}}</strong>"
<span dangerouslySetInnerHTML={{ __html: t('bold', { name: userInput, e: true }) }} />
// "<em>Khiem</em><script>alert(1)</script>"  → Hello <strong><em>Khiem</em></strong>
// "<b onclick=alert(1)>Khiem</b>"            → Hello <strong><b>Khiem</b></strong>
// "<img src=x onerror=alert(1)>"             → Hello <strong></strong>
```

Only put HTML in translation resources you control. `sanitizeHtml(value)` and `escapeHtml(value)` (escape everything, keep no tags) are also exported from `@omipos/i18n`.

### Pluralization

Pass the numeric count as `c`. The plural category is selected with `Intl.PluralRules` for the active locale, and the count is available to both `{{count}}` and `{{c}}` placeholders.

```ts
// Resource:
// items: { one: "{{count}} item", other: "{{count}} items" }
t('items', { c: 1 }); // "1 item"
t('items', { c: 3 }); // "3 items"
```

Plural objects fall back to their `other` value when the selected category is absent. A two-item array is also supported: index `0` is used for `one`, and index `1` for every other category.

### Array values

Translation values may be arrays. Access an element by appending a numeric index to the dot-notation key, or by passing the `index` option:

```ts
// Resource:
// weekdays: ["Sunday", "Monday", "Tuesday", ...]
t('weekdays.0'); // "Sunday"
t('weekdays', { index: 2 }); // "Tuesday"
```

An out-of-range index or a non-array value is treated as a missing key (returns the key, or `""` with `s: true`). When both `c` and `index` are passed, `c` takes precedence and the array is handled as a plural form.

### Formatting and missing keys

Translation options reserve these short properties:

| Option          | Meaning                                                            |
| --------------- | ------------------------------------------------------------------ |
| `c: number`     | Select a plural form and expose `count`/`c` for interpolation      |
| `index: number` | When the resolved value is an array, return the item at this index |
| `s: true`       | Strict mode: return `""` instead of the missing key                |
| `e: true`       | Strip harmful HTML from interpolated values (keeps basic tags)     |
| `t: "lf"`       | Lowercase the first character                                      |
| `t: "l"`        | Lowercase the complete result                                      |
| `t: "u"`        | Uppercase the complete result                                      |
| `t: "c"`        | Capitalize the first character                                     |
| `t: "ca"`       | Capitalize every space-separated word                              |

```ts
t('status', { t: 'u' });
t('unknown.key'); // "unknown.key"
t('unknown.key', { s: true }); // ""
```

Inputs containing whitespace or `@` are treated as literal text and returned unchanged.

### Joining translations

The `j` helper returned by the React hook and server translator accepts keys or `[key, options]` tuples:

```ts
j(['greeting', { name: 'Khiem' }], 'dashboard:ready');
```

For a standalone translator, use the framework-neutral helper. Its entries are passed as an array:

```ts
import { joinTranslations } from '@omipos/i18n';

const message = joinTranslations(t, [['greeting', { name: 'Khiem' }], 'dashboard:ready']);
```

## Configuration reference

| Property            | Required | Description                                                                                          |
| ------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `locales`           | Yes      | Readonly array of supported locale codes                                                             |
| `namespaces`        | Yes      | Readonly array of supported namespace names and the source of the namespace union                    |
| `defaultLocale`     | Yes      | Initial locale and the default when a locale argument is omitted; must be included in `locales`      |
| `defaultNamespace`  | Yes      | Namespace used when none is supplied and as the namespace fallback; must be included in `namespaces` |
| `initialNamespaces` | No       | Supported namespaces loaded alongside the default namespace                                          |
| `resources`         | Yes      | Loader matrix for every locale and namespace                                                         |

Use `isSupportedLocale` to validate an unknown value while preserving the locale union:

```ts
import { isSupportedLocale } from '@omipos/i18n';
import { i18nConfig, locales } from './i18n-config';

const locale = isSupportedLocale(locales, value) ? value : i18nConfig.defaultLocale;
```

## API reference

### `@omipos/i18n`

- `defineI18nConfig(config)` returns the typed shared configuration and validates its default locale and namespace.
- `isSupportedLocale(locales, value)` is a runtime check and TypeScript type guard.
- `new I18nInstance(config)` creates the low-level, framework-neutral runtime.
- `joinTranslations(translator, entries)` translates and joins several entries.
- `sanitizeHtml(value)` keeps basic formatting tags without attributes and removes or escapes everything else.
- `escapeHtml(value)` escapes `& < > " '` for safe insertion into HTML.
- Exports the public configuration, resource, translation, and translator types.

Important `I18nInstance` methods are `loadNamespaces(locale, namespaces)`, `hasReady(locale, namespaces)`, `translate(key, locale, options?, namespaces?)`, `getFixedT(locale, namespaces)`, `addResources(locale, resources)` (store already-loaded resources without running loaders), and `getResources(locale, namespaces)` (read loaded resources; missing namespaces are omitted).

### `@omipos/i18n/client`

- `createI18nClient(config)` returns `I18nProvider`, `useTranslation`, `Trans`, and a shared `i18n` instance.
- `Trans` accepts `i18nKey`, optional `ns`, `options` (`TransOptions`) and `components` (`TransComponents`); see [`Trans` component](#trans-component).
- `I18nProvider` accepts `children`, an optional `locale`, and optional `resources` (`PreloadedResources`) for that locale.
- `I18nClient` exposes `getLocale`, `hasReady`, `getFixedT`, `t`, `loadNamespaces`, `changeLanguage`, `addResources`, `hydrate`, and `subscribe`. `hydrate(locale, resources?)` sets the locale and stores resources synchronously without notifying subscribers; it is meant for render-time initialization, so use `changeLanguage` to switch a mounted tree.

Unsupported locales passed to `changeLanguage` are ignored. Validate external values with `isSupportedLocale` when an invalid locale should be handled explicitly.

### `@omipos/i18n/server`

- `createI18nServer(config)` returns `getTranslation`, `getResources`, and the underlying `I18nInstance`.
- `getTranslation(locale?, namespaces?)` resolves to `{ locale, t, j }` after all required resources are ready.
- `getResources(locale?, namespaces?)` loads the default, initial, and requested namespaces and resolves to a `PreloadedResources` object for `I18nProvider`.

Concurrent requests for the same locale and namespace share one pending loader. A failed loader is cleared so a later call can retry it.

## Local development

Install the root package and playground dependencies:

```sh
npm install
npm install --prefix playground
```

Useful commands:

```sh
npm run typecheck       # type-check the package
npm run build           # build ESM, CommonJS, source maps, and declarations
npm test                # build and run the Node.js test suite
npm run dev             # start the Next.js playground
npm run build:playground
npm run pack:dry-run    # inspect the package contents before publishing
```

The playground imports directly from `src/i18n`, so package changes are reflected while the development server is running. See [`playground`](./playground) for a Next.js App Router example with React Server Components, a client provider, locale cookies, interpolation, plurals, and language switching.

## Publishing

Sign in, inspect the packed files, and publish the public scoped package:

```sh
npm login
npm run pack:dry-run
npm publish
```

The `prepack` script builds the package and runs its tests before publication.

## License

[MIT](./LICENSE)
