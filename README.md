# sveltedown

A seamless live-preview Markdown editor for Svelte 5, built on CodeMirror 6.

> **Work in progress.** Not published to npm yet.

## Usage

```svelte
<script lang="ts">
	import { MarkdownEditor } from '@the-sumeet/sveltedown';

	let value = $state('# Hello');
</script>

<MarkdownEditor bind:value placeholder="Start writing…" />
```

## Live preview

Syntax marks are hidden and the text is shown styled. Marks come back only for the element the cursor touches, and everything renders while the editor is unfocused. The document itself always stays plain Markdown.

| Element       | Syntax                                                                | Marks show when the cursor is |
| ------------- | --------------------------------------------------------------------- | ----------------------------- |
| Headings 1–6  | `# Title` … `###### Title`                                            | on the heading line           |
| Rules         | `---`, `***`, `___`                                                   | on the rule                   |
| Escapes       | `\*not italic\*`                                                      | in or next to the escape      |
| Entities      | `&amp;`, `&copy;`, `&#x41;`                                           | in or next to the entity      |
| Bold          | `**bold**`, `__bold__`                                                | in or next to the text        |
| Italic        | `*italic*`, `_italic_`                                                | in or next to the text        |
| Strikethrough | `~~gone~~`                                                            | in or next to the text        |
| Highlights    | `==marked==`                                                          | in or next to the text        |
| Tags          | `#tag`, `#nested/tag` (shown as a pill; ⌘/Ctrl-click calls `openTag`) | always shown                  |
| Links         | `[text](url)`, `[text][ref]`, `<url>`, `[[note]]`                     | in or next to the link        |
| Lists         | `- item`, `1. item`                                                   | on the marker                 |
| Tasks         | `- [ ] todo`, `- [x] done`                                            | on the checkbox               |
| Inline code   | `` `code` ``                                                          | in or next to the code        |
| Code blocks   | ` ```lang ` fences                                                    | in the block                  |
| Diagrams      | ` ```mermaid ` code block                                             | in the block (with a preview) |

Revealed marks fade in rather than pop. The caret glides between positions. All motion is turned off when the system asks for reduced motion.

### Formatting shortcuts

| Shortcut | Does                                                               |
| -------- | ------------------------------------------------------------------ |
| ⌘B       | Bold                                                               |
| ⌘I       | Italic                                                             |
| ⌘⇧X      | Strikethrough                                                      |
| ⌘⇧H      | Highlight                                                          |
| ⌘E       | Inline code                                                        |
| ⌘K       | Link: `[text](…)` for selected text, `[…](url)` for a selected URL |

Ctrl instead of ⌘ on Windows and Linux. Each works on every selection, and toggles: inside bold text (or with it selected), ⌘B takes the bold off.

### Toolbars

The editor has no toolbar of its own, but gives you what one needs. Through `bind:this`:

