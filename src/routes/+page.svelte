<script lang="ts">
	import { MarkdownEditor, fileToDataUrl } from '#lib';
	import 'katex/dist/katex.min.css';

	const PICTURE =
		"data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='480'%20height='160'%3E%3Cdefs%3E%3ClinearGradient%20id='g'%3E%3Cstop%20offset='0'%20stop-color='%236366f1'/%3E%3Cstop%20offset='1'%20stop-color='%2306b6d4'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width='480'%20height='160'%20rx='12'%20fill='url(%23g)'/%3E%3C/svg%3E";

	const SAMPLE = `---
title: The sveltedown playground
tags:
  - markdown
  - svelte
status: draft
---
# Heading 1
## Heading 2
### Heading 3
#### Heading 4
##### Heading 5
###### Heading 6

A **live-preview** Markdown editor built on *CodeMirror 6*. Text can be __bold__, _italic_,
***both*** or ~~struck through~~. Move the cursor onto an element to reveal its syntax.

# Closing marks are hidden too ##

| Element | Status | Syntax |
| :-- | :-: | --: |
| **Headings** | done | \`#\` to \`######\` |
| *Emphasis* | done | \`**\` \`*\` \`~~\` |
| Tables | new | [GFM](https://github.github.com/gfm/#tables-extension-) |

Click a cell to edit the table. Tab, Shift-Tab and Enter move between cells.

Links show as their text: [CodeMirror](https://codemirror.net "Editor toolkit"), a [reference link][gfm],
an autolink <https://svelte.dev>, a bare URL https://example.com and a wiki link to [[Another note|another note]].
Click one to edit it; ⌘/Ctrl-click to open it. Select text and paste a URL to link it.

[gfm]: https://github.github.com/gfm/

- Lists hang at their text, so a long item that wraps onto a second row lines up under its first word instead of under the bullet.
  - Nested items get their own bullet and an indentation guide
    - Tab and Shift-Tab move an item with its children
- Enter continues a list; Enter on an empty item ends it

1. Ordered lists keep their numbers
2. Like this

- [x] Tasks show as checkboxes
- [ ] Click one to toggle it, or press ⌘/Ctrl-Enter on its line

![A gradient](${PICTURE} "Images render after their source")

Paste or drop an image to embed it, or size one Obsidian-style: ![small|120](${PICTURE})

Inline \`code\` hides its backticks. Code blocks are highlighted, with a copy button on hover:

\`\`\`ts
function greet(name: string): string {
  // Languages load the first time a note uses them
  return \`Hello, \${name}!\`;
}
\`\`\`

\`\`\`python
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
\`\`\`

\`\`\`
A block without a language stays plain.
\`\`\`

Type three backticks and a language, then Enter, to start a new block.

Rules split sections:

---

Math renders with KaTeX: Euler's identity $e^{i\\pi} + 1 = 0$ sits inline, and display math gets its own block. Prices like $5 and $10 stay text.

$$
\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
$$

\`\`\`math
\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}
\`\`\`

Highlight what matters with ==double equals==, and tag notes with #ideas or #project/dotmd (⌘-click a tag).

Escapes and entities show as text: \\*not italic\\*, Tom &amp; Jerry &copy; 2026. Select a word and press ⌘B, ⌘I, ⌘⇧X, ⌘⇧H, ⌘E or ⌘K.

> Quotes get a bar per level. Click a line to see its \`>\` marks; nothing moves.
>
> > Nested quotes stack their bars.

> [!NOTE]
> GitHub alerts and Obsidian callouts render as boxes.

> [!TIP]
> Helpful advice for doing things better.

> [!IMPORTANT]
> Key information users need to know.

> [!WARNING]
> Urgent info that needs immediate attention.

> [!CAUTION]
> Advises about risks or negative outcomes.

> [!example] A custom title
> Obsidian's types work too, with a title of your own.

> [!faq]- Why is this one folded?
> \`[!faq]-\` starts folded and \`[!faq]+\` open. The chevron toggles it without changing the note.

Mermaid diagrams render in place. Click one to edit it with a live preview:

\`\`\`mermaid
flowchart LR
  Write[Write Markdown] --> Preview{Looks right?}
  Preview -- yes --> Done[Ship it]
  Preview -- no --> Write
\`\`\`

\`\`\`mermaid
sequenceDiagram
  participant You
  participant Editor
  You->>Editor: type
  Editor-->>You: live preview
\`\`\`

Drawings are SVG images with the Excalidraw scene inside. Hover one and click Edit, or press New drawing:

![A sketch](/sample.excalidraw.svg)
`;

	let value = $state(SAMPLE);
	let readonly = $state(false);
	let changes = $state(0);
	let opened = $state('');
	let editor = $state<ReturnType<typeof MarkdownEditor>>();
	let lastSaved = $state('');

	// Excalidraw's fonts from the package (served by Vite in dev), not its CDN.
	if (typeof window !== 'undefined') {
		Object.assign(window, {
			EXCALIDRAW_ASSET_PATH: '/node_modules/@excalidraw/excalidraw/dist/prod/'
		});
	}

	/** Drawings saved in this session, kept in memory in place of files. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read on demand, never rendered
	const savedDrawings = new Map<string, string>();
	const saveDrawing = async (src: string, svg: string) => {
		savedDrawings.set(src, svg);
		lastSaved = `${src} (${(svg.length / 1024).toFixed(1)} kB)`;
	};
	const resolveImageUrl = (src: string) => {
		const svg = savedDrawings.get(src);
		return svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : src;
	};
</script>

<main>
	<div class="toolbar">
		<label><input type="checkbox" bind:checked={readonly} /> Readonly</label>
		<button onclick={() => (value = SAMPLE)}>Reset (external update)</button>
		<button onclick={() => (value = '')}>Clear</button>
		<span>User edits: {changes}</span>
		<button onclick={() => editor?.insertDrawing()}>New drawing</button>
		<span>Opened: {opened || '–'}</span>
		<span>Saved: {lastSaved || '–'}</span>
	</div>

	<div class="panes">
		<MarkdownEditor
			bind:this={editor}
			bind:value
			{readonly}
			placeholder="Start writing…"
			class="editor"
			onchange={() => changes++}
			uploadImage={fileToDataUrl}
			openLink={(target, kind) => (opened = `${kind}: ${target}`)}
			openTag={(tag) => (opened = `tag: ${tag}`)}
			loadMermaid={() => import('mermaid')}
			loadKatex={() => import('katex')}
			{resolveImageUrl}
			loadDrawingEditor={() => import('#lib/drawings/index.js')}
			{saveDrawing}
		/>
		<pre>{value}</pre>
	</div>
</main>

<style>
	main {
		max-width: 72rem;
		margin: 2rem auto;
		padding: 0 1rem;
		font-family: system-ui, sans-serif;
	}
	.toolbar {
		display: flex;
		gap: 1rem;
		align-items: center;
		margin-bottom: 1rem;
	}
	.panes {
		display: grid;
		/* minmax(0, …): a long unbreakable line (a data URL) must not widen a column. */
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 1rem;
	}
	.panes :global(.editor),
	pre {
		min-height: 24rem;
		padding: 0 1rem;
		border: 1px solid #ddd;
		border-radius: 6px;
	}
	pre {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		background: #fafafa;
	}
</style>
