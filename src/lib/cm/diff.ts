/** The one change turning `from` into `to`: everything between their common start and end. */
export function minimalChange(
	from: string,
	to: string
): { from: number; to: number; insert: string } {
	let start = 0;
	const shortest = Math.min(from.length, to.length);
	while (start < shortest && from.charCodeAt(start) === to.charCodeAt(start)) start++;
	let end = 0;
	while (
		end < shortest - start &&
		from.charCodeAt(from.length - 1 - end) === to.charCodeAt(to.length - 1 - end)
	) {
		end++;
	}
	return { from: start, to: from.length - end, insert: to.slice(start, to.length - end) };
}
