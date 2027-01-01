// Draws the page's formulas once, so visitors don't load KaTeX: node scripts/formulas.mjs
import fs from "node:fs";
import katex from "katex";

const derivative = "f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}";
const texts = {
  // Answers with a formula inside the sentence, as ChatGPT writes them, and the formula alone, as a quote
  answer: `<b>Derivative:</b> $${derivative}$.`, quote: `$${derivative}$`,
  // Behind the hero
  integral: "$\\int_{-\\infty}^{\\infty}e^{-x^2}\\,dx=\\sqrt{\\pi}$",
  bayes: "$P(A\\mid B)=\\frac{P(B\\mid A)P(A)}{P(B)}$",
  basel: "$\\sum_{n=1}^{\\infty}\\frac{1}{n^2}=\\frac{\\pi^2}{6}$",
  euler: "$e^{i\\pi}+1=0$",
  taylor: "$e^x=\\sum_{n=0}^{\\infty}\\frac{x^n}{n!}$",
  roots: "$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$",
  options: "$C=S\\,N(d_1)-Ke^{-rT}N(d_2)$",
  binomial: "$(a+b)^2=a^2+2ab+b^2$", energy: "$E=mc^2$", trig: "$\\sin^2x+\\cos^2x=1$", log: "$\\ln(xy)=\\ln x+\\ln y$", pythagoras: "$a^2+b^2=c^2$", gas: "$PV=nRT$", parabola: "$f(x)=ax^2+bx+c$",
  interest: "$A=P(1+r)^n$", distance: "$|f(x)-L|<\\varepsilon$", circle: "$A=\\pi r^2$", series: "$S_n=\\frac{n(a_1+a_n)}{2}$", variance: "$V(X)=E(X^2)-E(X)^2$",
  // On the blackboard
  board1: "$\\lim_{x\\to a}f(x)=L$", board2: "$\\forall\\varepsilon>0\\ \\ \\exists\\delta>0$", board3: "$0<|x-a|<\\delta$", board4: "$\\Rightarrow\\ |f(x)-L|<\\varepsilon$",
};
// The mark after a formula stays on its line
const drawn = Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, { text: text.replace(/<[^>]+>/gu, ""), html: text.replace(/\$([^$]+)\$([,.?]?)/gu, (_, tex, mark) => `<span style="white-space:nowrap">${katex.renderToString(tex)}${mark}</span>`) }]));
fs.writeFileSync("src/formulas.json", JSON.stringify(drawn, null, 1) + "\n");
