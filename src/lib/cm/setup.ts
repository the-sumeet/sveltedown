import type { Extension } from '@codemirror/state';
import { drawSelection, dropCursor, EditorView, keymap } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting } from '@codemirror/language';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { blockNavigation } from './blocks.js';
import { codeBlocks } from './code/index.js';
import { codeLanguage } from './code/languages.js';
import { formatting } from './format/index.js';
import { codeHighlightStyle, markdownHighlightStyle } from './highlight.js';
import { links } from './links/index.js';
import { Highlight } from './highlights.js';
import { WikiLink } from './links/wikiLink.js';
import { Hashtag } from './tags/hashtag.js';
import { tags } from './tags/index.js';
import { lists } from './lists/index.js';
import { livePreview } from './livePreview.js';
import { quotes } from './quotes/index.js';
import { tables } from './tables/index.js';
import { baseTheme } from './theme.js';

/**
 * The built-in extensions every editor gets: Markdown (with GFM) with live preview, rendered
 * tables, quotes and callouts, highlighted code blocks, history, keymaps and the base theme. Line numbers and gutters are left out on purpose.
 */
export function createExtensions(): Extension[] {
	return [
		history(),
		drawSelection(),
		dropCursor(),
		EditorView.lineWrapping,
		// Code block languages load on demand, the first time a note uses one.
		markdown({
			base: markdownLanguage,
			codeLanguages: codeLanguage,
			extensions: [WikiLink, Highlight, Hashtag]
		}),
		syntaxHighlighting(markdownHighlightStyle),
		syntaxHighlighting(codeHighlightStyle),
		livePreview,
		links,
		tags,
		tables,
		lists,
		quotes,
		codeBlocks,
		blockNavigation,
		formatting,
		// markdown() adds lang-markdown's own keymap (list and quote continuation on Enter).
		keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
		baseTheme
	];
}
