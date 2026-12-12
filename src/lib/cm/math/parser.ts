import { tags } from '@lezer/highlight';
import type { BlockContext, Line, MarkdownConfig } from '@lezer/markdown';

const DOLLAR = 36; // $
const BACKSLASH = 92; // \
const NEWLINE = 10;
const isSpace = (ch: number) => ch === 32 || ch === 9 || ch === 10 || ch === -1;
const isDigit = (ch: number) => ch >= 48 && ch <= 57;

/** A top-level line starting a `$$` block (up to 3 spaces in, as fences allow). */
const opensBlock = (cx: BlockContext, line: Line) =>
	cx.parentType().name === 'Document' &&
	line.indent < 4 &&
	line.text.slice(line.pos).startsWith('$$');

/**
 * Math, as GitHub, Obsidian and Typora write it: `$…$` inline and `$$…$$` display blocks.
 * Inline dollars follow GitHub's and Pandoc's rules so prices aren't math: the opening `$` is
 * followed by a non-space, the closing one follows a non-space and isn't followed by a digit
 * (`$5 and $10` is text). Nothing inside math is read as Markdown. `$$` blocks run to their
 * closing `$$` (or the end, like an unclosed code fence) and are only parsed at the top level.
 */
export const MathSyntax: MarkdownConfig = {
	defineNodes: [
		{ name: 'InlineMath', style: tags.special(tags.content) },
		{ name: 'InlineMathMark', style: tags.processingInstruction },
		{ name: 'BlockMath', block: true },
		{ name: 'BlockMathMark', style: tags.processingInstruction }
	],
	parseInline: [
		{
			name: 'InlineMath',
			before: 'Emphasis',
			parse(cx, next, pos) {
				if (next !== DOLLAR || cx.char(pos - 1) === DOLLAR) return -1;
				// `$$…$$` inside a paragraph is one formula, with two-dollar marks.
				const width = cx.char(pos + 1) === DOLLAR ? 2 : 1;
				const start = pos + width;
				if (isSpace(cx.char(start)) || cx.char(start) === DOLLAR) return -1;
				for (let i = start; i < cx.end; i++) {
					const ch = cx.char(i);
					// Inline math stays on one line, as in GitHub and Obsidian.
					if (ch === NEWLINE) return -1;
					if (ch === BACKSLASH) {
						i++;
						continue;
					}
					if (ch !== DOLLAR) continue;
					const isClose =
						width === 2
							? cx.char(i + 1) === DOLLAR && cx.char(i + 2) !== DOLLAR
							: cx.char(i + 1) !== DOLLAR && !isDigit(cx.char(i + 1));
					if (!isClose || isSpace(cx.char(i - 1))) {
						if (width === 2 && cx.char(i + 1) === DOLLAR) i++;
						continue;
					}
					return cx.addElement(
						cx.elt('InlineMath', pos, i + width, [
							cx.elt('InlineMathMark', pos, start),
							cx.elt('InlineMathMark', i, i + width)
						])
					);
				}
				return -1;
			}
		}
	],
	parseBlock: [
		{
			name: 'BlockMath',
			before: 'FencedCode',
			parse(cx, line) {
				if (!opensBlock(cx, line)) return false;
				const from = cx.lineStart + line.pos;
				const marks = [cx.elt('BlockMathMark', from, from + 2)];
				const rest = line.text.slice(line.pos + 2);
				// `$$ … $$` on one line.
				const sameLine = /^(.*\S.*?)\$\$[ \t]*$/.exec(rest);
				if (sameLine && sameLine[1].trim()) {
					const close = cx.lineStart + line.pos + 2 + sameLine[1].length;
					marks.push(cx.elt('BlockMathMark', close, close + 2));
					cx.addElement(cx.elt('BlockMath', from, close + 2, marks));
					cx.nextLine();
					return true;
				}
				let end = cx.lineStart + line.text.length;
				while (cx.nextLine()) {
					end = cx.lineStart + line.text.length;
					const text = line.text.trimEnd();
					if (text.endsWith('$$')) {
						const close = cx.lineStart + text.length - 2;
						marks.push(cx.elt('BlockMathMark', close, close + 2));
						cx.nextLine();
						break;
					}
				}
				cx.addElement(cx.elt('BlockMath', from, end, marks));
				return true;
			},
			// A `$$` line starts a block even right after a paragraph, as in Obsidian.
			endLeaf: (cx, line) => opensBlock(cx, line)
		}
	]
};
