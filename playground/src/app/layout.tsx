import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { I18nProvider } from '../i18n-client';
import { getResources } from '../i18n-server';
import { getServerLocale } from '../server-locale';
import './globals.css';

export const metadata: Metadata = {
    title: '@omipos/i18n playground',
    description: 'Next.js development playground for @omipos/i18n',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
    const locale = await getServerLocale();
    // Preloaded so client components render translated text during SSR and on first paint.
    const resources = await getResources(locale, ['playground']);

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
