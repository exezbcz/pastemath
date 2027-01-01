// Draws the page's formulas once, so visitors don't load KaTeX: node scripts/formulas.mjs
import fs from "node:fs";
import katex from "katex";

/** An answer with its formula inside the sentence, as ChatGPT writes it, and the formula alone, as a quote. */
const texts = { answer: "<b>Derivative:</b> $f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}$.", quote: "$f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}$" };
// The mark after a formula stays on its line
const drawn = Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, { text: text.replace(/<[^>]+>/gu, ""), html: text.replace(/\$([^$]+)\$([,.?]?)/gu, (_, tex, mark) => `<span style="white-space:nowrap">${katex.renderToString(tex)}${mark}</span>`) }]));
fs.writeFileSync("src/formulas.json", JSON.stringify(drawn, null, 1) + "\n");
