import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { createElement, type FunctionComponent, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, test } from 'vitest';

import { createI18nClient } from '../src/i18n/client';
import { defineI18nConfig } from '../src/i18n/config';
import { createI18nServer } from '../src/i18n/server';

const common = {
    welcome: 'Welcome',
    greeting: 'Hello {{name}}',
    rich: 'Read the <link>terms</link> and <b>accept</b>',
    nested: '<b>Bold <i>{{name}}</i></b>',
    lineBreak: 'One<br/>Two',
    unknown: 'Keep <x>this</x> and <b>that',
    items: { one: '<b>{{count}}</b> item', other: '<b>{{count}}</b> items' },
};

const config = defineI18nConfig({
    locales: ['en', 'vi'],
    namespaces: ['common', 'feature'],
    defaultLocale: 'en',
    defaultNamespace: 'common',
    resources: {
        en: {
            common: async () => common,
            feature: async () => ({ title: 'Feature <b>{{name}}</b>' }),
        },
        vi: {
            common: async () => ({ ...common, welcome: 'Chao mung' }),
            feature: async () => ({ title: 'Tinh nang <b>{{name}}</b>' }),
        },
    },
});

const renderInProvider = (I18nProvider: FunctionComponent<{ children: ReactNode }>, node: ReactNode) =>
    render(createElement(I18nProvider, { children: createElement('div', { 'data-testid': 'root' }, node) }));

const rootHtml = async (expected: string) => {
    await waitFor(() => expect(screen.getByTestId('root').innerHTML).toBe(expected));
};

describe('Trans component', () => {
    afterEach(cleanup);

    test('renders a plain key', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(I18nProvider, createElement(Trans, { i18nKey: 'welcome' }));
        await rootHtml('Welcome');
    });

    test('interpolates string and React node values', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(
            I18nProvider,
            createElement(
                'p',
                null,
                createElement(Trans, { i18nKey: 'greeting', options: { name: 'Khiem' } }),
                '|',
                createElement(Trans, { i18nKey: 'greeting', options: { name: createElement('em', null, 'Khiem') } }),
            ),
        );
        await rootHtml('<p>Hello Khiem|Hello <em>Khiem</em></p>');
    });

    test('renders tags with element and function components', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(
            I18nProvider,
            createElement(Trans, {
                i18nKey: 'rich',
                components: {
                    link: createElement('a', { href: '/terms' }),
                    b: (children: ReactNode) => createElement('strong', null, children),
                },
            }),
        );
        await rootHtml('Read the <a href="/terms">terms</a> and <strong>accept</strong>');
    });

    test('supports nested and self-closing tags', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(
            I18nProvider,
            createElement(
                'p',
                null,
                createElement(Trans, {
                    i18nKey: 'nested',
                    options: { name: 'Khiem' },
                    components: { b: createElement('b'), i: createElement('i') },
                }),
                '|',
                createElement(Trans, { i18nKey: 'lineBreak', components: { br: createElement('br') } }),
            ),
        );
        await rootHtml('<p><b>Bold <i>Khiem</i></b>|One<br>Two</p>');
    });

    test('keeps unknown and unclosed tags as text', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(
            I18nProvider,
            createElement(Trans, { i18nKey: 'unknown', components: { b: createElement('b') } }),
        );
        await rootHtml('Keep &lt;x&gt;this&lt;/x&gt; and &lt;b&gt;that');
    });

    test('never parses tags inside interpolated values', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(
            I18nProvider,
            createElement(Trans, {
                i18nKey: 'nested',
                options: { name: '<b>evil</b><script>x</script>' },
                components: { b: createElement('b'), i: createElement('i') },
            }),
        );
        await rootHtml('<b>Bold <i>&lt;b&gt;evil&lt;/b&gt;&lt;script&gt;x&lt;/script&gt;</i></b>');
    });

    test('applies plural and format options', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(
            I18nProvider,
            createElement(
                'p',
                null,
                createElement(Trans, { i18nKey: 'items', options: { c: 3 }, components: { b: createElement('b') } }),
                '|',
                createElement(Trans, {
                    i18nKey: 'rich',
                    options: { t: 'u' },
                    components: { link: createElement('a'), b: createElement('b') },
                }),
            ),
        );
        await rootHtml('<p><b>3</b> items|READ THE <a>TERMS</a> AND <b>ACCEPT</b></p>');
    });

    test('loads the ns prop and supports namespace prefixes', async () => {
        const { I18nProvider, Trans } = createI18nClient(config);
        renderInProvider(
            I18nProvider,
            createElement(Trans, {
                ns: 'feature',
                i18nKey: 'feature:title',
                options: { name: 'X' },
                components: { b: createElement('b') },
            }),
        );
        await rootHtml('Feature <b>X</b>');
    });

    test('re-renders on language change', async () => {
        const { I18nProvider, Trans, i18n } = createI18nClient(config);
        renderInProvider(I18nProvider, createElement(Trans, { i18nKey: 'welcome' }));
        await rootHtml('Welcome');

        await act(() => i18n.changeLanguage('vi'));
        await rootHtml('Chao mung');
    });

    test('renders translated SSR output with preloaded resources', async () => {
        const { getResources } = createI18nServer(config);
        const { I18nProvider, Trans } = createI18nClient(config);
        const resources = await getResources('vi', 'feature');

        const html = renderToString(
            createElement(I18nProvider, {
                locale: 'vi',
                resources,
                children: createElement(Trans, {
                    ns: 'feature',
                    i18nKey: 'title',
                    options: { name: 'X' },
                    components: { b: createElement('b') },
                }),
            }),
        );

        expect(html).toBe('Tinh nang <b>X</b>');
    });
});
