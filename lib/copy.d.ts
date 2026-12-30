/** Holds text that belongs to the element itself, such as what was typed into a field. */
export declare const SKIPPED = "script, style, template, textarea, select, svg";
/** Some answers put a formula on a button that opens it. Other buttons are not part of the text. */
export declare const isRead: (node: Element, style: CSSStyleDeclaration) => boolean;
/** The element that all of a range is in, and which formulas the range takes. */
export declare function takenBy(range: Range): {
    top: Element | null;
    takes: (formula: Element) => boolean;
};
/**
 * What a range copies as when a formula with LaTeX is in it, as plain and as rich text. Null when there is
 * none: then the browser's own copy is the right one. Reads the page and changes nothing in it.
 */
export declare function readRange(range: Range): {
    text: string;
    html: string;
} | null;
