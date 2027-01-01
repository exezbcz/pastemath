export const REPO = "https://github.com/exezbcz/pastemath";

/** Works from the first push. Change it to `npm install pastemath` once the package is on npm. */
export const INSTALL = "npm install exezbcz/pastemath";

export const CODE = `import { drawMath, pastemath, selectedText } from "pastemath";

// Copying and pasting, on the whole page
pastemath();

// For your quote button: the selection, with LaTeX
const quote = selectedText();

// Draws a quote or a sent message
drawMath(quote, element);`;

/** What "Setup prompt" copies, for an AI that works in someone's project. */
export const PROMPT = `Add pastemath to this project. When people copy a formula from a page and paste it into a text box, it falls apart: the fraction, the root and the powers are gone, and often everything is there twice. pastemath copies formulas as LaTeX and shows them as math again in the box, in quotes and in sent messages, while the site still gets plain LaTeX.

1. Find the pages that show formulas with KaTeX and have a textarea, such as a chat, comments or notes. If there are none, stop and tell me.
2. Look for code that already handles copying formulas, such as KaTeX's copy-tex, or its own copy and paste listeners. If there is some, tell me what it does before you add anything.
3. Run: ${INSTALL} (or the same with the package manager this project uses). Then read node_modules/pastemath/README.md and follow it, because it matches the installed version.
4. Call pastemath() once in the browser, where the app starts. In a component, call it in an effect and return what it gives back, because that turns it off again. If the project already loads KaTeX in the browser, pass it as render, so LaTeX typed somewhere else is drawn too.
5. If people can quote a part of an answer, read the selection with selectedText() in place of getSelection().toString(). Find where quotes and sent messages are shown. If LaTeX stays code there, draw it with the code that draws the answers, or with drawMath(text, element).
6. Test it with a real copy and paste: select a sentence with a formula, copy it, paste it into the textarea. The formula should look like a formula, and the value of the textarea should hold LaTeX between dollar signs. Send it, and check that what arrives is that LaTeX. If there are quotes, quote the same sentence too.

At the end, tell me what you changed and what you could not test. Rich text editors get the LaTeX as text, not as a drawn formula.
`;