- `format(command)` applies a command to the selection, as its button would, and keeps the editor focused. Commands: `bold`, `italic`, `strikethrough`, `highlight`, `code`, `link`, `paragraph`, `heading1`…`heading6`, `bulletList`, `orderedList`, `taskList`, `quote`, `codeBlock` (toggles), and `table`, `mathBlock`, `callout`, `rule` (inserted as their own block).
- `insertTable(rows, columns)` inserts a table of that size (the header row counts as a row; each 1–20).
- `insertCallout(kind)` inserts a callout of a kind from `CALLOUT_KINDS` (`note`, `tip`, `warning`…, exported for listing them).
- `insertImage(file)` stores a file through `uploadImage` and inserts it at the cursor, as pasting it would.
- `insertDrawing()` starts a new drawing (see [Drawings](#drawings)).

`onformatchange(state)` reports the styles at the cursor whenever they change: `state.marks` (a set of `bold`, `italic`, `strikethrough`, `highlight`, `code`, `link`) and `state.block` (`paragraph`, `h1`…`h6`, `bulletList`, `orderedList`, `taskList`, `quote` or `codeBlock`), for showing which buttons are active.

```svelte
<MarkdownEditor bind:this={editor} bind:value onformatchange={(state) => (format = state)} />
<!-- Keep the editor's selection: act on mousedown and prevent the focus change. -->
<button
	aria-pressed={format?.marks.has('bold')}
	onmousedown={(event) => event.preventDefault()}
	onclick={() => editor.format('bold')}>Bold</button
>
```

### Tables

GFM tables render as a grid. Clicking a cell, or moving the cursor into the table, shows it as raw Markdown with the cursor in that cell. While the table is raw:

| Key         | Action                                                                                                |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `Tab`       | Next cell; adds a row after the last cell                                                             |
| `Shift-Tab` | Previous cell                                                                                         |
| `Enter`     | Same column in the next row; adds a row after the last row, and on an empty last row leaves the table |

These only move the cursor and never rewrite your table; an added row is a plain `|  |  |`, undoable on its own. Cells render bold, italic, strikethrough, code and links; only `http(s):`, `mailto:` and relative links get an `href`. Tables inside block quotes and lists stay as raw Markdown.

### Lists

Bullets show as glyphs (•, ◦, ▪ by depth) and tasks as checkboxes; ordered lists keep their numbers. Items hang at their text, so wrapped rows line up under the first word, and nested lists show indentation guides. A marker reveals when the cursor is on it, never just from typing in the item. Done tasks are struck through.

| Key            | Action                                                           |
| -------------- | ---------------------------------------------------------------- |
| `Enter`        | New item; on an empty last item, ends the list with a blank line |
| `Backspace`    | At the start of an item, removes its marker                      |
| `Tab`          | Nests the item, with its children, under the item above          |
| `Shift-Tab`    | Moves the item, with its children, out a level                   |
| `⌘/Ctrl-Enter` | Toggles the task on the line (or all selected tasks)             |
| Click checkbox | Toggles the task, without moving the cursor                      |

Lists inside block quotes stay as raw Markdown.

### Links

Links show as their text, underlined, with a tooltip naming the target. A click edits the link and reveals its syntax; ⌘-click (Ctrl-click on Windows and Linux) opens it. While ⌘/Ctrl is held, links show a pointer.

| Syntax                                         | Shows      |
| ---------------------------------------------- | ---------- |
| `[text](url "title")`                          | text       |
| `[text][ref]`, `[ref][]`, `[ref]` (if defined) | text       |
| `<https://…>`, bare `https://…` and `www.…`    | the URL    |
| `[[note]]`, `[[note#heading]]`                 | note       |
| `[[note\|shown text]]`                         | shown text |

`[x]` without a matching `[x]: url` definition stays plain text. Pasting a URL over selected text turns it into `[text](url)`.

What opening means is up to your app:

```svelte
<MarkdownEditor
	bind:value
	openLink={(target, kind) => {
		if (kind === 'wiki')
			openNote(target); // [[note]]
		else if (/^[a-z]+:/i.test(target))
			openInBrowser(target); // https:, mailto:
		else openNote(target); // relative paths such as other.md
	}}
/>
```

Without `openLink`, `http(s):`, `mailto:` and relative links open in a new tab, and wiki links do nothing. Links in rendered tables open the same way.

### Code blocks

Fenced and indented code blocks render as a box with syntax highlighting. Languages come from [`@codemirror/language-data`](https://github.com/codemirror/language-data), so common names and aliases (`js`, `ts`, `py`, `sh`, `rust`, …) work, and each language is only downloaded the first time a note uses it.

Outside the block, the fences hide behind a header showing the language and, on hover, a copy button. Click the language to edit it. Inside the block the fences show, muted, on the same rows, so nothing moves. Typing ` ```lang ` and pressing Enter adds the closing fence and puts the cursor inside. Tab indents within code.

Inline `` `code` `` shows as a tinted pill with its backticks hidden until the cursor touches it.

### Front matter

YAML front matter at the top of a note shows as a compact **Properties** panel: one row per top-level key, with list values as chips. Click a property, or move the cursor in, and it becomes the raw YAML to edit; the header folds the panel to one line. Nothing inside it is read as Markdown (no tags, rules or headings), and the YAML is never rewritten.

```md
---
title: Trip notes
tags: [travel, japan]
---
```

The editor only shows front matter; what the properties mean (titles, tags, sorting) is up to your app. `frontMatterRange(text)` finds the block, so you can parse just its YAML with the library of your choice:

```ts
import { frontMatterRange } from '@the-sumeet/sveltedown';
import { parse } from 'yaml';

const range = frontMatterRange(value);
const properties = range ? parse(value.slice(range.content.from, range.content.to)) : {};
```

### Quotes and callouts

`>` quotes get a bar per level and an indent; the `>` marks are hidden until the cursor is on the line, and show in place over their bars, so the text never moves. Enter continues a quote, and Enter on an empty quoted line steps out a level (ending the quote at the top level). Quotes inside list items stay as written.

A quote whose first line starts with `[!type]` is a callout, the syntax [GitHub alerts](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#alerts) and [Obsidian callouts](https://help.obsidian.md/callouts) share:

```md
> [!WARNING]
> GitHub's five: NOTE, TIP, IMPORTANT, WARNING and CAUTION.

> [!faq]- Obsidian's types, with a custom title
> `-` starts folded, `+` open; the chevron toggles it without changing the note.
```

Callouts render as rounded boxes with a thin border, a faint tint and a thicker bar in their type's colour, then an icon and a title (the custom one, or the type). Types are case-insensitive; unknown types render as notes.

| Type        | Aliases           | Type       | Aliases           |
| ----------- | ----------------- | ---------- | ----------------- |
| `note`      |                   | `success`  | `check`, `done`   |
| `tip`       | `hint`            | `question` | `help`, `faq`     |
| `important` |                   | `failure`  | `fail`, `missing` |
| `warning`   | `attention`       | `danger`   | `error`           |
| `caution`   |                   | `bug`      |                   |
| `abstract`  | `summary`, `tldr` | `example`  |                   |
| `info`      |                   | `quote`    | `cite`            |
| `todo`      |                   |            |                   |

To look the same on GitHub, stick to its five types and leave out titles and fold signs.

### Math

Math renders with [KaTeX](https://katex.org), in the syntax GitHub, GitLab, Obsidian and Typora share:

````md
Inline: $e^{i\pi} + 1 = 0$

$$
\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

```math
\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}
```
````

````

Formulas show their source while the cursor is on them; a display block being edited shows a live preview below it. Enter after a new `$$` line closes the block. Invalid TeX is underlined (inline) or shows KaTeX's message (blocks), keeping the last good formula while you type.

Dollar signs follow GitHub's rules, so prices aren't math: the opening `$` must be followed by a non-space, and the closing `$` must follow a non-space and not be followed by a digit (`$5 and $10` is text). Write `\$` for a literal dollar. Nothing inside math is read as Markdown. `$$` blocks are display math at the top level; in quotes and lists they stay as text.

KaTeX is an optional peer dependency, loaded the first time a note shows a formula. Import its stylesheet too (it brings KaTeX's fonts):

```sh
npm install katex
````

```svelte
<script lang="ts">
	import 'katex/dist/katex.min.css';
</script>

<MarkdownEditor bind:value loadKatex={() => import('katex')} />
```

Without `loadKatex`, math stays as its source. KaTeX runs with `trust: false`, so `\href`, `\url` and similar commands can't add links or scripts.

### Images

`![alt](src "title")` renders the image right after its source. The source is hidden until the cursor touches it; the image stays put while you edit, so it never flickers or reloads. Obsidian's size suffix sets the size: `![cat|300](cat.png)` is 300px wide, `![cat|300x200](cat.png)` 300×200. An image that can't be loaded shows its alt text.

The editor doesn't decide where images live. Two props hand that to your app:

```svelte
<script lang="ts">
	import { MarkdownEditor, fileToDataUrl } from '@the-sumeet/sveltedown';

	// Relative paths in the note -> a route your app serves files from.
	const resolveImageUrl = (src: string) =>
		/^[a-z]+:/i.test(src) ? src : `/files/${encodeURIComponent(src)}`;

	// Save the file next to the note and write a relative path into the Markdown.
	const uploadImage = async (file: File) => {
		const name = await saveAttachment(file); // your app's storage
		return `attachments/${name}`;
	};
</script>

<MarkdownEditor bind:value {resolveImageUrl} {uploadImage} />
<!-- Or embed pasted images as base64: <MarkdownEditor uploadImage={fileToDataUrl} /> -->
```

- **`resolveImageUrl(src)`** maps the src written in the Markdown to a URL the browser can load: a file route, an `asset://` URL, a `blob:` URL. It may be async, and returning `null` skips the image. Each src is resolved once and cached; if your resolver throws, the image is tried again the next time it renders. While you edit an image's source, a new src isn't loaded until the cursor leaves it. Without it, only relative, `http(s):`, `blob:` and `data:image/` sources load; `javascript:`, `file:` and other schemes never do. Whatever your resolver returns is trusted.
- **`uploadImage(file)`** receives pasted or dropped image files and returns the src to write. A `![Uploading name…]()` placeholder shows while it runs and is replaced by `![name](src)`. One undo removes the finished image. If it rejects, the placeholder is removed and the error is logged, so show your own error UI from inside it. Text copied from spreadsheets and word processors still pastes as text, and images pasted into a table stay in their cell. Without it, pasted and dropped images are ignored.

### Diagrams

` ```mermaid ` code blocks render as [Mermaid](https://mermaid.js.org) diagrams, the same convention GitHub, GitLab and Obsidian use. Click a diagram (or arrow into it) to edit its source; the diagram stays below it and re-renders when you pause typing. While the source is invalid, the last good diagram stays up with the error under it.

Mermaid is large, so it's an optional peer dependency that you install and load yourself. It's only downloaded the first time a note shows a diagram:

```sh
npm install mermaid
```

```svelte
<MarkdownEditor bind:value loadMermaid={() => import('mermaid')} />
```

Without `loadMermaid`, mermaid blocks stay code. Diagrams render with Mermaid's `strict` security level, which sanitises labels and drops click handlers and `javascript:` links; a diagram's `%%{init}%%` can't loosen it. Each diagram is rendered once and cached by its source.

### Drawings

Drawings are [Excalidraw](https://excalidraw.com) sketches saved as SVG images with the scene embedded, so a note just holds `![Drawing](sketch.excalidraw.svg)`. The file shows as an image anywhere (GitHub, other editors, a browser), and it opens again for editing here, on excalidraw.com, or in Obsidian's Excalidraw plugin.

Hover a drawing and click **Edit** to open it full screen. **Done** (or ⌘/Ctrl-S) saves it if it changed; **Discard** closes without saving. To start a new one, call `insertDrawing()`: once it's saved with something on it, the image goes in at the cursor.

The editor runs Excalidraw (a React component) from a separate entry point, so the core never loads React. Install the optional peers and load it lazily; it's only downloaded when a drawing is opened:

```sh
npm install react react-dom @excalidraw/excalidraw
```

```svelte
<script lang="ts">
	let editor: MarkdownEditor;
</script>

<MarkdownEditor
	bind:this={editor}
	bind:value
	{resolveImageUrl}
	loadDrawingEditor={() => import('@the-sumeet/sveltedown/drawings')}
	saveDrawing={(src, svg) => writeFile(src, svg)}
	newDrawingSrc={() => `attachments/drawing-${Date.now()}.excalidraw.svg`}
/>
<button onclick={() => editor.insertDrawing()}>New drawing</button>
```

- Images whose src ends in `.excalidraw.svg` are drawings. They are editable only when both `loadDrawingEditor` and `saveDrawing` are set and the editor isn't read-only; otherwise they are plain images.
- To open a drawing, the editor fetches its resolved URL (from `resolveImageUrl`), so that URL has to be readable with `fetch`.
- `saveDrawing(src, svg)` writes the file. If it throws, the drawing stays open with the error, so nothing is lost.
- With Vite, add `resolve: { dedupe: ['react', 'react-dom'] }` so Excalidraw gets a single copy of React.
- Excalidraw loads its fonts from a CDN unless `window.EXCALIDRAW_ASSET_PATH` is set. For an offline app, copy `node_modules/@excalidraw/excalidraw/dist/prod/fonts` into your static assets and set the path to the folder that contains `fonts/` before opening a drawing.
- Excalidraw follows `prefers-color-scheme`. The overlay can be themed with `--sd-drawing-bg`, `--sd-drawing-color` and `--sd-drawing-z-index`.
- To show the drawing editor in a window of your own (say, inside your layout rather than over the whole page), pass `hostDrawing`. It gets the open drawing's `session`: attach `session.mount` to an element with a size, show `session.title`, `session.status` (`loading`, `ready`, `saving`, `failed`) and `session.error`, wire buttons to `session.done()` and `session.discard()`, and listen for `session.handleKeydown` in the capture phase (Cmd/Ctrl-S saves). Return a cleanup; it runs when the drawing closes. `status` and `error` are reactive.
- To choose the theme yourself, or give new drawings a canvas colour (saved with them), wrap the module's `mountDrawingEditor` and add to its options: `theme: 'light'`, `background: '#f5efe0'`. Saved drawings keep their own background.

  ```ts
  loadDrawingEditor={async () => {
  	const { mountDrawingEditor } = await import('@the-sumeet/sveltedown/drawings');
  	return { mountDrawingEditor: (el, options) => mountDrawingEditor(el, { ...options, theme: 'light', background: '#f5efe0' }) };
  }}
  ```

### Styling

Set these CSS custom properties on the editor or any ancestor. Heading lines also carry `cm-sd-heading cm-sd-h1`…`cm-sd-h6` classes.

| Property                        | Default                                       | Controls                                                                                                                                                             |
| ------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--sd-font-family`              | `system-ui, sans-serif`                       | Text font                                                                                                                                                            |
| `--sd-font-size`                | `1rem`                                        | Base font size                                                                                                                                                       |
| `--sd-line-height`              | `1.6`                                         | Line height                                                                                                                                                          |
| `--sd-text-color`               | `inherit`                                     | Text colour                                                                                                                                                          |
| `--sd-h1-size` … `--sd-h6-size` | `2em` `1.6em` `1.35em` `1.15em` `1em` `0.9em` | Heading sizes                                                                                                                                                        |
| `--sd-heading-font`             | `inherit`                                     | Heading font                                                                                                                                                         |
| `--sd-heading-weight`           | `bold`                                        | Heading weight                                                                                                                                                       |
| `--sd-heading-color`            | `inherit`                                     | Heading colour (`--sd-h1-color` … `--sd-h6-color` per level)                                                                                                         |
| `--sd-heading-line-height`      | `inherit`                                     | Heading line height                                                                                                                                                  |
| `--sd-heading-space`            | `0`                                           | Space above each heading line                                                                                                                                        |
| `--sd-caret-color`              | text colour                                   | Caret colour                                                                                                                                                         |
| `--sd-caret-width`              | `1.2px`                                       | Caret width                                                                                                                                                          |
| `--sd-selection-bg`             | CodeMirror's                                  | Selection colour                                                                                                                                                     |
| `--sd-font-mono`                | `ui-monospace, monospace`                     | Inline code font                                                                                                                                                     |
| `--sd-padding-block`            | `1rem`                                        | Space above and below the text                                                                                                                                       |
| `--sd-mark-color`               | `#9ca3af`                                     | Colour of revealed syntax marks                                                                                                                                      |
| `--sd-link-color`               | `#2563eb`                                     | Link colour                                                                                                                                                          |
| `--sd-table-border`             | `#e5e7eb`                                     | Table cell borders                                                                                                                                                   |
| `--sd-table-header-bg`          | `#f9fafb`                                     | Table header background                                                                                                                                              |
| `--sd-image-radius`             | `4px`                                         | Image corner radius                                                                                                                                                  |
| `--sd-image-placeholder-bg`     | `#f3f4f6`                                     | Box shown while an image resolves                                                                                                                                    |
| `--sd-list-indent`              | `1.5em`                                       | Indentation per list level                                                                                                                                           |
| `--sd-list-marker-width`        | `1.5em`                                       | Width of a bullet, number or checkbox                                                                                                                                |
| `--sd-list-guide`               | `#e5e7eb`                                     | Indentation guide colour                                                                                                                                             |
| `--sd-quote-bar`                | `#d0d7de`                                     | Quote bars                                                                                                                                                           |
| `--sd-quote-indent`             | `1.25rem`                                     | Indentation per quote level                                                                                                                                          |
| `--sd-quote-color`              | `inherit`                                     | Quoted text colour                                                                                                                                                   |
| `--sd-quote-bar-width`          | `3px` (`4px` in callouts)                     | Quote bar width                                                                                                                                                      |
| `--sd-callout-radius`           | `8px`                                         | Callout corner radius                                                                                                                                                |
| `--sd-callout-title-color`      | text colour                                   | Callout title colour (the icon uses the callout's colour)                                                                                                            |
| `--sd-callout-text-color`       | muted text                                    | Callout body text colour                                                                                                                                             |
| `--sd-callout-<type>`           | GitHub's alert colours                        | Callout colours: `note`, `tip`, `important`, `warning`, `caution`, `abstract`, `info`, `todo`, `success`, `question`, `failure`, `danger`, `bug`, `example`, `quote` |
| `--sd-error-color`              | `#dc2626`                                     | Diagram and drawing error messages                                                                                                                                   |
| `--sd-code-bg`                  | `#f6f8fa`                                     | Code block background                                                                                                                                                |
| `--sd-code-radius`              | `6px`                                         | Code block corner radius                                                                                                                                             |
| `--sd-code-font-size`           | `0.9em`                                       | Code block font size                                                                                                                                                 |
| `--sd-inline-code-bg`           | `rgba(175,184,193,0.2)`                       | Inline code background                                                                                                                                               |
| `--sd-highlight-bg`             | `#fff3a3`                                     | `==Highlight==` background                                                                                                                                           |
| `--sd-properties-bg`            | `#f6f8fa`                                     | Front matter panel background                                                                                                                                        |
| `--sd-properties-chip-bg`       | `#fff`                                        | Front matter list chips                                                                                                                                              |
| `--sd-tag-bg`                   | `rgba(37,99,235,0.1)`                         | Tag pill background                                                                                                                                                  |
| `--sd-tag-color`                | `#1d4ed8`                                     | Tag text colour                                                                                                                                                      |
| `--sd-rule-color`               | `#d0d7de`                                     | Horizontal rules                                                                                                                                                     |
| `--sd-code-<token>`             | GitHub light palette                          | Syntax colours: `keyword`, `string`, `comment`, `number`, `function`, `type`, `property`, `tag`, `operator`, `invalid`                                               |

### Props

| Prop                   | Type                                                         | Description                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`                | `string` (bindable)                                          | The Markdown source.                                                                                                                        |
| `placeholder`          | `string`                                                     | Shown while the document is empty.                                                                                                          |
| `readonly`             | `boolean`                                                    | Prevents edits.                                                                                                                             |
| `class`                | `string`                                                     | Class on the wrapper element.                                                                                                               |
| `onchange`             | `(value: string) => void`                                    | Called after each user edit (not for external updates).                                                                                     |
| `resolveImageUrl`      | `(src: string) => string \| null \| Promise<string \| null>` | Maps an image src to a loadable URL. See [Images](#images).                                                                                 |
| `uploadImage`          | `(file: File) => Promise<string>`                            | Stores a pasted or dropped image, returning its src. See [Images](#images).                                                                 |
| `openLink`             | `(target: string, kind: 'url' \| 'wiki') => void`            | Opens a ⌘/Ctrl-clicked link. See [Links](#links).                                                                                           |
| `openTag`              | `(tag: string) => void`                                      | Called with a ⌘/Ctrl-clicked tag, without `#` (e.g. `project/dotmd`).                                                                       |
| `loadMermaid`          | `() => Promise<{ default: MermaidApi }>`                     | Loads Mermaid to render diagrams. See [Diagrams](#diagrams).                                                                                |
| `loadKatex`            | `() => Promise<{ default: KatexApi }>`                       | Loads KaTeX to render math. See [Math](#math).                                                                                              |
| `loadDrawingEditor`    | `() => Promise<DrawingEditorModule>`                         | Loads the drawing editor. See [Drawings](#drawings).                                                                                        |
| `saveDrawing`          | `(src: string, svg: string) => Promise<void>`                | Writes a drawing's SVG. See [Drawings](#drawings).                                                                                          |
| `newDrawingSrc`        | `() => string \| Promise<string>`                            | The src for a new drawing. Defaults to `drawing-<time>.excalidraw.svg`.                                                                     |
| `mergeExternalChanges` | `boolean`                                                    | Apply outside `value` changes as edits (keeping cursor, scroll and undo) instead of a fresh document. For one note open in several editors. |
| `ondrawingchange`      | `(isOpen: boolean) => void`                                  | Called when a drawing opens or closes full screen.                                                                                          |
| `hostDrawing`          | `(session: DrawingSession) => void \| (() => void)`          | Shows the drawing editor in your own window instead of the full-screen one. See [Drawings](#drawings).                                      |
| `scrollMargins`        | `{ top?, bottom?, left?, right? }`                           | Room (px) to keep between the cursor and the scrolling area's edges, e.g. `{ bottom: 96 }` under a floating toolbar.                        |
| `onformatchange`       | `(state: FormatState) => void`                               | Called with the styles at the cursor when they change. See [Toolbars](#toolbars).                                                           |

Methods (through `bind:this`): `format(command)`, `insertTable(rows, columns)`, `insertCallout(kind)`, `insertImage(file)` and `insertDrawing()`. See [Toolbars](#toolbars).

## Development

```sh
npm install
npm run dev        # playground at src/routes
npm test           # vitest (node + browser)
npm run check
```

## License

MIT
