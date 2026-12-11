import type { Extension } from '@codemirror/state';
import { drawSelection, dropCursor, EditorView, keymap } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting } from '@codemirror/language';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { blockNavigation } from './blocks.js';
import { markdownHighlightStyle } from './highlight.js';
import { links } from './links/index.js';
import { WikiLink } from './links/wikiLink.js';
import { lists } from './lists/index.js';
import { livePreview } from './livePreview.js';
import { tables } from './tables/index.js';
import { baseTheme } from './theme.js';

/**
 * The built-in extensions every editor gets: Markdown (with GFM) with live preview and
 * rendered tables, history, keymaps and the base theme. Line numbers and gutters are left out on purpose.
 */
export function createExtensions(): Extension[] {
	return [
		history(),
		drawSelection(),
		dropCursor(),
		EditorView.lineWrapping,
		markdown({ base: markdownLanguage, extensions: [WikiLink] }),
		syntaxHighlighting(markdownHighlightStyle),
		livePreview,
		links,
		tables,
		lists,
		blockNavigation,
		// markdown() adds lang-markdown's own keymap (list and quote continuation on Enter).
		keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
		baseTheme
	];
}
