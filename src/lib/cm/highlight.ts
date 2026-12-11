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

/** A colour for code tokens, overridable as `--sd-code-<name>` (e.g. for a dark theme). */
const token = (name: string, fallback: string) => `var(--sd-code-${name}, ${fallback})`;

/** Syntax colours inside code blocks (GitHub's light palette by default). */
export const codeHighlightStyle = HighlightStyle.define([
	{ tag: [tags.keyword, tags.modifier, tags.controlKeyword], color: token('keyword', '#cf222e') },
	{ tag: [tags.string, tags.special(tags.string), tags.regexp], color: token('string', '#0a3069') },
	{
		tag: [tags.comment, tags.lineComment, tags.blockComment],
		color: token('comment', '#6e7781'),
		fontStyle: 'italic'
	},
	{ tag: [tags.number, tags.bool, tags.null, tags.atom], color: token('number', '#0550ae') },
	{
		tag: [
			tags.function(tags.variableName),
			tags.function(tags.propertyName),
			tags.definition(tags.function(tags.variableName))
		],
		color: token('function', '#8250df')
	},
	{ tag: [tags.typeName, tags.className, tags.namespace], color: token('type', '#953800') },
	{ tag: [tags.propertyName, tags.attributeName], color: token('property', '#0550ae') },
	{ tag: [tags.tagName], color: token('tag', '#116329') },
	{ tag: [tags.operator, tags.meta], color: token('operator', '#6e7781') },
	{ tag: tags.invalid, color: token('invalid', '#82071e') }
]);
