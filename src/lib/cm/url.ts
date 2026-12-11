/** A link or image destination as Markdown: in angle brackets if it has spaces or parentheses. */
export const markdownDestination = (url: string) => (/[\s()]/.test(url) ? `<${url}>` : url);

/**
 * The URL's scheme, lower-cased, or null for a relative URL. Browsers ignore whitespace and
 * control characters inside a scheme, so those are stripped before reading it.
 */
export function urlScheme(url: string): string | null {
	// eslint-disable-next-line no-control-regex
	const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.replace(/[\u0000- ]/g, ''))?.[1];
	return scheme ? scheme.toLowerCase() : null;
}

export const unwrapAngles = (url: string) =>
	url.startsWith('<') && url.endsWith('>') ? url.slice(1, -1) : url;

const NAMED_ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};
const MAX_CODE_POINT = 0x10ffff;

function decodeEntity(match: string, body: string): string {
	if (!body.startsWith('#')) return NAMED_ENTITIES[body] ?? match;
	const isHex = body[1] === 'x' || body[1] === 'X';
	const code = parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
	return code > 0 && code <= MAX_CODE_POINT ? String.fromCodePoint(code) : match;
}

/**
 * Markdown text as it reads: backslash escapes and entity references decoded (the common
 * named entities and all numeric ones). An escaped `\&` stays literal.
 */
export function decodeMarkdownText(text: string): string {
	return text.replace(
		/\\([!-/:-@[-`{-~])|&(#\d{1,7}|#[xX][\da-fA-F]{1,6}|[a-zA-Z]+);/g,
		(match, escaped: string | undefined, entity: string | undefined) =>
			escaped ?? decodeEntity(match, entity ?? '')
	);
}

/** A link or image destination as written, decoded to the URL it stands for. */
export const decodeDestination = (raw: string) => decodeMarkdownText(unwrapAngles(raw));

const SAFE_SCHEMES = new Set(['http', 'https', 'mailto']);

/** The URL if it is safe to put in an `href` or open: relative, or http(s) or mailto. */
export function safeHref(url: string): string | null {
	const scheme = urlScheme(url);
	return !scheme || SAFE_SCHEMES.has(scheme) ? url : null;
}
