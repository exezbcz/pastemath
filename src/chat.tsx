import "katex/dist/katex.min.css";
import "./chat.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent as Paste, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { readRange } from "./copy";
import { split } from "./formula";
import formulas from "./formulas.json";
import { drawMath, pastemath, selectedText } from "./pastemath";

export type Name = keyof typeof formulas;

/** Switches pastemath on, for the whole page. It is on before the effects of the boxes in it, which paste. */
export const usePastemath = () => useLayoutEffect(() => pastemath(), []);

/** KaTeX's own output, made by scripts/formulas.mjs. */
export function Formula({ name, className, ref }: { name: Name; className?: string; ref?: RefObject<HTMLDivElement | null> }) {
  return <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: formulas[name].html }} />;
}

/** What a rich text editor keeps of a copy: the text, and an empty line between paragraphs. The same as ProseMirror, letter by letter, in Chrome and in WebKit. */
const textOf = (html: string) => {
  const page = new DOMParser().parseFromString(html, "text/html");
  page.querySelectorAll("annotation").forEach((a) => a.remove());
  page.querySelectorAll("p, div").forEach((block) => { block.prepend("\n\n"); block.append("\n\n"); });
  return (page.body.textContent ?? "").replace(/\s*\n\s*\n\s*/gu, "\n\n").trim();
};

/** A text box as it is today. It takes a paste like a rich text editor. */
export function TodayBox({ name, placeholder = "", className }: { name?: Name; placeholder?: string; className?: string }) {
  const paste = (event: Paste) => {
    event.preventDefault();
    const html = event.clipboardData.getData("text/html");
    document.execCommand("insertText", false, html ? textOf(html) : event.clipboardData.getData("text/plain"));
  };
  return <div className={cn("box", className)} contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Message, without pastemath" data-placeholder={placeholder} spellCheck={false} onPaste={paste}>{name && codeOf(name)}</div>;
}

/** LaTeX the way ChatGPT writes it where it doesn't draw it: in a copy, a quote, the box and a sent message. */
const asCode = (text: string) => split(text).map((part) => typeof part === "string" ? part : part.display ? `\\[${part.tex}\\]` : `\\(${part.tex}\\)`).join("");
export const codeOf = (name: Name) => asCode(formulas[name].text);

/** Here pastemath is off, so selecting and copying are the browser's own. */
export const Today = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={className} data-pastemath="off">{children}</div>;

/** A real textarea with a formula already pasted into it, by pastemath and through its own copy. */
export function MathBox({ name, placeholder, className, label = "Message, with pastemath", onText }: { name?: Name; placeholder?: string; className?: string; label?: string; onText?: (text: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null), source = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!name) return;
    const range = document.createRange();
    range.selectNodeContents(source.current!);
    const copy = readRange(range)!, clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", copy.text);
    clipboardData.setData("text/html", copy.html);
    area.current!.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, [name]);
  return (
    <>
      {name && <div hidden><Formula ref={source} name={name} /></div>}
      <textarea ref={area} className={cn("box", className)} rows={1} placeholder={placeholder} aria-label={label} spellCheck={false} onInput={(e) => onText?.(e.currentTarget.value)} />
    </>
  );
}

/** A quote or a sent message. On the right its LaTeX is drawn by pastemath. */
function Words({ text, good }: { text: string; good?: boolean }) {
  const words = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { if (good) drawMath(text, words.current!); else words.current!.textContent = text; }, [text, good]);
  return <span ref={words} />;
}

export const Chip = ({ children }: { children: React.ReactNode }) => (
  <>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.500 2.500h7a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9.800L8 13.300 6.200 11.500H4.500a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2ZM5.300 5.700h5.400M5.300 8.300h3.400" /></svg>
    <span className="chip-text">{children}</span>
  </>
);

/** What is selected in an answer, and where the button for it goes. It waits for the end of a drag, as ChatGPT does. */
function useSelected(answer: RefObject<HTMLElement | null>) {
  const [at, setAt] = useState<{ x: number; y: number }>();
  useEffect(() => {
    const abort = new AbortController(), { signal } = abort;
    let down = false;
    const place = () => {
      const now = getSelection(), inside = (node?: Node | null) => !!node && answer.current!.contains(node);
      if (down) return;
      if (!now?.rangeCount || now.isCollapsed || !inside(now.anchorNode) || !inside(now.focusNode)) return setAt(undefined);
      const box = now.getRangeAt(0).getBoundingClientRect(), chat = answer.current!.parentElement!.getBoundingClientRect();
      setAt({ x: box.left - chat.left, y: box.top - chat.top });
    };
    addEventListener("pointerdown", () => (down = true), { signal, capture: true });
    for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => { down = false; place(); }, { signal, capture: true });
    document.addEventListener("selectionchange", place, { signal });
    return () => abort.abort();
  }, [answer]);
  return at;
}

