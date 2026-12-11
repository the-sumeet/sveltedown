import { LanguageDescription } from '@codemirror/language';
import { languages } from '@codemirror/language-data';

/**
 * Markdown is left out: nested in the note's own tree, a ```md block's lists, tasks and links
 * would be found (and rendered, toggled, opened) as if they were the note's.
 */
const CODE_LANGUAGES = languages.filter((language) => language.name !== 'Markdown');

/** Names that mean "no language". `text` is also a LaTeX file extension. */
const PLAIN_TEXT = /^(text|plain|plaintext|txt|none)$/i;

/**
 * The language for a code block's info string: its first word, matched exactly against
 * language names, aliases and file extensions. lang-markdown's default match is fuzzy and finds aliases inside
 * longer words, so ```text would be highlighted as LaTeX (`tex`).
 */
export function codeLanguage(info: string): LanguageDescription | null {
	const [name] = info.trim().split(/\s/);
	if (!name || PLAIN_TEXT.test(name)) return null;
	return (
		LanguageDescription.matchLanguageName(CODE_LANGUAGES, name, false) ??
		// File extensions are common names too: py, rs, rb, yml.
		LanguageDescription.matchFilename(CODE_LANGUAGES, `code.${name.toLowerCase()}`)
	);
}
