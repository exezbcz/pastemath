import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { Chip, codeOf, ComposerRow, Formula, MathBox, type Name } from "@/chat";
import { Outline } from "@/outline";
import { drawMath, pastemath } from "@/pastemath";
import formulas from "@/formulas.json";
import "./chat.css";

pastemath({ outline: false });
/** The film has no real selection, because a page can only have one. It hands its range to the same outline. */
const outline = new Outline();
const ITEM: { answer: Name; quote: Name; ask: string } = { answer: "answer", quote: "quote", ask: "What is h?" };

/** What was quoted. On the left the code that ChatGPT shows, on the right the same LaTeX drawn by pastemath. */
function Quote({ good }: { good: boolean }) {
  const words = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { if (good) drawMath(formulas[ITEM.quote].text, words.current!); else words.current!.textContent = codeOf(ITEM.quote); }, [good]);
  return <Chip><span ref={words} /></Chip>;
}

/** `marked` is how much of the formula is selected, from 0 to 1. The others are styles of what comes and goes, or nothing while it isn't there. */
export type Moment = { marked: number | null; ask?: CSSProperties; quote?: CSSProperties; typed: string; focused: boolean; sent?: CSSProperties; sentLater?: CSSProperties; pasted?: CSSProperties; pressed: boolean };

export function Chat({ good, now: { marked, ask, quote, typed, focused, sent, sentLater, pasted, pressed } }: { good: boolean; now: Moment }) {
  const answer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const clear = () => (good ? outline.show(null) : CSS.highlights.delete("marked"));
    if (marked === null) return void clear();
    const walk = document.createTreeWalker(answer.current!.querySelector(".katex-html")!, NodeFilter.SHOW_TEXT), letters: Node[] = [];
    while (walk.nextNode()) if (/[^\s\u200b]/u.test(walk.currentNode.nodeValue!)) letters.push(walk.currentNode);
    const last = letters[Math.round(marked * (letters.length - 1))]!, range = document.createRange();
    range.setStart(letters[0]!, 0);
    range.setEnd(last, last.nodeValue!.length);
    if (good) outline.show(range);
    else CSS.highlights.set("marked", new Highlight(range));
  });
  return (
    <div className="chat">
      <Formula ref={answer} name={ITEM.answer} className="chat-answer" />
      {ask && <span className="chat-ask" style={ask}>Ask ChatGPT</span>}
      <div className="chat-sent">
        {sent && <div className="chip" style={sent}><Quote good={good} /></div>}
        {sent && <div className="chat-bubble" style={sentLater}>{ITEM.ask}</div>}
      </div>
      <div className="composer">
        {quote && <div className="chip" style={{ margin: "0 2px 4px", ...quote }}><Quote good={good} /></div>}
        <div className="composer-text">
          {pasted
            ? <div style={pasted}>{good ? <MathBox name={ITEM.quote} /> : <div className="box">{codeOf(ITEM.quote)}</div>}</div>
            : <div className="box">{typed || focused ? <>{typed}<i className="caret" /></> : <span className="hint">Ask ChatGPT</span>}</div>}
        </div>
        <div style={{ "--send": pressed ? 0.92 : 1 } as CSSProperties} className="film-row"><ComposerRow /></div>
      </div>
    </div>
  );
}
