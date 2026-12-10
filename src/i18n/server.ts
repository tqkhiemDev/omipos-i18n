import type {
    I18nConfig,
    InternalFixedT,
    JoinTranslatorArg,
    NamespaceInput,
    PreloadedResources,
    ResourceLoaders,
    DefaultNamespaces,
} from './types';

import { I18nInstance, isArray, joinTranslations } from "./instance";

export const createI18nServer = <
  Locale extends string,
  Namespace extends string,
  Resource extends ResourceLoaders<Locale, Namespace>,
  DefaultNS extends Namespace = Namespace,
  InitialNS extends readonly Namespace[] = readonly Namespace[],
>(
  config: I18nConfig<Locale, Namespace, Resource, DefaultNS, InitialNS>,
) => {
  const i18n = new I18nInstance<Locale, Namespace, Resource, DefaultNS, InitialNS>(config);

  const withRequiredNamespaces = (namespaces: NamespaceInput<Namespace>): Namespace[] => [
    ...new Set([
      config.defaultNamespace,
      ...(config.initialNamespaces ?? []),
      ...(isArray(namespaces) ? (namespaces as readonly Namespace[]) : [namespaces as Namespace]),
    ]),
  ];

  const getTranslation = async <
    Ns extends NamespaceInput<Namespace> = DefaultNamespaces<typeof config>
  >(
    locale: Locale = config.defaultLocale,
    namespaces?: Ns,
  ): Promise<{
    locale: Locale;
    t: InternalFixedT<Ns, Resource, DefaultNS, InitialNS>;
    j: (...args: JoinTranslatorArg[]) => string;
  }> => {
    const actualNamespaces = (namespaces ??
      (config.initialNamespaces
        ? ([config.defaultNamespace, ...config.initialNamespaces] as const)
        : ([config.defaultNamespace] as const)
      )) as Ns;

    await i18n.loadNamespaces(locale, withRequiredNamespaces(actualNamespaces));

    const t = i18n.getFixedT(locale, actualNamespaces);

    return {
      locale,
      t,
      j: (...args: JoinTranslatorArg[]) => joinTranslations(t, args),
    };
  };

  /**
   * Loads the default, initial and requested namespaces of `locale` and returns them as plain data,
   * ready to pass to `<I18nProvider resources={...}>` so client components render translated on first paint.
   */
  const getResources = async (
    locale: Locale = config.defaultLocale,
    namespaces: NamespaceInput<Namespace> = [],
  ): Promise<PreloadedResources<Namespace>> => {
    const namespacesToLoad = withRequiredNamespaces(namespaces);
    await i18n.loadNamespaces(locale, namespacesToLoad);

    return i18n.getResources(locale, namespacesToLoad);
  };

  return {
    i18n,
    getTranslation,
    getResources,
  };
};
