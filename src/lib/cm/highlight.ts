import { HighlightStyle } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { LINK_COLOR, MONO_FONT } from './theme.js';

const HEADING_TAGS = [
	tags.heading1,
	tags.heading2,
	tags.heading3,
	tags.heading4,
	tags.heading5,
	tags.heading6
];
const HEADING_SIZES = ['2em', '1.6em', '1.35em', '1.15em', '1em', '0.9em'];

/** Rendered look for Markdown: styled text, with syntax marks muted for when they show. */
export const markdownHighlightStyle = HighlightStyle.define([
	...HEADING_TAGS.map((tag, i) => ({ tag, fontWeight: 'bold', fontSize: HEADING_SIZES[i] })),
	{ tag: tags.strong, fontWeight: 'bold' },
	{ tag: tags.emphasis, fontStyle: 'italic' },
	{ tag: tags.strikethrough, textDecoration: 'line-through' },
	{ tag: tags.processingInstruction, color: 'var(--sd-mark-color, #9ca3af)' },
	{ tag: [tags.link, tags.url], color: LINK_COLOR },
	{ tag: tags.monospace, fontFamily: MONO_FONT }
]);
