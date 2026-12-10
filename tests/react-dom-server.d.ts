// Minimal typing for the SSR test; the package does not depend on @types/react-dom.
declare module 'react-dom/server' {
    import type { ReactNode } from 'react';

    export function renderToString(node: ReactNode): string;
}
