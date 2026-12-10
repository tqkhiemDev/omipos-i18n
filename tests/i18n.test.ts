import { describe, expect, test } from 'vitest';
import { I18nClient } from '../src/i18n/client';
import {
    I18nInstance,
    defineI18nConfig,
    escapeHtml,
    isSupportedLocale,
    joinTranslations,
    sanitizeHtml,
} from '../src/i18n/index';
import { createI18nServer } from '../src/i18n/server';

const resources = {
    en: {
        common: async () => ({
            greeting: 'Hello {{name}}',
            nested: { label: 'Settings' },
            items: { one: '{{count}} item', other: '{{count}} items' },
        }),
        feature: async () => ({ title: 'Feature' }),
    },
    vi: {
        common: async () => ({
            greeting: 'Xin chao {{name}}',
            nested: { label: 'Cai dat' },
            items: { other: '{{count}} muc' },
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

describe('i18n', () => {
    test('validates and narrows supported locales', () => {
        expect(isSupportedLocale(config.locales, 'vi')).toBe(true);
        expect(isSupportedLocale(config.locales, 'fr')).toBe(false);
        expect(() =>
            defineI18nConfig({
                locales: ['en'] as const,
                namespaces: ['common'] as const,
                defaultLocale: 'vi' as any,
                defaultNamespace: 'common',
                resources: {
                    en: { common: async () => ({}) },
                },
            }),
        ).toThrow(/defaultLocale must be included in locales/);
    });

    test('loads, translates, interpolates, and pluralizes resources', async () => {
        const i18n = new I18nInstance(config);
        await i18n.loadNamespaces('en', ['common', 'feature']);

        expect(i18n.translate('greeting', 'en', { name: 'Khiem' })).toBe('Hello Khiem');
        expect(i18n.translate('nested.label', 'en')).toBe('Settings');
        expect(i18n.translate('feature:title', 'en')).toBe('Feature');
        expect(i18n.translate('items', 'en', { c: 1 })).toBe('1 item');
        expect(i18n.translate('items', 'en', { c: 3 })).toBe('3 items');
        expect(i18n.translate('missing', 'en')).toBe('missing');
        expect(i18n.translate('missing', 'en', { s: true })).toBe('');
    });

    test('deduplicates concurrent namespace loads', async () => {
        let loads = 0;
        const dedupeConfig = defineI18nConfig({
            locales: ['en'] as const,
            defaultLocale: 'en',
            defaultNamespace: 'common',
            namespaces: ['common', 'feature'] as const,
            resources: {
                en: {
                    common: async () => {
                        loads += 1;
                        return { ready: 'Ready' };
                    },
                    feature: async () => ({ title: 'Feature' }),
                },
            },
        });
        const i18n = new I18nInstance(dedupeConfig);

        await Promise.all([i18n.loadNamespaces('en', 'common'), i18n.loadNamespaces('en', 'common')]);

        expect(loads).toBe(1);
        expect(i18n.translate('ready', 'en')).toBe('Ready');
    });

    test('loads client resources and changes the active locale', async () => {
        const i18n = new I18nClient(config);
        let changes = 0;
        const unsubscribe = i18n.subscribe(() => {
            changes += 1;
        });

        await i18n.loadNamespaces('common');
        await i18n.changeLanguage('vi');

        expect(i18n.getLocale()).toBe('vi');
        expect(i18n.getFixedT('common')('greeting', { name: 'Khiem' })).toBe('Xin chao Khiem');
        expect(changes).toBe(2);
        unsubscribe();
    });

    test('creates fixed server translators and joins translated values', async () => {
        const { getTranslation } = createI18nServer(config);
        const { t, j, locale } = await getTranslation('vi', ['common', 'feature']);

        expect(locale).toBe('vi');
        expect(t('feature:title')).toBe('Tinh nang');
        expect(j(['greeting', { name: 'Khiem' }], 'feature:title')).toBe('Xin chao Khiem Tinh nang');
        expect(joinTranslations(t, ['nested.label', 'feature:title'])).toBe('Cai dat Tinh nang');
    });

    test('returns preloaded server resources including default namespaces', async () => {
        const { getResources } = createI18nServer(config);

        const onlyDefaults = await getResources('vi');
        expect(Object.keys(onlyDefaults)).toEqual(['common']);

        const withFeature = await getResources('vi', ['feature']);
        expect(Object.keys(withFeature).sort()).toEqual(['common', 'feature']);
        expect(withFeature.feature).toEqual({ title: 'Tinh nang' });
    });

    test('marks namespaces ready from added resources without running loaders', () => {
        const instance = new I18nInstance(config);

        instance.addResources('vi', { feature: { title: 'Preloaded' } });

        expect(instance.hasReady('vi', 'feature')).toBe(true);
        expect(instance.hasReady('vi', 'common')).toBe(false);
        expect(instance.translate('feature:title', 'vi')).toBe('Preloaded');
    });

    describe('interpolation safety', () => {
        const htmlConfig = defineI18nConfig({
            locales: ['en'] as const,
            namespaces: ['common'] as const,
            defaultLocale: 'en',
            defaultNamespace: 'common',
            resources: {
                en: {
                    common: async () => ({
                        bold: 'Hello <strong>{{name}}</strong>',
                        pair: '{{a}} and {{b}}',
                        items: { one: '{{count}} <em>item</em>', other: '{{count}} <em>items</em>' },
                    }),
                },
            },
        });
        const payload = '<img src=x onerror=alert(1)>';

        const load = async () => {
            const i18n = new I18nInstance(htmlConfig);
            await i18n.loadNamespaces('en', 'common');
            return i18n;
        };

        test('keeps values raw by default', async () => {
            const i18n = await load();

            expect(i18n.translate('bold', 'en', { name: payload })).toBe(`Hello <strong>${payload}</strong>`);
        });

        test('strips harmful tags from values but keeps resource markup with e: true', async () => {
            const i18n = await load();

            expect(i18n.translate('bold', 'en', { name: payload, e: true })).toBe('Hello <strong></strong>');
            expect(i18n.translate('bold', 'en', { name: 'Khiem<script>alert(1)</script>', e: true })).toBe(
                'Hello <strong>Khiem</strong>',
            );
            expect(i18n.translate('bold', 'en', { name: '<b>Khiem</b> <em>dev</em>', e: true })).toBe(
                'Hello <strong><b>Khiem</b> <em>dev</em></strong>',
            );
            expect(i18n.translate('items', 'en', { c: 2, e: true })).toBe('2 <em>items</em>');
        });

        test.each([
            ['<script>alert(1)</script>', ''],
            ['<SCRIPT src=//evil.js></SCRIPT>', ''],
            ['<scr<script>x</script>ipt>alert(1)</script>', ''],
            ['<link rel=stylesheet href=//evil.css>', ''],
            ['<style>body{display:none}</style>ok', 'ok'],
            ['<iframe src=javascript:alert(1)></iframe>', ''],
            ['<svg onload=alert(1)><script>alert(1)</script></svg>', ''],
            ['<a href="javascript:alert(1)">click</a>', 'click'],
            ['<b onclick="alert(1)" style="x">bold</b>', '<b>bold</b>'],
            ['<img src=x onerror=alert(1)//', '&#60;img src=x onerror=alert(1)//'],
            ['<<img src=x onerror=alert(1)>b>', '&#60;b&#62;'],
            ['<!--<script>-->x', 'x'],
            ['Tom & Jerry < 3 > 2', 'Tom &#38; Jerry &#60; 3 &#62; 2'],
            ['line<br/>break', 'line<br>break'],
        ])('sanitizeHtml(%j)', (input, expected) => {
            expect(sanitizeHtml(input)).toBe(expected);
        });

        test('sanitized output never contains disallowed elements or attributes when parsed', () => {
            const allowed = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'SMALL', 'MARK', 'SUB', 'SUP', 'BR']);
            const payloads = [
                '<img src=x onerror=alert(1)>',
                '<svg><animate onbegin=alert(1) attributeName=x>',
                '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
                '<details open ontoggle=alert(1)>',
                '<b/onmouseover=alert(1)>x</b>',
                '<b\tonclick=alert(1)>x',
                '<input autofocus onfocus=alert(1)>',
                '<object data="javascript:alert(1)">',
                '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
                '<base href="//evil">',
                '<form action=javascript:alert(1)><button>x',
                '"><img src=x onerror=alert(1)>',
                '<scr<script>ipt>alert(1)</script>',
            ];

            for (const payload of payloads) {
                const container = document.createElement('div');
                container.innerHTML = sanitizeHtml(payload);
                for (const element of container.querySelectorAll('*')) {
                    expect(allowed.has(element.tagName), `${payload} -> ${element.tagName}`).toBe(true);
                    expect(element.attributes.length, `${payload} -> attributes`).toBe(0);
                }
            }
        });

        test('leaves resource markup and fallback keys untouched with e: true', async () => {
            const i18n = await load();

            expect(i18n.translate('bold', 'en', { name: '<b>', e: true, t: 'u' })).toBe('HELLO <STRONG><B></STRONG>');
            expect(i18n.translate('missing.key' as any, 'en', { e: true })).toBe('missing.key');
        });

        test('does not re-interpolate placeholders inside values', async () => {
            const i18n = await load();

            expect(i18n.translate('pair', 'en', { a: '{{b}}', b: '<i>x</i>' })).toBe('{{b}} and <i>x</i>');
            expect(i18n.translate('pair', 'en', { a: '{{b}}', b: '<script>x</script>', e: true })).toBe('{{b}} and ');
            expect(i18n.translate('pair', 'en', { a: '1' })).toBe('1 and {{b}}');
        });

        test('ignores inherited properties as variables', async () => {
            const i18n = await load();
            const resource = { constructor: 'x' };

            expect(i18n.translate('pair', 'en', Object.create(resource))).toBe('{{a}} and {{b}}');
            expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&#60;a href=&#34;x&#34;&#62;&#39;&#38;&#39;&#60;/a&#62;');
        });
    });
});
