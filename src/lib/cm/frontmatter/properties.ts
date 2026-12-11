/** A row of the properties panel: a top-level YAML key and its value(s), read loosely. */
export interface Property {
	/** Empty for a line that isn't `key: value` (shown as it is). */
	key: string;
	/** One value, a list's items, or none. */
	values: string[];
	/** Where the property's line starts in the document. */
	offset: number;
}

/** `key: value` at the top level; never a list item (`- a: b`). */
const KEY_LINE = /^(?!-[ \t])([^\s#:][^:]*?):(?:[ \t]+(.*?))?[ \t]*$/;
/** `- item`, indented or not (PyYAML writes lists unindented under their key). */
const LIST_ITEM = /^[ \t]*-[ \t]+(.*?)[ \t]*$/;
const INDENTED = /^[ \t]+(.*?)[ \t]*$/;
const BLOCK_SCALAR = /^[|>][+-]?$/;

const unquote = (value: string) => value.replace(/^(['"])(.*)\1$/, '$2');

/** `[a, 'b c']` -> `a`, `b c`; anything else is one value. */
function valuesOf(value: string): string[] {
	if (!value) return [];
	const flow = /^\[(.*)\]$/.exec(value);
	if (!flow) return [unquote(value)];
	return flow[1]
		.split(',')
		.map((item) => unquote(item.trim()))
		.filter(Boolean);
}

/**
 * Reads YAML front matter just well enough to show it: top-level `key: value` lines, lists
 * (block and `[flow]` style), and multi-line values joined into one. It never rewrites the
 * YAML; apps that need its real values should parse it with a YAML library.
 */
export function parseProperties(yaml: string, offset: number): Property[] {
	const properties: Property[] = [];
	let current: Property | null = null;
	let isBlockScalar = false;
	let lineStart = offset;
	for (const rawLine of yaml.split('\n')) {
		const line = rawLine.replace(/\r$/, '');
		const at = lineStart;
		lineStart += rawLine.length + 1;
		if (!line.trim() || line.trimStart().startsWith('#')) continue;

		const keyLine = KEY_LINE.exec(line);
		if (keyLine) {
			const value = keyLine[2] ?? '';
			isBlockScalar = BLOCK_SCALAR.test(value);
			current = {
				key: keyLine[1].trim(),
				values: isBlockScalar ? [] : valuesOf(value),
				offset: at
			};
			properties.push(current);
			continue;
		}
		const item = LIST_ITEM.exec(line);
		const indented = INDENTED.exec(line);
		if (current && item && !isBlockScalar) {
			current.values.push(unquote(item[1]));
		} else if (current && indented) {
			// A multi-line or nested value (or list item): joined onto the last one.
			const last = current.values.length - 1;
			if (last < 0) current.values.push(indented[1]);
			else current.values[last] = `${current.values[last]} ${indented[1]}`;
		} else {
			current = null;
			properties.push({ key: '', values: [line.trim()], offset: at });
		}
	}
	return properties;
}
