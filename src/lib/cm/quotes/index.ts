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
const BAR_WIDTH = '3px';
/** CodeMirror's default left padding of a line, kept so the caret isn't clipped. */
const LINE_PADDING = '6px';
const DEPTH = 'var(--sd-quote-depth)';
const MARKS = 'var(--sd-quote-marks)';
const MUTED = 'var(--sd-mark-color, #9ca3af)';
const CALLOUT_COLOR = 'var(--sd-callout-color)';
const RADIUS = '6px';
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
		backgroundPosition: `${LINE_PADDING} 0`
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

	// Callouts: tinted, with the bar in their colour.
	[`.${CALLOUT_CLASS}`]: {
		'--sd-quote-bar': CALLOUT_COLOR,
		backgroundColor: `color-mix(in srgb, ${CALLOUT_COLOR} 8%, transparent)`,
		paddingRight: '0.75em'
	},
	[`.${TITLE_LINE_CLASS}`]: { borderTopRightRadius: RADIUS, paddingTop: '0.25em' },
	[`.${LAST_LINE_CLASS}`]: { borderBottomRightRadius: RADIUS, paddingBottom: '0.25em' },
	...kindColors,
	// A line tall and centred, so the icon sits on the title's centre line, with or without a custom title.
	[`.${ICON_CLASS}`]: {
		display: 'inline-flex',
		alignItems: 'center',
		gap: '0.4em',
		height: 'calc(var(--sd-line-height, 1.6) * 1em)',
		marginRight: '0.4em',
		color: CALLOUT_COLOR,
		fontWeight: '600',
		verticalAlign: 'top'
	},
	[`.${ICON_CLASS} svg`]: { width: '1em', height: '1em', flexShrink: '0' },
	[`.${LABEL_CLASS}, .${TITLE_TEXT_CLASS}`]: { color: CALLOUT_COLOR, fontWeight: '600' },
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
