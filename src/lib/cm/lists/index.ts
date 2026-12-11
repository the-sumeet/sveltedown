import { Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { exitList, indentListItem, outdentListItem, toggleTask, toggleTasks } from './commands.js';
import {
	CONTINUATION_CLASS,
	DONE_CLASS,
	LINE_CLASS,
	listPreview,
	NUMBER_CLASS
} from './decorations.js';
import { BULLET_CLASS, CHECKBOX_CLASS, MARKER_CLASS, type TaskToggle } from './widgets.js';

const INDENT = 'var(--sd-list-indent, 1.5em)';
const MARKER = 'var(--sd-list-marker-width, 1.5em)';
const GUIDE = 'var(--sd-list-guide, #e5e7eb)';
/** CodeMirror's default left padding of a line, kept so the caret isn't clipped. */
const LINE_PADDING = '6px';
const DEPTH = 'var(--sd-list-depth)';

/** One 1px guide per level, centred under the parent's bullet. */
const guides = `repeating-linear-gradient(to right, transparent 0 calc(${INDENT} / 2 - 0.5px), ${GUIDE} calc(${INDENT} / 2 - 0.5px) calc(${INDENT} / 2 + 0.5px), transparent calc(${INDENT} / 2 + 0.5px) ${INDENT})`;

const listsTheme = EditorView.theme({
	// A hanging indent: wrapped rows line up with the item's text, not its marker.
	[`.${LINE_CLASS}`]: {
		paddingLeft: `calc(${LINE_PADDING} + ${DEPTH} * ${INDENT} + ${MARKER})`,
		textIndent: `calc(-1 * ${MARKER})`,
		backgroundImage: guides,
		backgroundSize: `calc(${DEPTH} * ${INDENT}) 100%`,
		backgroundRepeat: 'no-repeat',
		backgroundPosition: `${LINE_PADDING} 0`
	},
	[`.${CONTINUATION_CLASS}`]: { textIndent: '0' },
	// text-indent is inherited, and inline blocks would apply it again.
	[`.${LINE_CLASS} *`]: { textIndent: '0' },
	[`.${MARKER_CLASS}`]: { display: 'inline-block', minWidth: MARKER },
	[`.${BULLET_CLASS}`]: { textAlign: 'center', color: 'var(--sd-mark-color, #9ca3af)' },
	[`.${NUMBER_CLASS}, .${NUMBER_CLASS} *`]: { color: 'inherit' },
	[`.${CHECKBOX_CLASS}`]: { textAlign: 'center' },
	[`.${CHECKBOX_CLASS} input`]: {
		margin: '0 0.25em 0 0',
		cursor: 'pointer',
		verticalAlign: 'middle'
	},
	[`.${MARKER_CLASS}.${CHECKBOX_CLASS} input`]: { margin: '0' },
	[`.${DONE_CLASS}`]: {
		textDecoration: 'line-through',
		color: 'var(--sd-mark-color, #9ca3af)'
	}
});

const toggleFromCheckbox: TaskToggle = (view, pos) => {
	const spec = toggleTask(view.state, pos);
	if (spec) view.dispatch(spec);
};

/**
 * Lists hang at their text, with indentation guides; bullets show as glyphs and tasks as
 * checkboxes that toggle on click. Tab / Shift-Tab nest and un-nest an item with its
 * children; Mod-Enter toggles tasks. Enter on an empty last item ends the list with a blank
 * line; other Enter and Backspace behaviour comes from lang-markdown.
 */
export const lists = [
	listPreview(toggleFromCheckbox),
	// Ahead of lang-markdown's Enter; each command only acts in its narrow case.
	Prec.highest(
		keymap.of([
			{ key: 'Tab', run: indentListItem, shift: outdentListItem },
			{ key: 'Enter', run: exitList },
			{ key: 'Mod-Enter', run: toggleTasks }
		])
	),
	listsTheme
];
