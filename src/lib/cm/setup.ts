import type { Extension } from '@codemirror/state';
import { drawSelection, dropCursor, EditorView, keymap } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { markdown, markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown';
import { baseTheme } from './theme.js';

/**
 * The built-in extensions every editor gets: Markdown (with GFM), history,
 * keymaps and the base theme. Line numbers and gutters are left out on purpose.
 */
export function createExtensions(): Extension[] {
	return [
		history(),
		drawSelection(),
		dropCursor(),
		EditorView.lineWrapping,
		markdown({ base: markdownLanguage }),
		syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
		keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
		baseTheme
	];
}
