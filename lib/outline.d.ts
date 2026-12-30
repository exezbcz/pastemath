/**
 * Draws one outline, the one of textglide, around a selection in text with formulas, in place of the browser's box
 * around every single letter. A formula is in it as a whole, because it also copies as a whole. The outline lies in
 * one of the formulas, so it moves with the text, and nothing is added to the page's own elements.
 */
export declare class Outline {
    private readonly svg;
    private readonly path;
    /** Not to be seen. It tells where the outline's corner is and how much the page is scaled there. */
    private readonly ruler;
    private readonly styles;
    constructor();
    /** Follows the selection until `signal` says stop. */
    watch(signal: AbortSignal): void;
    /** Draws the outline around a range, or takes it away. Returns the paragraph, or more, that all of it is in. */
    show(range: Range | null): Element | null;
    private draw;
    /**
     * The formula that the outline can lie in. It has to be seen, and nothing between it and the paragraph may cut it off.
     * One that is selected and near is best. Without any formula that has its LaTeX, the page's math isn't ours.
     */
    private hostIn;
    /** The letters right before and after the selection. The outline leaves them their half of the space. */
    private beside;
}
