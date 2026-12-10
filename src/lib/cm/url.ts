/**
 * The URL's scheme, lower-cased, or null for a relative URL. Browsers ignore whitespace and
 * control characters inside a scheme, so those are stripped before reading it.
 */
export function urlScheme(url: string): string | null {
	// eslint-disable-next-line no-control-regex
	const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.replace(/[\u0000- ]/g, ''))?.[1];
	return scheme ? scheme.toLowerCase() : null;
}
