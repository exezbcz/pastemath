# pastemath

Math stays math when you quote or paste it, in the AI chat you build.

Copy a formula from a web page, paste it into a text box, and it falls apart: the powers and the root are gone, and often everything is there twice. ChatGPT, signed in, keeps the LaTeX, but shows it as code: in the quote, in the message box and in the sent message. On a site with pastemath, it is math in all three.

![The same sentence pasted into two message boxes. On the left, a²+b²=c² arrives as a2+b2=c2a2+b2=c2. On the right it is still a formula.](public/card.png)

Two chats made to look like ChatGPT, 30 December 2026. The right one runs pastemath in a plain textarea. ChatGPT itself doesn't use it, and its box is a rich text editor, which would get the LaTeX as text.

[Try it](https://ondrejpulc.com/pastemath)

## Add it to your site

```bash
npm install exezbcz/pastemath
```

```js
import { pastemath } from "pastemath";

const off = pastemath(); // once, in the browser
```

It works on the whole page, also for text boxes that are added later, and returns a function that switches it off again. About 14 KB (min+gzip), nothing else to install, any framework. In React, call it in an effect:

```js
useEffect(() => pastemath(), []);
```

## Quotes and sent messages

Two more functions, for a chat where people can select a part of an answer and ask about it:

```js
import { drawMath, selectedText } from "pastemath";

const quote = selectedText(); // in place of getSelection().toString()
drawMath(quote, element);     // shows a quote or a sent message, with its formulas drawn
```

`selectedText()` gives the selection as text with LaTeX in it. `drawMath(text, element)` replaces what is in the element. A formula that is on the page already needs nothing else, and for others it takes your `render` as a third argument, [see below](#latex-from-somewhere-else). If you have code that draws your answers, you can use that in its place.

## What it does

- **Copying.** A selection with [KaTeX](https://katex.org) formulas in it is copied as text with LaTeX: `The roots of $ax^2+bx+c=0$ are`. Formulas on their own line get `$$`. Everything else in the selection copies as before.
- **Selecting.** A selection in text with formulas gets one clean outline, drawn by [textglide](https://github.com/exezbcz/textglide), instead of a box around every letter. A formula is in it as a whole, because it also copies as a whole. Other selections stay as they are.
- **Pasting.** When LaTeX is pasted into a `<textarea>`, the formulas are drawn. People type around them, one Backspace deletes a whole formula, and undo brings it back. A formula wider than the box gets smaller to fit.
- **Your code sees plain text.** `textarea.value` is always the LaTeX, `input` events fire as usual, and Enter still reaches your own key handler. Setting `value` works too, for example to empty the box after sending.

A textarea without a formula in it is never touched.

## LaTeX from somewhere else

pastemath doesn't bring KaTeX along. It draws a formula if it was copied from a page with pastemath, or if the same formula is on the page. Other LaTeX, such as from a `.tex` file, stays as text until you hand it your KaTeX:

```js
import katex from "katex";

pastemath({
  render: (tex, element, displayMode) => katex.render(tex, element, { displayMode }),
});
```

If it throws, the LaTeX stays as text.

## Change it

- `--textglide-color` and `--textglide-opacity` are the outline's color and strength, in CSS.
- `pastemath({ outline: false })` leaves the look of selections to the browser.
- `data-pastemath="off"` on an element switches pastemath off in it.

## What it can't do

- On most sites without pastemath, a copied formula is already broken on the clipboard, and pastemath can't repair it. Where a site copies LaTeX itself, as ChatGPT does when you are signed in, pastemath draws it with your `render`.
- Rich text editors, such as TipTap or ProseMirror, get clean LaTeX as text. The formula isn't drawn there.
- Formulas that a page draws without KaTeX copy as they do today, unless their MathML carries the LaTeX in an `annotation`.
- iPhones and iPads draw selections where a page can't reach them, so there they look as always. So does text in CSS columns, and text that is turned or stretched.
- A drawn formula can't be edited. Delete it, or change its LaTeX somewhere else and paste it again.

KaTeX has its own [copy-tex](https://github.com/KaTeX/KaTeX/tree/main/contrib/copy-tex) extension for the copying half. Use one of the two.

## Tested

Real key presses, copying and pasting in Chromium 156 and WebKit 27.2 on a Mac, the same steps without pastemath and with it. A second test types at random into a box with formulas and into a plain textarea, and compares the text and the caret after every key.

Not tested on phones or in Firefox.

## Work on it

```bash
npm install
npx playwright install chromium webkit
npm run dev       # the page
npm test          # both tests
npm run library   # builds lib/
```

MIT license.
