import { Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { LINE_CLASS as CODE_LINE_CLASS } from '../code/decorations.js';
import { CALLOUT_KINDS, type CalloutKind } from './callouts.js';
import { exitQuote } from './commands.js';
import {
	CALLOUT_CLASS,
	LAST_LINE_CLASS,
	LINE_CLASS,
	MARK_CLASS,
	MARKER_CLASS,
	quotePreview,
	REVEALED_LINE_CLASS,
	TITLE_LINE_CLASS,
	TITLE_TEXT_CLASS
} from './decorations.js';
import { calloutFolding } from './fold.js';
import { FOLD_CLASS, ICON_CLASS, LABEL_CLASS } from './widgets.js';

/** Width of one quote level. rem, so a heading's larger text doesn't widen its bars. */
const INDENT = 'var(--sd-quote-indent, 1.25rem)';
const BAR = 'var(--sd-quote-bar, #d0d7de)';
const BAR_WIDTH = 'var(--sd-quote-bar-width, 3px)';
/** CodeMirror's default left padding of a line, kept so the caret isn't clipped. */
const LINE_PADDING = '6px';
const DEPTH = 'var(--sd-quote-depth)';
const MARKS = 'var(--sd-quote-marks)';
const MUTED = 'var(--sd-mark-color, #9ca3af)';
const CALLOUT_COLOR = 'var(--sd-callout-color)';
const RADIUS = 'var(--sd-callout-radius, 8px)';
/** The callout's thin border, a light tint of its colour. */
const CALLOUT_BORDER = `1px solid color-mix(in srgb, ${CALLOUT_COLOR} 22%, transparent)`;
/** Room inside a callout box, above its title and below its last line. */
const CALLOUT_PAD_BLOCK = '0.55em';
/** Code inside a quote keeps its own inset (see code/index.ts). */
const CODE_INSET = '0.75em';

/** GitHub's alert colours for its five; Obsidian-like ones for the rest. */
const CALLOUT_COLORS: Readonly<Record<CalloutKind, string>> = {
	note: '#0969da',
	tip: '#1a7f37',
	important: '#8250df',
	warning: '#9a6700',
	caution: '#cf222e',
	abstract: '#0891b2',
	info: '#0969da',
	todo: '#0969da',
	success: '#1a7f37',
	question: '#c2410c',
	failure: '#cf222e',
	danger: '#cf222e',
	bug: '#cf222e',
	example: '#8250df',
	quote: '#6b7280'
};

/** One bar per level, at the left of its slot. */
const bars = `repeating-linear-gradient(to right, ${BAR} 0 ${BAR_WIDTH}, transparent ${BAR_WIDTH} ${INDENT})`;

const kindColors = Object.fromEntries(
	CALLOUT_KINDS.map((kind) => [
		`.${CALLOUT_CLASS}-${kind}`,
		{ '--sd-callout-color': `var(--sd-callout-${kind}, ${CALLOUT_COLORS[kind]})` }
	])
);

const quotesTheme = EditorView.theme({
	// A hanging indent: text (and wrapped rows) start past the bars.
	[`.${LINE_CLASS}`]: {
		paddingLeft: `calc(${LINE_PADDING} + ${DEPTH} * ${INDENT})`,
		color: 'var(--sd-quote-color, inherit)',
		backgroundImage: bars,
		backgroundSize: `calc(${DEPTH} * ${INDENT}) 100%`,
		backgroundRepeat: 'no-repeat',
		// The first bar sits at the very left edge.
		backgroundPosition: '0 0'
	},
	// Revealed marks sit in their slots over the bars, so the text stays where it was.
	[`.${REVEALED_LINE_CLASS}`]: { textIndent: `calc(-1 * ${MARKS} * ${INDENT})` },
	[`.${LINE_CLASS} *`]: { textIndent: '0' },
	[`.${MARK_CLASS}`]: {
		display: 'inline-block',
		width: INDENT,
		boxSizing: 'border-box',
		paddingLeft: `calc(${BAR_WIDTH} + 0.3em)`,
		overflow: 'hidden',
		whiteSpace: 'pre',
		verticalAlign: 'top',
		color: MUTED
	},
	[`.${LINE_CLASS}.${CODE_LINE_CLASS}`]: {
		paddingLeft: `calc(${LINE_PADDING} + ${DEPTH} * ${INDENT} + ${CODE_INSET})`
	},

	// Callouts: a rounded box, faintly tinted with a thin border in their colour, and a thicker
	// bar flush at its left edge. Each line draws its share: the sides on every line, the top
	// (and top corners) on the title line, the bottom on the last.
	[`.${CALLOUT_CLASS}`]: {
		'--sd-quote-bar': CALLOUT_COLOR,
		'--sd-quote-bar-width': '4px',
		backgroundColor: `color-mix(in srgb, ${CALLOUT_COLOR} 5%, transparent)`,
		borderRight: CALLOUT_BORDER,
		paddingRight: '1em',
		color: 'var(--sd-callout-text-color, color-mix(in srgb, currentColor 78%, transparent))'
	},
	[`.${TITLE_LINE_CLASS}`]: {
		borderTop: CALLOUT_BORDER,
		borderTopLeftRadius: RADIUS,
		borderTopRightRadius: RADIUS,
		paddingTop: CALLOUT_PAD_BLOCK,
		color: 'inherit'
	},
	[`.${LAST_LINE_CLASS}`]: {
		borderBottom: CALLOUT_BORDER,
		borderBottomLeftRadius: RADIUS,
		borderBottomRightRadius: RADIUS,
		paddingBottom: CALLOUT_PAD_BLOCK
	},
	...kindColors,
	// A line tall and centred, so the icon sits on the title's centre line, with or without a custom title.
	[`.${ICON_CLASS}`]: {
		display: 'inline-flex',
		alignItems: 'center',
		gap: '0.4em',
		height: 'calc(var(--sd-line-height, 1.6) * 1em)',
		marginRight: '0.4em',
		fontWeight: '600',
		verticalAlign: 'top'
	},
	[`.${ICON_CLASS} svg`]: { width: '1em', height: '1em', flexShrink: '0', color: CALLOUT_COLOR },
	// The title reads as text, in the text colour; only its icon carries the callout's colour.
	[`.${LABEL_CLASS}, .${TITLE_TEXT_CLASS}`]: {
		color: 'var(--sd-callout-title-color, inherit)',
		fontWeight: '600'
	},
	[`.${MARKER_CLASS}`]: { color: MUTED },
	[`.${FOLD_CLASS}`]: {
		display: 'inline-flex',
		alignItems: 'center',
		verticalAlign: 'middle',
		marginLeft: '0.35em',
		padding: '0.1em',
		border: 'none',
		borderRadius: '4px',
		background: 'transparent',
		color: CALLOUT_COLOR,
		cursor: 'pointer'
	},
	[`.${FOLD_CLASS}:hover`]: {
		backgroundColor: `color-mix(in srgb, ${CALLOUT_COLOR} 15%, transparent)`
	},
	[`.${FOLD_CLASS} svg`]: {
		width: '1em',
		height: '1em',
		transform: 'rotate(90deg)',
		transition: 'transform 150ms ease'
	},
	[`.${FOLD_CLASS}[aria-expanded="false"] svg`]: { transform: 'rotate(0deg)' },
	'@media (prefers-reduced-motion: reduce)': {
		[`.${FOLD_CLASS} svg`]: { transition: 'none' }
	}
});

/**
 * Blockquotes and callouts. Quotes get a bar per level, with `>` marks hidden until the cursor
 * is on the line. `> [!type] Title` callouts (GitHub alerts and Obsidian callouts) get a tinted
 * box with an icon; `[!type]-` starts folded and `[!type]+` open. Enter on an empty quoted
 * line steps out a level; other Enter and Backspace behaviour comes from lang-markdown.
 */
export const quotes = [
	quotePreview,
	calloutFolding,
	// Ahead of lang-markdown's Enter, which would add another blank `>` line.
	Prec.highest(keymap.of([{ key: 'Enter', run: exitQuote }])),
	quotesTheme
];
