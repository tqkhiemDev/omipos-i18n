import { cloneElement, createElement, Fragment, type ReactElement, type ReactNode } from 'react';

import type { FormatTextType } from './types';

/** Renders a `<tag>...</tag>` of a translation: an element (its children are replaced) or a render function. */
export type TransComponent = ReactElement | ((children: ReactNode) => ReactNode);

export type TransComponents = { readonly [tag: string]: TransComponent };

/**
 * Translation options of `<Trans>`. Reserved options (`c`, `index`, `s`, `t`) work as with `t()`; every other
 * entry fills a `{{variable}}` placeholder and may be any React node.
 */
export type TransOptions = {
    readonly t?: FormatTextType;
    readonly s?: boolean;
    readonly c?: number;
    readonly index?: number;
} & { readonly [variable: string]: ReactNode };

const RESERVED_OPTIONS = new Set(['t', 's', 'c', 'index', 'e']);

// Private-use characters: never part of real text and unchanged by the case transforms of the `t` option.
const NODE_START = '\uE000';
const NODE_END = '\uE001';

const TOKEN_PATTERN = /<(\/?)([a-zA-Z][\w.-]*)\s*(\/?)>|\uE000(\d+)\uE001/g;

const hasOwn = (target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key);

/**
 * Replaces every interpolation value with a marker so values are never parsed as tags (no markup injection)
 * and can be React nodes; `renderTrans` puts them back.
 */
export const splitTransOptions = (transOptions?: TransOptions) => {
    const options: Record<string, unknown> = {};
    const nodes: ReactNode[] = [];

    for (const name of Object.keys(transOptions ?? {})) {
        const value = transOptions![name];
        if (RESERVED_OPTIONS.has(name)) {
            options[name] = value;
            continue;
        }

        options[name] = `${NODE_START}${nodes.length}${NODE_END}`;
        nodes.push(value);
    }

    return { options, nodes };
};

const findComponent = (components: TransComponents, tag: string) => {
    if (hasOwn(components, tag)) return components[tag];

    // Case-insensitive fallback: the `t` format option may change the case of tag names.
    const lowerTag = tag.toLowerCase();
    const match = Object.keys(components).find((name) => name.toLowerCase() === lowerTag);
    return match === undefined ? undefined : components[match];
};

const renderComponent = (component: TransComponent, children: readonly ReactNode[]) => {
    if (typeof component === 'function') return component(createElement(Fragment, null, ...children));

    return children.length ? cloneElement(component, undefined, ...children) : component;
};

type Frame = {
    readonly tag: string;
    readonly open: string;
    readonly component?: TransComponent;
    readonly children: ReactNode[];
};

/**
 * Turns a translated string into React nodes: `<tag>...</tag>` and `<tag/>` are rendered with `components[tag]`,
 * value markers from `splitTransOptions` are replaced by their nodes. Unknown, unmatched or unclosed tags stay text.
 */
export const renderTrans = (
    text: string,
    components: TransComponents = {},
    nodes: readonly ReactNode[] = [],
): ReactElement => {
    const root: Frame = { tag: '', open: '', children: [] };
    const stack: Frame[] = [root];
    let lastIndex = 0;

    for (const match of text.matchAll(TOKEN_PATTERN)) {
        const [raw, closing, tag, selfClosing, nodeIndex] = match;
        const current = stack[stack.length - 1];

        if (match.index! > lastIndex) current.children.push(text.slice(lastIndex, match.index));
        lastIndex = match.index! + raw.length;

        if (nodeIndex !== undefined) {
            current.children.push(nodes[Number(nodeIndex)]);
            continue;
        }

        const component = findComponent(components, tag);
        if (!component) {
            current.children.push(raw);
            continue;
        }

        if (closing) {
            if (!current.component || current.tag.toLowerCase() !== tag.toLowerCase()) {
                current.children.push(raw);
                continue;
            }

            stack.pop();
            stack[stack.length - 1].children.push(renderComponent(current.component, current.children));
            continue;
        }

        if (selfClosing) {
            current.children.push(renderComponent(component, []));
            continue;
        }

        stack.push({ tag, open: raw, component, children: [] });
    }

    if (lastIndex < text.length) stack[stack.length - 1].children.push(text.slice(lastIndex));

    // Unclosed tags are kept as literal text.
    while (stack.length > 1) {
        const frame = stack.pop()!;
        stack[stack.length - 1].children.push(frame.open, ...frame.children);
    }

    return createElement(Fragment, null, ...root.children);
};
