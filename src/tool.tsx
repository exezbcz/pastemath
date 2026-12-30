import { Panel, Shell } from "@/components/ui/surface";

/** Who does it, and what you get from it in two or three words. Grey cross for how it is today, green check for this project. */
export function Tag({ good, name, note }: { good?: boolean; name: string; note: string }) {
  return (
    <div className="flex h-9 w-fit items-center gap-2 rounded-full bg-white pr-4 pl-3 text-[14px] font-medium whitespace-nowrap ring-1 ring-black/8 max-sm:h-8 max-sm:text-[13px]">
      <svg viewBox="0 0 36 36" className="size-4" fill="none" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" stroke="#fff" aria-hidden="true"><circle cx="18" cy="18" r="18" fill={good ? "#1f9d57" : "#a3a4aa"} stroke="none" /><path d={good ? "m10.8 18.7 5.4 5.2 9.4-11.3" : "m12.5 12.5 11 11m0-11-11 11"} /></svg>
      <span>{name} <span className="font-normal text-muted-foreground">{note}</span></span>
    </div>
  );
}

/**
 * The thing itself, twice, already showing the result: how it is today and with this project. People can use both.
 * Everything you can press or type in is a TUFFUI component. If a finger can't do it, show the film on phones instead.
 */
export function Tool() {
  return (
    <div className="grid gap-x-3 gap-y-6 sm:grid-cols-2">
      {[{ name: "REPLACE", note: "what goes wrong" }, { name: "pastemath", note: "what you get", good: true }].map((side) => (
        <div key={side.name} className="grid min-w-0 justify-items-center gap-3">
          <Tag {...side} />
          <Shell className="w-full"><Panel className="grid h-[420px] place-items-center text-muted-foreground">REPLACE: the real thing</Panel></Shell>
        </div>
      ))}
    </div>
  );
}
