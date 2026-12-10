import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createI18nClient } from '../src/i18n/client';
import { createI18nServer } from '../src/i18n/server';
import { defineI18nConfig } from '../src/i18n/config';
import { createElement } from 'react';

const resources = {
    en: {
        common: async () => ({
            greeting: 'Hello {{name}}',
            welcome: 'Welcome',
        }),
        feature: async () => ({ title: 'Feature' }),
    },
    vi: {
        common: async () => ({
            greeting: 'Xin chao {{name}}',
            welcome: 'Chao mung',
        }),
        feature: async () => ({ title: 'Tinh nang' }),
    },
};

const config = defineI18nConfig({
    locales: ['en', 'vi'],
    namespaces: ['common', 'feature'],
    defaultLocale: 'en',
    defaultNamespace: 'common',
    resources,
});

describe('useTranslation hook', () => {
    afterEach(cleanup);

    test('renders translated text with useTranslation hook', async () => {
        const { I18nProvider, useTranslation } = createI18nClient(config);

        function TestComponent() {
            const { t } = useTranslation('common');
            return createElement('div', { 'data-testid': 'greeting' }, t('welcome'));
        }

        render(createElement(I18nProvider, { children: createElement(TestComponent) }));

        await waitFor(() => {
            expect(screen.getByTestId('greeting').textContent).toBe('Welcome');
        });
    });

    test('interpolates variables in translation', async () => {
        const { I18nProvider, useTranslation } = createI18nClient(config);

        function TestComponent() {
            const { t } = useTranslation('common');
            return createElement('div', { 'data-testid': 'message' }, t('greeting', { name: 'Khiem' }));
        }

        render(createElement(I18nProvider, { children: createElement(TestComponent) }));

        await waitFor(() => {
            expect(screen.getByTestId('message').textContent).toBe('Hello Khiem');
        });
    });

    test('changes language and re-renders', async () => {
        const { I18nProvider, useTranslation, i18n } = createI18nClient(config);

        function TestComponent() {
            const { t } = useTranslation('common');
            return createElement('div', { 'data-testid': 'text' }, t('welcome'));
        }

        const { rerender } = render(createElement(I18nProvider, { children: createElement(TestComponent) }));

        await waitFor(() => {
            expect(screen.getByTestId('text').textContent).toBe('Welcome');
        });

        await i18n.changeLanguage('vi');

        rerender(createElement(I18nProvider, { children: createElement(TestComponent) }));

        await waitFor(() => {
            expect(screen.getByTestId('text').textContent).toBe('Chao mung');
        });
    });

    test('loads multiple namespaces', async () => {
        const { I18nProvider, useTranslation } = createI18nClient(config);

        function TestComponent() {
            const { t } = useTranslation(['common', 'feature']);
            return createElement(
                'div',
                {},
                createElement('span', { 'data-testid': 'common' }, t('welcome')),
                createElement('span', { 'data-testid': 'feature' }, t('feature:title')),
            );
        }

        render(createElement(I18nProvider, { children: createElement(TestComponent) }));

        await waitFor(() => {
            expect(screen.getByTestId('common').textContent).toBe('Welcome');
            expect(screen.getByTestId('feature').textContent).toBe('Feature');
        });
    });

    test('renders translations on the first render with preloaded resources', async () => {
        const { getResources } = createI18nServer(config);
        const { I18nProvider, useTranslation } = createI18nClient(config);
        const resources = await getResources('vi', 'feature');
        const renders: string[] = [];

        function TestComponent() {
            const { t, ready, langue } = useTranslation(['common', 'feature']);
            renders.push(`${langue}|${ready}|${t('welcome')}|${t('feature:title')}`);
            return createElement('div', { 'data-testid': 'text' }, t('welcome'));
        }

        render(createElement(I18nProvider, { locale: 'vi', resources, children: createElement(TestComponent) }));

        expect(renders[0]).toBe('vi|true|Chao mung|Tinh nang');
        expect(renders.every((entry) => entry === renders[0])).toBe(true);
    });

    test('server-renders translated HTML with preloaded resources', async () => {
        const { getResources } = createI18nServer(config);
        const { I18nProvider, useTranslation } = createI18nClient(config);
        const resources = await getResources('vi');

        function TestComponent() {
            const { t } = useTranslation();
            return createElement('p', {}, t('greeting', { name: 'Khiem' }));
        }

        const html = renderToString(
            createElement(I18nProvider, { locale: 'vi', resources, children: createElement(TestComponent) }),
        );

        expect(html).toBe('<p>Xin chao Khiem</p>');
    });

    test('switches locale without reloading when new resources arrive via props', async () => {
        let enCommonLoads = 0;
        const countingConfig = defineI18nConfig({
            ...config,
            resources: {
                ...resources,
                en: {
                    ...resources.en,
                    common: async () => {
                        enCommonLoads += 1;
                        return resources.en.common();
                    },
                },
            },
        });
        const { getResources } = createI18nServer(config);
        const { I18nProvider, useTranslation } = createI18nClient(countingConfig);

        function TestComponent() {
            const { t } = useTranslation();
            return createElement('div', { 'data-testid': 'text' }, t('welcome'));
        }

        const { rerender } = render(
            createElement(I18nProvider, {
                locale: 'vi',
                resources: await getResources('vi'),
                children: createElement(TestComponent),
            }),
        );
        expect(screen.getByTestId('text').textContent).toBe('Chao mung');

        rerender(
            createElement(I18nProvider, {
                locale: 'en',
                resources: await getResources('en'),
                children: createElement(TestComponent),
            }),
        );

        await waitFor(() => {
            expect(screen.getByTestId('text').textContent).toBe('Welcome');
        });
        expect(enCommonLoads).toBe(0);
    });
});
