import { EditorView } from '@codemirror/view';
import { blockPreviews } from '../blocks.js';
import { MONO_FONT } from '../theme.js';
import {
	FENCE_CLASS,
	FIRST_CLASS,
	frontMatterBlock,
	frontMatterState,
	KEY_CLASS,
	LAST_CLASS,
	LINE_CLASS
} from './decorations.js';
import { CHIP_CLASS, HEADER_CLASS, PANEL_CLASS } from './widget.js';

const BACKGROUND = 'var(--sd-properties-bg, #f6f8fa)';
const BORDER = 'var(--sd-table-border, #e5e7eb)';
const MUTED = 'var(--sd-mark-color, #9ca3af)';
const RADIUS = '6px';

const frontMatterTheme = EditorView.theme({
	[`.${PANEL_CLASS}`]: {
		margin: '0.25em 6px 0.75em',
		padding: '0.4em 0.75em',
		borderRadius: RADIUS,
		backgroundColor: BACKGROUND,
		fontSize: '0.9em',
		cursor: 'text'
	},
	[`.${HEADER_CLASS}`]: {
		display: 'flex',
		alignItems: 'center',
		gap: '0.35em',
		padding: '0',
		border: 'none',
		background: 'none',
		color: MUTED,
		font: 'inherit',
		fontWeight: '600',
		cursor: 'pointer'
	},
	[`.${HEADER_CLASS} svg`]: {
		width: '1em',
		height: '1em',
		transform: 'rotate(90deg)',
		transition: 'transform 150ms ease'
	},
	[`.${HEADER_CLASS}[aria-expanded="false"] svg`]: { transform: 'rotate(0deg)' },
	[`.${HEADER_CLASS} span`]: { fontWeight: '400' },
	[`.${HEADER_CLASS}[aria-expanded="true"] span`]: { display: 'none' },
	[`.${PANEL_CLASS} dl`]: {
		display: 'grid',
		gridTemplateColumns: 'minmax(6em, max-content) 1fr',
		columnGap: '1em',
		rowGap: '0.2em',
		margin: '0.4em 0 0.1em'
	},
	[`.${PANEL_CLASS} dl > div`]: { display: 'contents' },
	[`.${PANEL_CLASS} dt`]: { color: MUTED },
	[`.${PANEL_CLASS} dd`]: {
		margin: '0',
		display: 'flex',
		flexWrap: 'wrap',
		gap: '0.3em',
		overflowWrap: 'anywhere'
	},
	[`.${CHIP_CLASS}`]: {
		padding: '0 0.45em',
		borderRadius: '999px',
		border: `1px solid ${BORDER}`,
		backgroundColor: 'var(--sd-properties-chip-bg, #fff)'
	},
	// Raw: the YAML as a tinted block, so it still reads as the note's header.
	[`.${LINE_CLASS}`]: {
		backgroundColor: BACKGROUND,
		fontFamily: MONO_FONT,
		fontSize: '0.9em',
		paddingInline: 'calc(6px + 0.75em)'
	},
	[`.${FIRST_CLASS}`]: { borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS },
	[`.${LAST_CLASS}`]: { borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS },
	[`.${FENCE_CLASS}`]: { color: MUTED },
	[`.${KEY_CLASS}`]: { color: MUTED },
	'@media (prefers-reduced-motion: reduce)': {
		[`.${HEADER_CLASS} svg`]: { transition: 'none' }
	}
});

/**
 * YAML front matter at the top of a note shows as a properties panel (folding to one line);
 * clicking a property, or moving the cursor in, shows the raw YAML. The YAML is never rewritten.
 */
export const frontMatter = [
	frontMatterState,
	blockPreviews.of((state) => {
		const block = frontMatterBlock(state);
		return block ? [{ from: block.from, to: block.to }] : [];
	}),
	frontMatterTheme
];
