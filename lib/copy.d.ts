/**
 * What a range copies as when a formula with LaTeX is in it, as plain and as rich text. Null when there is
 * none: then the browser's own copy is the right one. Reads the page and changes nothing in it.
 */
export declare function readRange(range: Range): {
    text: string;
    html: string;
} | null;
