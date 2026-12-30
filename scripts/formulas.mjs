// Draws the page's formulas once, so visitors don't load KaTeX: node scripts/formulas.mjs
import fs from "node:fs";
import katex from "katex";

/** An answer with its formulas inside the sentence, as ChatGPT writes them. */
const answer = "<b>Pythagoras:</b> $a^2+b^2=c^2$, so $c=\\sqrt{a^2+b^2}$.";
const formulas = {
  roots: ["x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", true],
  bell: ["\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}", true],
  sum: ["\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}", true],
};
const drawn = Object.fromEntries(Object.entries(formulas).map(([name, [tex, displayMode]]) => [name, { html: katex.renderToString(tex, { displayMode }) }]));
drawn.answer = { html: answer.replace(/\$([^$]+)\$/gu, (_, tex) => katex.renderToString(tex)) };
fs.writeFileSync("src/formulas.json", JSON.stringify(drawn, null, 1) + "\n");
