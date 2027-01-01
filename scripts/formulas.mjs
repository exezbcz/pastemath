// Draws the page's formulas once, so visitors don't load KaTeX: node scripts/formulas.mjs
import fs from "node:fs";
import katex from "katex";

/** An answer with its formulas inside the sentence, as ChatGPT writes them, and a message that asks about one of them. */
const texts = { answer: "<b>Pythagoras:</b> $a^2+b^2=c^2$, so $c=\\sqrt{a^2+b^2}$.", sent: "Why is $c=\\sqrt{a^2+b^2}$?" };
// The mark after a formula stays on its line
const drawn = Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, { html: text.replace(/\$([^$]+)\$([,.?])/gu, (_, tex, mark) => `<span style="white-space:nowrap">${katex.renderToString(tex)}${mark}</span>`) }]));
fs.writeFileSync("src/formulas.json", JSON.stringify(drawn, null, 1) + "\n");
