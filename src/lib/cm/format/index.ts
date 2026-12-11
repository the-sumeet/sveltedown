import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import {
	insertLink,
	toggleBold,
	toggleCode,
	toggleHighlight,
	toggleItalic,
	toggleStrikethrough
} from './commands.js';

/**
 * Formatting shortcuts, as in Obsidian, Notion and Bear: ⌘B bold, ⌘I italic, ⌘⇧X strikethrough,
 * ⌘E inline code, ⌘⇧H highlight, ⌘K link (Ctrl on Windows and Linux). Ahead of CodeMirror's defaults, where
 * ⌘I selects the enclosing syntax.
 */
export const formatting = Prec.high(
	keymap.of([
		{ key: 'Mod-b', run: toggleBold },
		{ key: 'Mod-i', run: toggleItalic },
		{ key: 'Mod-Shift-x', run: toggleStrikethrough },
		{ key: 'Mod-e', run: toggleCode },
		{ key: 'Mod-Shift-h', run: toggleHighlight },
		{ key: 'Mod-k', run: insertLink }
	])
);

export {
	insertLink,
	toggleBold,
	toggleCode,
	toggleHighlight,
	toggleItalic,
	toggleStrikethrough
} from './commands.js';
