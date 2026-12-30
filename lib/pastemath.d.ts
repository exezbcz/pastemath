export type Options = {
    /**
     * Draws LaTeX into an element, for formulas that come without a picture of themselves, such as from a
     * LaTeX file. With KaTeX: `render: (tex, element, displayMode) => katex.render(tex, element, { displayMode })`.
     * If it throws, the LaTeX stays as text.
     */
    render?: (tex: string, element: HTMLElement, displayMode: boolean) => void;
    /** A selection in text with formulas gets one clean outline, drawn by textglide. With `false`, the browser colours them as it does. */
    outline?: boolean;
};
/**
 * Formulas copy as LaTeX, and show as math when you paste them into a textarea. Works on the whole page,
 * for KaTeX, with fields that are added later too. Returns a function that turns it off again.
 */
export declare function pastemath({ render, outline }?: Options): () => void;
