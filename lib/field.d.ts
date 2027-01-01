import { type Latex } from "./formula";
export type Draw = (latex: Latex) => Element | null;
type State = {
    value: string;
    from: number;
    to: number;
};
/** What was typed and pasted, and where in it an undo or a redo starts. */
export type Past = {
    history: State[];
    at: number;
};
/** Which way the keys go in time: -1 for undo, 1 for redo, 0 for all others. */
export declare function keysOf(event: KeyboardEvent): -1 | 0 | 1;
/**
 * Shows the formulas in a textarea. A textarea can only hold text, so a layer that can be typed into lies
 * over it, with the same text and the formulas drawn. The textarea stays where it is and always holds the
 * LaTeX, so the page around it goes on as if someone had typed that. The layer goes away with the last formula.
 */
export declare class Field {
    private readonly area;
    private readonly draw;
    private readonly learn;
    private readonly closed;
    private readonly layer;
    private readonly abort;
    private readonly resized;
    private readonly changed;
    private readonly own;
    private readonly inner;
    private readonly before;
    private readonly ring;
    private readonly tabIndex;
    private readonly history;
    private at;
    private building;
    private edited;
    private open;
    private writing;
    /** Whether the textarea grows with its text. One with a fixed height scrolls instead, and so does the layer. */
    private grows;
    private last;
    private readonly gaps;
    private readonly breaks;
    /** Closes the layer. The last line needs something in it to be a line. */
    private readonly end;
    private left;
    /** Formulas in a sentence that scroll, because they are too wide even at their smallest. */
    private readonly scrolling;
    /** The width that the formulas were made to fit. */
    private fitted;
    constructor(area: HTMLTextAreaElement, draw: Draw, learn: (data: DataTransfer) => void, closed: (past?: Past) => void, past?: Past);
    /** Puts text where the selection is, as a paste does. */
    insert(text: string): void;
    /** What a textarea's own setRangeText does. */
    private setRange;
    /** Takes away what is selected, or the formula or line break beside the caret. In the middle of text, that is left to the browser. */
    private erase;
    /** With `past`, an undo can bring the last formula back. */
    close(past?: Past): void;
    /** Shows a new text, tells the page about it and remembers it for an undo. */
    private apply;
    /** Scrolls to the caret, as a textarea does after a paste or an undo. */
    private reveal;
    /** Makes formulas that are wider than the box smaller. */
    private fit;
    private get locked();
    private remember;
    /** Gives the textarea the text, in the way that React and others notice. */
    private tell;
    /** The page changed the text. */
    private follow;
    /** Draws the text with its formulas. */
    private show;
    /** The text of one child of the layer. The line break at the end is not part of it. */
    private textOf;
    private get formulas();
    private read;
    /** How many characters of the text come before a point in the layer. A formula is taken whole, so a point in it is after it, or with `start` before it. */
    private offset;
    private state;
    private point;
    /** Like in a textarea, this doesn't take the focus. The caret is there when the focus comes. */
    private select;
    /** After a click in a formula, the caret goes to the side that is nearer. After a double click, the formula is selected. */
    private settle;
    private get focused();
    private focus;
    /** How long the formula, the line break or the lonely letter right beside a place in the text is. Zero when there is more text. */
    private beside;
    /** Someone typed, and the browser has already put it into the layer. */
    private typed;
    /** What browsers do in different ways, or wrong beside a formula, is done here. The rest is theirs, so that spelling and other keyboards work. */
    private beforeInput;
    step(by: number): void;
    private paste;
    /** Copies the LaTeX of what is selected, together with how it looks. */
    private copy;
    /** The page listens for keys on the textarea, for example for Enter to send. It hears them there and can keep them. */
    private key;
    /** A textarea keeps its caret when the focus goes. Chrome still has it by then, and WebKit doesn't, so it is also kept when it moves. */
    private keepCaret;
    /** For the page, the focus never leaves the textarea while it is in the layer. */
    private focusMoved;
    /** Makes the textarea as high as the layer needs, within the page's own limits. */
    private size;
    /** Lays the layer exactly over the textarea. */
    private place;
}
export {};
