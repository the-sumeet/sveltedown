const REVEAL_DURATION = '120ms';

/** Theme rules that fade `selector` in when it is added to the DOM, unless motion is reduced. */
export function fadeInOnMount(selector: string) {
	return {
		'@keyframes cm-sd-fade-in': { from: { opacity: '0' } },
		[selector]: { animation: `cm-sd-fade-in ${REVEAL_DURATION} ease-out` },
		'@media (prefers-reduced-motion: reduce)': { [selector]: { animation: 'none' } }
	};
}
