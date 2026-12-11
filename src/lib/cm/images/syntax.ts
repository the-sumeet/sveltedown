import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { decodeDestination, decodeMarkdownText, urlScheme } from '../url.js';

export interface ImageSize {
	alt: string;
	width: number | null;
	height: number | null;
}

export interface ImageSpec extends ImageSize {
	from: number;
	to: number;
	/** The src as written in the Markdown, before the app resolves it. */
	src: string;
	title: string | null;
}

/** Obsidian's size suffix on the alt text: `cat|300` or `cat|300x200`. `\|` is not a suffix. */
const SIZE_SUFFIX = /^(.*?)\s*(?<!\\)\|\s*(\d+)(?:x(\d+))?$/;

/** Splits an Obsidian-style size suffix off an image's (raw) alt text and decodes the rest. */
export function parseSize(label: string): ImageSize {
	const match = SIZE_SUFFIX.exec(label);
	if (!match) return { alt: decodeMarkdownText(label), width: null, height: null };
	const [, alt, width, height] = match;
	return {
		alt: decodeMarkdownText(alt),
		width: Number(width),
		height: height ? Number(height) : null
	};
}

const SAFE_SCHEMES = new Set(['http', 'https', 'blob']);

/**
 * The src if it is safe to load as an image: relative, http(s), blob, or a `data:image/` URL.
 * Anything else (`javascript:`, `file:`, other data types) returns null.
 */
export function safeImageSrc(src: string): string | null {
	const scheme = urlScheme(src);
	if (!scheme || SAFE_SCHEMES.has(scheme)) return src;
	// eslint-disable-next-line no-control-regex
	const isDataImage = scheme === 'data' && /^data:image\//i.test(src.replace(/[\u0000- ]/g, ''));
	return isDataImage ? src : null;
}

/** Reads an inline `Image` node. Images without a src (placeholders, references) return null. */
export function readImage(state: EditorState, node: SyntaxNode): ImageSpec | null {
	const url = node.getChild('URL');
	if (!url) return null;
	const src = decodeDestination(state.sliceDoc(url.from, url.to));
	if (!src) return null;

	const [open, close] = node.getChildren('LinkMark');
	const label = state.sliceDoc(open.to, close?.from ?? open.to);
	const title = node.getChild('LinkTitle');
	return {
		from: node.from,
		to: node.to,
		src,
		title: title ? state.sliceDoc(title.from + 1, title.to - 1) : null,
		...parseSize(label)
	};
}
