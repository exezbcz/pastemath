/** A formula on a web page: KaTeX, MathJax, or MathML that the browser draws itself. */
export declare const FORMULA = ".katex-display, .katex, mjx-container, math";
/** `sure` is false for what may be code instead, like the first half of $HOME:$PATH. */
export type Latex = {
    source: string;
    tex: string;
    display: boolean;
    sure: boolean;
};
/** A text, cut into plain text and LaTeX. Joined together again, the parts are the text. */
export declare function split(text: string): (string | Latex)[];
/** The whole formula around a node. */
export declare function formulaAround(node: Node): Element | null;
/** The part that can be seen. Beside it KaTeX keeps a hidden copy for screen readers. */
export declare const visiblePart: (formula: Element) => Element;
/** The LaTeX that the formula was made from. KaTeX leaves it in the page, inside of the hidden copy. */
export declare const texOf: (formula: Element) => string | undefined;
/** Lets the look of a formula travel along in an attribute. A program that doesn't know it still gets the LaTeX. */
export declare function pack(piece: HTMLElement, formula: Element): void;
export declare const isDisplay: (formula: Element) => boolean;
/** The part of `range` that lies in `node`. It is collapsed when there is none. */
export declare function clip(range: Range, node: Node): Range;
/** Whether any of the formula is selected. A range that only touches its edge does not count. */
export declare const holds: (range: Range, formula: Element) => boolean;
/** Builds MathML again from text that can come from anywhere. */
export declare function cleanMath(markup: string, doc: Document): Element | null;