export const ComposerRow = ({ onSend }: { onSend?: () => void }) => (
  <div className="composer-row">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="#0d0d0d" strokeWidth="1.9" strokeLinecap="round"><path d="M11 3v16M3 11h16" /></svg>
    <span className="flex-1" />
    <svg aria-hidden="true" width="18" height="22" viewBox="0 0 20 24" fill="none" stroke="#0d0d0d" strokeWidth="1.8" strokeLinecap="round"><rect x="6" y="2" width="8" height="13" rx="4" /><path d="M2.5 11.5a7.5 7.5 0 0 0 15 0M10 19v3" /></svg>
    <button type="button" className="composer-send" aria-label="Send" onClick={onSend}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 16.5v-13M4.5 9 10 3.5 15.5 9" /></svg></button>
  </div>
);

type Message = { quote?: string; text: string };

/** An answer, a message that was sent with a quote, and the box for the next one. */
export function Chat({ good, empty }: { good?: boolean; empty?: boolean }) {
  const answer = useRef<HTMLDivElement>(null), composer = useRef<HTMLDivElement>(null);
  const [sent, setSent] = useState<Message>(), [quote, setQuote] = useState<string>();
  const at = useSelected(answer);
  const box = () => composer.current!.querySelector<HTMLElement>("textarea, .box")!;
  // A click beside the text, too, is a click into the box
  const focus = useCallback((e: React.MouseEvent) => { if (!e.currentTarget.contains(document.activeElement)) e.currentTarget.querySelector<HTMLElement>("[contenteditable='plaintext-only'], textarea")!.focus(); }, []);
  const ask = () => {
    const text = selectedText();
    getSelection()!.removeAllRanges();
    setQuote(good ? text : asCode(text));
    // pastemath lays its own field over the textarea, and that one takes the focus then
    (composer.current!.querySelector<HTMLElement>("[data-pastemath=field]") ?? box()).focus({ preventScroll: true });
  };
  const send = () => {
    const field = box(), text = (field instanceof HTMLTextAreaElement ? field.value : field.innerText).trim();
    if (!text && !quote) return;
    setSent({ quote, text });
    setQuote(undefined);
    if (field instanceof HTMLTextAreaElement) field.value = "";
    else field.replaceChildren();
  };
  const keys = (e: React.KeyboardEvent) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } };
  const copy = (e: Paste) => { if (good || !answer.current!.contains(e.target as Node)) return; e.clipboardData.setData("text/plain", asCode(selectedText())); e.preventDefault(); };
  const start = !sent && !empty;
  return (
    <div className="chat" onCopy={copy}>
      <Formula ref={answer} name="answer" className="chat-answer" />
      {at && <button type="button" className="chat-ask" style={{ left: at.x, top: at.y }} onMouseDown={(e) => e.preventDefault()} onClick={ask}>Ask ChatGPT</button>}
      <div className="chat-sent">
        {start && <div className="chip"><Chip>{good ? <Formula name="quote" /> : codeOf("quote")}</Chip></div>}
        {sent?.quote && <div className="chip"><Chip><Words text={sent.quote} good={good} /></Chip></div>}
        {(start || sent?.text) && <div className="chat-bubble">{start ? "What is h?" : <Words text={sent!.text} good={good} />}</div>}
      </div>
      <div ref={composer} className="composer" onClick={focus}>
        {quote !== undefined && <button type="button" className="chip" aria-label="Remove the quote" title="Remove the quote" onClick={() => setQuote(undefined)}><Chip><Words text={quote} good={good} /></Chip></button>}
        <div className="composer-text" onKeyDown={keys}>{good ? <MathBox name={empty ? undefined : "quote"} placeholder="Ask ChatGPT" /> : <TodayBox name={empty ? undefined : "quote"} placeholder="Ask ChatGPT" />}</div>
        <ComposerRow onSend={send} />
      </div>
    </div>
  );
}
