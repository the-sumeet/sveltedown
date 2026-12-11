/**
 * Callout kinds: GitHub's five alerts (NOTE, TIP, IMPORTANT, WARNING, CAUTION) keep
 * GitHub's meaning and colours; the rest are Obsidian's types. Types are matched
 * case-insensitively, by name or alias; anything else is a note, as in Obsidian.
 */
export const CALLOUT_KINDS = [
	'note',
	'tip',
	'important',
	'warning',
	'caution',
	'abstract',
	'info',
	'todo',
	'success',
	'question',
	'failure',
	'danger',
	'bug',
	'example',
	'quote'
] as const;

export type CalloutKind = (typeof CALLOUT_KINDS)[number];

const ALIASES: Readonly<Record<string, CalloutKind>> = {
	hint: 'tip',
	attention: 'warning',
	summary: 'abstract',
	tldr: 'abstract',
	check: 'success',
	done: 'success',
	help: 'question',
	faq: 'question',
	fail: 'failure',
	missing: 'failure',
	error: 'danger',
	cite: 'quote'
};

const isKind = (type: string): type is CalloutKind =>
	(CALLOUT_KINDS as readonly string[]).includes(type);

export function calloutKind(type: string): CalloutKind {
	const name = type.toLowerCase();
	return isKind(name) ? name : (ALIASES[name] ?? 'note');
}

/** The title a callout shows without a custom one: its type as written, title-cased. */
export function calloutLabel(type: string): string {
	return type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
}
