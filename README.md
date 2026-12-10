# sveltedown

A seamless live-preview Markdown editor for Svelte 5, built on CodeMirror 6.

> **Work in progress.** Version 3 is a rewrite from scratch. The Lexical-based 2.x editor lives in the git history.

## Usage

```svelte
<script lang="ts">
	import { MarkdownEditor } from '@the-sumeet/sveltedown';

	let value = $state('# Hello');
</script>

<MarkdownEditor bind:value placeholder="Start writing…" />
```

### Props

| Prop          | Type                      | Description                                             |
| ------------- | ------------------------- | ------------------------------------------------------- |
| `value`       | `string` (bindable)       | The Markdown source.                                    |
| `placeholder` | `string`                  | Shown while the document is empty.                      |
| `readonly`    | `boolean`                 | Prevents edits.                                         |
| `class`       | `string`                  | Class on the wrapper element.                           |
| `onchange`    | `(value: string) => void` | Called after each user edit (not for external updates). |
| `extensions`  | `Extension[]`             | Extra CodeMirror extensions.                            |

## Development

```sh
npm install
npm run dev        # playground at src/routes
npm run test:unit  # vitest (node + browser)
npm run check
```

## License

MIT
