import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { drawSelection, dropCursor, EditorView, keymap } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting } from '@codemirror/language';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { blockNavigation } from './blocks.js';
import { codeBlocks } from './code/index.js';
import { codeLanguage } from './code/languages.js';
import { formatting } from './format/index.js';
import { frontMatter } from './frontmatter/index.js';
import { FrontMatter } from './frontmatter/parser.js';
import { frontMatterEnd } from './frontmatter/range.js';
import { codeHighlightStyle, markdownHighlightStyle } from './highlight.js';
import { links } from './links/index.js';
import { Highlight } from './highlights.js';
import { MathSyntax } from './math/parser.js';
import { WikiLink } from './links/wikiLink.js';
import { Hashtag } from './tags/hashtag.js';
import { tags } from './tags/index.js';
import { lists } from './lists/index.js';
import { livePreview } from './livePreview.js';
import { quotes } from './quotes/index.js';
import { tables } from './tables/index.js';
import { baseTheme } from './theme.js';

/** Markdown with GFM, our syntax extensions, and code block languages loaded on demand. */
const markdownSupport = () =>
	markdown({
		base: markdownLanguage,
		codeLanguages: codeLanguage,
		extensions: [FrontMatter, MathSyntax, WikiLink, Highlight, Hashtag]
	});

/**
 * Whether the top of the note is front matter depends on a closing `---` that can be anywhere
 * below, but the incremental parser only reparses near an edit. So when an edit changes where
 * (or whether) front matter ends, the note is parsed afresh. That's rare; most edits skip it.
 */
function reparseOnFrontMatterChange(language: Compartment): Extension {
	return EditorState.transactionExtender.of((tr) => {
		if (!tr.docChanged) return null;
		const before = frontMatterEnd(tr.startState.doc);
		const after = frontMatterEnd(tr.newDoc);
		const isSame = before === -1 ? after === -1 : after === tr.changes.mapPos(before, 1);
		return isSame ? null : { effects: language.reconfigure(markdownSupport()) };
	});
}

/**
 * The built-in extensions every editor gets: Markdown (with GFM) with live preview, rendered
 * tables, quotes and callouts, highlighted code blocks, history, keymaps and the base theme. Line numbers and gutters are left out on purpose.
 */
export function createExtensions(): Extension[] {
	const language = new Compartment();
	return [
		history(),
		drawSelection(),
		dropCursor(),
		EditorView.lineWrapping,
		// Code block languages load on demand, the first time a note uses one.
		language.of(markdownSupport()),
		reparseOnFrontMatterChange(language),
		syntaxHighlighting(markdownHighlightStyle),
		syntaxHighlighting(codeHighlightStyle),
		livePreview,
		links,
		tags,
		frontMatter,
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
