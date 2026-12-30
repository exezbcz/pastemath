import katex from "katex";
import "katex/dist/katex.min.css";
import { useLayoutEffect, useRef } from "react";
import { readRange } from "../src/copy";
import { Outline } from "../src/outline";
import { pastemath } from "../src/pastemath";
import "./chat.css";

pastemath({ outline: false });
/** The film has no real selection, because a page can only have one. It hands its range to the same outline. */
const outline = new Outline();

/** An answer with its formulas inside the sentence, as ChatGPT writes them. */
const ANSWER = "<b>Pythagoras:</b> $a^2+b^2=c^2$, so $c=\\sqrt{a^2+b^2}$.";
const html = ANSWER.replace(/\$([^$]+)\$/gu, (_, tex: string) => katex.renderToString(tex));
/** What a rich text box like ChatGPT's gets from the same copy, letter by letter. Measured with a real mouse, Cmd+C and Cmd+V, the same in Chrome and WebKit. */
const BROKEN = "Pythagoras: a2+b2=c2a2+b2=c2, so c=a2+b2c=a2+b2.";

/** `reach` is where the mouse is while it selects, in the chat's own pixels. The browser itself says which letters that takes. */
export function Chat({ fixed, reach, pasted, focused }: { fixed: boolean; reach: [number, number] | null; pasted: boolean; focused: boolean }) {
  const answer = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const text = answer.current!, chat = text.closest(".chat")!;
    const box = chat.getBoundingClientRect(), by = box.width / parseFloat(getComputedStyle(chat).width);
    const end = reach && document.caretPositionFromPoint(box.left + reach[0] * by, box.top + reach[1] * by);
    if (!end || !text.contains(end.offsetNode)) return void (fixed ? outline.show(null) : CSS.highlights.delete("marked"));
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(end.offsetNode, end.offset);
    if (fixed) outline.show(range);
    else CSS.highlights.set("marked", new Highlight(range));
  });
  const area = useRef<HTMLTextAreaElement>(null);
  // The right side is the real thing: what pastemath copies, pasted into a real textarea
  useLayoutEffect(() => {
    const box = area.current;
    if (!box || !pasted) return;
    const range = document.createRange();
    range.selectNodeContents(answer.current!);
    const copy = readRange(range)!;
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", copy.text);
    clipboardData.setData("text/html", copy.html);
    box.focus();
    box.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    return () => { box.value = ""; };
  }, [pasted]);
  return (
    <div className="chat">
      <div className="answer">
        <p ref={answer} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      <div className="composer">
        <div className="text">{fixed ? <textarea ref={area} rows={1} placeholder={focused ? "" : "Ask ChatGPT"} aria-label="Message" /> : <div className={pasted ? "plain" : "plain empty"}>{pasted ? BROKEN : focused ? " " : "Ask ChatGPT"}</div>}</div>
        <div className="row">
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="#0d0d0d" strokeWidth="1.9" strokeLinecap="round"><path d="M11 3v16M3 11h16" /></svg>
          <span style={{ flex: 1 }} />
          <svg width="20" height="24" viewBox="0 0 20 24" fill="none" stroke="#0d0d0d" strokeWidth="1.8" strokeLinecap="round"><rect x="6" y="2" width="8" height="13" rx="4" /><path d="M2.5 11.5a7.5 7.5 0 0 0 15 0M10 19v3" /></svg>
          <span className="send" style={{ background: pasted ? "#3b82f6" : "#a3c4fb" }}><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 16.5v-13M4.5 9 10 3.5 15.5 9" /></svg></span>
        </div>
      </div>
    </div>
  );
}
