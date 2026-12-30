// Draws the page's formulas once, so visitors don't load KaTeX: node scripts/formulas.mjs
import fs from "node:fs";
import katex from "katex";

const formulas = {
  roots: ["x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", true],
  equation: ["ax^2 + bx + c = 0", false],
  bell: ["\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}", true],
  sum: ["\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}", true],
};
const drawn = Object.fromEntries(Object.entries(formulas).map(([name, [tex, displayMode]]) => [name, { tex, html: katex.renderToString(tex, { displayMode }) }]));
fs.writeFileSync("src/formulas.json", JSON.stringify(drawn, null, 1) + "\n");
