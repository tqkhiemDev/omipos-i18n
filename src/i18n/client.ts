import type {
    DefaultNamespaces,
    FixedTranslateKey,
    I18nConfig,
    InternalFixedT,
    JoinTranslatorArg,
    NamespaceInput,
    PreloadedResources,
    ResourceLoaders,
    TranslateOptions,
} from './types';

import {
    createContext,
    createElement,
    useContext,
    useEffect,
    useMemo,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from 'react';

import { I18nInstance, joinTranslations } from './instance';
import { renderTrans, splitTransOptions, type TransComponents, type TransOptions } from './trans';

export type { TransComponent, TransComponents, TransOptions } from './trans';

export class I18nClient<
    Locale extends string,
    Namespace extends string,
    Resource extends ResourceLoaders<Locale, Namespace>,
    DefaultNS extends Namespace = Namespace,
    InitialNS extends readonly Namespace[] = readonly Namespace[],
> {
    private readonly instance: I18nInstance<Locale, Namespace, Resource, DefaultNS, InitialNS>;
    private readonly listeners = new Set<() => void>();
    private readonly activeNamespaces = new Set<Namespace>();
    private version = 0;
    private languageRequest = 0;

    constructor(
        public readonly config: I18nConfig<Locale, Namespace, Resource, DefaultNS, InitialNS>,
        private locale: Locale = config.defaultLocale,
    ) {
        this.instance = new I18nInstance(config);
        this.activeNamespaces.add(config.defaultNamespace);
        for (const namespace of config.initialNamespaces ?? []) {
            this.activeNamespaces.add(namespace);
        }
    }

    getLocale = () => this.locale;

    getSnapshot = () => this.version;

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    hasReady(namespaces: NamespaceInput<Namespace>) {
        return this.instance.hasReady(this.locale, namespaces);
    }

    getFixedT<Ns extends NamespaceInput<Namespace>>(namespaces: Ns) {
        const fixedT: InternalFixedT<Ns, Resource, DefaultNS, InitialNS> = (key, opts) => {
            return this.instance.translate(key, this.locale, opts, namespaces) as any;
        };

        return fixedT;
    }

    /** Stores already-loaded resources (e.g. from `getResources` on the server) without running their loaders. */
    addResources(locale: Locale, resources: PreloadedResources<Namespace>) {
        this.instance.addResources(locale, resources);
    }

    /**
     * Synchronously sets the locale and stores preloaded resources so the next render is already translated.
     * Meant for render-time initialization (`I18nProvider` calls it on mount); it does not notify subscribers,
     * use `changeLanguage` to switch the locale of a mounted tree.
     */
    hydrate(locale: Locale, resources?: PreloadedResources<Namespace>) {
        if (resources) this.addResources(locale, resources);
        if (!this.config.locales.includes(locale) || locale === this.locale) return;

        this.languageRequest += 1; // Cancels an in-flight changeLanguage.
        this.locale = locale;
        this.version += 1;
    }

    t(input: string, opts?: TranslateOptions, namespaces?: NamespaceInput<Namespace>) {
        return this.instance.translate(input, this.locale, opts, namespaces);
    }

    async loadNamespaces(namespaces: NamespaceInput<Namespace>) {
        const namespaceList = Array.isArray(namespaces) ? namespaces : [namespaces];
        for (const namespace of namespaceList) {
            this.activeNamespaces.add(namespace);
        }

        const wasReady = this.instance.hasReady(this.locale, namespaceList);
        await this.instance.loadNamespaces(this.locale, namespaceList);
        if (!wasReady) this.emitChange();
    }

    async changeLanguage(locale: Locale) {
        if (!this.config.locales.includes(locale)) return;

        const request = ++this.languageRequest;
        if (locale === this.locale) return;

        do {
            await this.instance.loadNamespaces(locale, [...this.activeNamespaces]);

            if (request !== this.languageRequest) return;
        } while ([...this.activeNamespaces].some((namespace) => !this.instance.hasReady(locale, namespace)));

        this.locale = locale;
        this.emitChange();
    }

    private emitChange() {
        this.version += 1;
        for (const listener of this.listeners) listener();
    }
}

export const createI18nClient = <
    Locale extends string,
    Namespace extends string,
    Resource extends ResourceLoaders<Locale, Namespace>,
    DefaultNS extends Namespace = Namespace,
    InitialNS extends readonly Namespace[] = readonly Namespace[],
>(
    config: I18nConfig<Locale, Namespace, Resource, DefaultNS, InitialNS>,
) => {
    const i18n = new I18nClient(config);
    const I18nContext = createContext<I18nClient<Locale, Namespace, Resource, DefaultNS, InitialNS> | null>(null);

    type I18nProviderProps = {
        readonly children: ReactNode;
        readonly locale?: Locale;
        /** Resources of `locale` loaded ahead of time (e.g. with `getResources` on the server). */
        readonly resources?: PreloadedResources<Namespace>;
    };

    const I18nProvider = ({ children, locale = config.defaultLocale, resources }: I18nProviderProps) => {
        const [client] = useState(() => {
            // During SSR the module-level client would be shared by concurrent requests, so each render gets its own.
            const target = typeof window === 'undefined' ? new I18nClient(config) : i18n;
            target.hydrate(locale, resources);
            return target;
        });

        // Idempotent cache write: resources from a later server render (e.g. after a locale change) are ready
        // before the `changeLanguage` effect below runs, so it switches without loading them again.
        if (resources) client.addResources(locale, resources);

        useEffect(() => {
            void client.changeLanguage(locale).catch((error: unknown) => {
                console.error('Failed to change i18n locale', error);
            });
        }, [locale]);

        useEffect(() => {
            void client
                .loadNamespaces([config.defaultNamespace, ...(config.initialNamespaces ?? [])])
                .catch((error: unknown) => {
                    console.error('Failed to load initial i18n namespaces', error);
                });
        }, []);

        return createElement(I18nContext.Provider, { value: client }, children);
    };

    const useTranslation = <Ns extends NamespaceInput<Namespace> = DefaultNamespaces<typeof config>>(
        namespace?: Ns,
    ) => {
        const i18n = useContext(I18nContext);
        if (!i18n) {
            throw new Error('useTranslation must be used within I18nProvider');
        }
        const actualNamespace = (namespace ?? config.defaultNamespace) as Ns;
        const ready = i18n.hasReady(actualNamespace);
        const locale = i18n.getLocale();

        const version = useSyncExternalStore(i18n.subscribe, i18n.getSnapshot, i18n.getSnapshot);

        const t = useMemo(
            () => i18n.getFixedT(actualNamespace),
            // eslint-disable-next-line react-hooks/exhaustive-deps
            [version],
        );

        useEffect(
            () => {
                void i18n.loadNamespaces(actualNamespace).catch((error: unknown) => {
                    console.error('Failed to load i18n namespace', error);
                });
            },
            // eslint-disable-next-line react-hooks/exhaustive-deps
            [],
        );

        return {
            ready,
            i18n,
            langue: locale,
            t,
            j: (...args: JoinTranslatorArg[]) => (ready ? joinTranslations(t, args) : ''),
        };
    };

    type TransProps<Ns extends NamespaceInput<Namespace>> = {
        /** Translation key, optionally prefixed with `namespace:`. */
        readonly i18nKey: FixedTranslateKey<Ns, Resource, DefaultNS, InitialNS>;
        /** Namespace(s) to load and search, like the `useTranslation` argument; treated as stable per instance. */
        readonly ns?: Ns;
        /** Translation options; non-reserved entries fill `{{variable}}` placeholders and may be React nodes. */
        readonly options?: TransOptions;
        /** Renders `<tag>...</tag>` / `<tag/>` in the translation, e.g. `{ b: <strong />, link: <a href='/' /> }`. */
        readonly components?: TransComponents;
    };

    /** Renders a translation by key; renders nothing until its namespaces are ready. */
    const Trans = <Ns extends NamespaceInput<Namespace> = DefaultNamespaces<typeof config>>({
        i18nKey,
        ns,
        options,
        components,
    }: TransProps<Ns>) => {
        const { ready, t } = useTranslation(ns);
        if (!ready) return null;

        const { options: translateOptions, nodes } = splitTransOptions(options);
        return renderTrans(String(t(i18nKey, translateOptions)), components, nodes);
    };

    return {
        I18nProvider,
        useTranslation,
        Trans,
        i18n,
    };
};
