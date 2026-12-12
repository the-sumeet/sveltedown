import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// adapter-auto only supports some environments, see https://svelte.dev/docs/kit/adapter-auto for a list.
			// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
			// See https://svelte.dev/docs/kit/adapters for more information about adapters.
			adapter: adapter()
		})
	],
	// One React for Excalidraw (the drawing editor), or its hooks break.
	resolve: { dedupe: ['react', 'react-dom'] },
	// Pre-bundle up front so browser tests are not reloaded mid-run when Vite discovers them.
	optimizeDeps: {
		include: [
			'mermaid',
			'katex',
			'react',
			'react-dom/client',
			'@excalidraw/excalidraw',
			'@codemirror/language-data',
			'@codemirror/lang-javascript',
			'@codemirror/lang-python',
			'@codemirror/commands',
			'@codemirror/lang-markdown',
			'@codemirror/language',
			'@codemirror/state',
			'@codemirror/view'
		]
	},
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }],
						// One file at a time: these tests click and type, and under the load of parallel
						// files (Mermaid, lazily loaded languages) keystrokes and polls start to time out.
						fileParallelism: false
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			},

			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
