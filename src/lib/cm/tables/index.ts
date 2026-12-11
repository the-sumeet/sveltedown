import { Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { editorFocus } from '../focus.js';
import { fadeInOnMount } from '../motion.js';
import { LINK_COLOR, MONO_FONT } from '../theme.js';
import { blockPreviews } from '../blocks.js';
import { nextCell, nextRow, previousCell, topLevelTables } from './commands.js';
import { tableDecorations } from './decorations.js';

const tablesTheme = EditorView.theme({
	'.cm-sd-table': { overflowX: 'auto', paddingBlock: '0.25em' },
	...fadeInOnMount('.cm-sd-table'),
	'.cm-sd-table table': { borderCollapse: 'collapse' },
	'.cm-sd-table th, .cm-sd-table td': {
		border: '1px solid var(--sd-table-border, #e5e7eb)',
		padding: '0.35em 0.75em',
		cursor: 'text'
	},
	'.cm-sd-table th': { backgroundColor: 'var(--sd-table-header-bg, #f9fafb)' },
	'.cm-sd-table code': { fontFamily: MONO_FONT },
	'.cm-sd-table a': { color: LINK_COLOR }
});

/**
 * GFM tables render as a grid until the cursor enters them, then show as raw Markdown.
 * In a raw table, Tab / Shift-Tab / Enter move between cells (adding a row past the end). The
 * up and down arrows enter a rendered table (see `blockNavigation`).
 */
export const tables = [
	editorFocus,
	tableDecorations,
	Prec.high(
		keymap.of([
			{ key: 'Tab', run: nextCell, shift: previousCell },
			{ key: 'Enter', run: nextRow }
		])
	),
	blockPreviews.of(topLevelTables),
	tablesTheme
];
