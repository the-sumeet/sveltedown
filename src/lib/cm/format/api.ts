import type { StateCommand } from '@codemirror/state';
import {
	insertCallout,
	insertMathBlock,
	insertRule,
	insertTable,
	setHeading,
	toggleBulletList,
	toggleCodeBlock,
	toggleOrderedList,
	toggleQuote,
	toggleTaskList
} from './blocks.js';
import {
	insertLink,
	toggleBold,
	toggleCode,
	toggleHighlight,
	toggleItalic,
	toggleStrikethrough
} from './commands.js';

/** What `format()` can do, as a toolbar would offer it. */
export const FORMAT_COMMANDS = {
	bold: toggleBold,
	italic: toggleItalic,
	strikethrough: toggleStrikethrough,
	highlight: toggleHighlight,
	code: toggleCode,
	link: insertLink,
	paragraph: setHeading(0),
	heading1: setHeading(1),
	heading2: setHeading(2),
	heading3: setHeading(3),
	heading4: setHeading(4),
	heading5: setHeading(5),
	heading6: setHeading(6),
	bulletList: toggleBulletList,
	orderedList: toggleOrderedList,
	taskList: toggleTaskList,
	quote: toggleQuote,
	codeBlock: toggleCodeBlock,
	table: insertTable,
	mathBlock: insertMathBlock,
	callout: insertCallout,
	rule: insertRule
} satisfies Record<string, StateCommand>;

export type FormatCommand = keyof typeof FORMAT_COMMANDS;
