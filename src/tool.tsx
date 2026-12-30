import { useState } from "react";
import { Chat, Today } from "@/chat";
import { Button } from "@/components/ui/action-button";

/** Who does it, and what you get from it in two or three words. Grey cross for how it is today, green check for this project. */
export function Tag({ good, name, note }: { good?: boolean; name: string; note: string }) {
  return (
    <div className="flex h-9 w-fit items-center gap-2 rounded-full bg-white pr-4 pl-3 text-[14px] font-medium whitespace-nowrap ring-1 ring-black/8 max-sm:h-8 max-sm:text-[13px]">
      <svg viewBox="0 0 36 36" className="size-4" fill="none" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" stroke="#fff" aria-hidden="true"><circle cx="18" cy="18" r="18" fill={good ? "#1f9d57" : "#a3a4aa"} stroke="none" /><path d={good ? "m10.8 18.7 5.4 5.2 9.4-11.3" : "m12.5 12.5 11 11m0-11-11 11"} /></svg>
      <span>{name} <span className="font-normal text-muted-foreground">{note}</span></span>
    </div>
  );
}

/** The same chat twice, with the formula already pasted. Both can be used: the left one is the browser as it is, the right one runs pastemath. */
export function Tool({ paper = true }: { paper?: boolean }) {
  const [round, setRound] = useState(0);
  const sides = [{ name: "ChatGPT", note: "copy-paste breaks" }, { name: "pastemath", note: "copy-paste works", good: true }];
  return (
    <div className={paper ? "paper rounded-[28px] px-3 pt-6 pb-5 ring-1 ring-black/6 sm:px-10 sm:pt-9 sm:pb-7 lg:px-20" : undefined}>
      <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:gap-x-10">
        {columns(sides, round)}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center text-[14px] text-muted-foreground">
        <p className={paper ? "rounded-full bg-white px-1" : undefined}>Try it: copy the answer and paste it into both boxes.</p>
        <Button size="md" onClick={() => setRound(round + 1)}>Clear both</Button>
      </div>
    </div>
  );
}

const columns = (sides: { name: string; note: string; good?: boolean }[], round: number) => sides.map((side) => {
  const chat = <div className="h-[372px] rounded-2xl shadow-[0_0_0_1px_rgb(0_0_0/0.08)]"><Chat key={round} good={side.good} empty={round > 0} /></div>;
  return (
    <div key={side.name} className="grid min-w-0 content-start justify-items-center gap-3">
      <Tag {...side} />
      {side.good ? <div className="w-full">{chat}</div> : <Today className="w-full">{chat}</Today>}
    </div>
  );
});
