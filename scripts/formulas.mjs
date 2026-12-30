// Draws the page's formulas once, so visitors don't load KaTeX: node scripts/formulas.mjs
import fs from "node:fs";
import katex from "katex";

/** An answer with its formulas inside the sentence, as ChatGPT writes them. */
const answer = "<b>Pythagoras:</b> $a^2+b^2=c^2$, so $c=\\sqrt{a^2+b^2}$.";
const drawn = { answer: { html: answer.replace(/\$([^$]+)\$/gu, (_, tex) => katex.renderToString(tex)) } };
fs.writeFileSync("src/formulas.json", JSON.stringify(drawn, null, 1) + "\n");
