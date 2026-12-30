// The page the tests use: an AI answer with formulas from KaTeX, and the kinds of text fields that chat apps have.
import { build } from "esbuild";
import katex from "katex";
import { readFileSync } from "node:fs";

const css = readFileSync("node_modules/katex/dist/katex.min.css", "utf8").replace(/@font-face\{[^}]*\}/gu, "");
const k = (tex, displayMode = false) => katex.renderToString(tex, { displayMode });

/** A chat box as people write it in React: controlled, Enter sends, and it empties itself. */
const app = (await build({
  stdin: { resolveDir: process.cwd(), loader: "jsx", contents: `
    import { useState } from "react"; import { createRoot } from "react-dom/client";
    function Chat() {
      const [text, setText] = useState(""); const [sent, setSent] = useState([]);
      window.setDraft = setText;
      return <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { setSent([...sent, text]); setText(""); } }}>
        <textarea id="chat" aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => (window.blurs = (window.blurs ?? 0) + 1)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
        <button id="send">Send</button><output id="sent">{JSON.stringify(sent)}</output><output id="state">{text}</output>
      </form>;
    }
    createRoot(document.getElementById("app")).render(<Chat />);` },
  bundle: true, write: false, format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
})).outputFiles[0].text;

export const QUADRATIC = "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";
export const MATRIX = "A = \\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}";

export const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}
body{font:16px/1.5 Arial;margin:20px;width:640px}textarea{font:16px/24px Arial;width:600px;box-sizing:border-box;padding:10px 12px;border:1px solid #bbb;border-radius:12px;resize:none}
#chat{field-sizing:content;max-height:240px}#fixed{height:80px}</style>
<div id="answer"><p id="line">The roots of ${k("ax^2+bx+c=0")} for any <b>real</b> ${k("x")} are:</p>${k(QUADRATIC, true)}<p id="after">It costs $5 to try.</p><pre>let $a = 1;</pre><p id="matrix">${k(MATRIX)}</p><p id="words">Only words.</p></div>
<div id="app"></div><p><textarea id="fixed"></textarea></p><p><textarea id="short" maxlength="20"></textarea></p><p><textarea id="plain"></textarea></p><div id="rich" contenteditable></div>
<script>${app.replaceAll("</script", "<\\/script")}</script>`;
