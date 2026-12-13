const REVEAL_DURATION = '120ms';

type Style = Record<string, string>;

/**
 * Theme rules that fade `selector` in when it is added to the DOM, unless motion is reduced.
 * Pass the selector's other styles as `style`: a theme object holds one rule per selector, so
 * a separate rule for the same selector next to these would replace the fade-in or be
 * replaced by it.
 */
export function fadeInOnMount(selector: string, style: Style = {}) {
	return {
		'@keyframes cm-sd-fade-in': { from: { opacity: '0' } },
		[selector]: { ...style, animation: `cm-sd-fade-in ${REVEAL_DURATION} ease-out` },
		'@media (prefers-reduced-motion: reduce)': { [selector]: { animation: 'none' } }
	};
}
