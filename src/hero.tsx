import { GithubLogo } from "@phosphor-icons/react";
import { useEffect, useState, type Ref } from "react";
import { Bars, Board, Graph, Paper } from "@/backgrounds";
import { CopyButton } from "@/components/copy-button";
import { Segmented } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { INSTALL, PROMPT, REPO } from "@/setup";
import { Lens } from "@/lens";
import { Morph } from "@/morph";
import { Tool } from "@/tool";

type HeroProps = { github: Ref<HTMLAnchorElement> };

function Words({ github }: HeroProps) {
  return (
    <div className="mx-auto max-w-[780px] pt-4 pb-5 text-center sm:pt-14 sm:pb-10">
      <h1 className="text-[31px] leading-[1.08] tracking-[-0.035em] sm:text-[38px] lg:text-[48px]">Math stays math when you quote or paste it</h1>
      <p className="hero-quiet mx-auto mt-4 max-w-[600px] text-[17px] leading-normal text-balance text-muted-foreground">In ChatGPT it turns into code. pastemath is a free library for AI chats that use KaTeX.</p>
      <div className="mx-auto mt-6 grid w-fit grid-cols-[auto_auto] justify-center gap-2">
        <a ref={github} className="button button-dark" href={REPO}><GithubLogo weight="fill" className="size-4" aria-hidden="true" />GitHub</a>
        <CopyButton className="button" text={PROMPT}>Setup prompt</CopyButton>
        <CopyButton className="button-dashed col-span-2 gap-3 max-sm:hidden" text={INSTALL}><code className="font-mono text-[13px]">{INSTALL}</code></CopyButton>
      </div>
    </div>
  );
}

const wide = "mx-auto max-w-[1182px] px-4 sm:px-6";

/** What can be behind the hero. The words and the chats are always the same. `whole` goes on around the chats, the others end where the chats begin. */
const backgrounds = [{ Back: Lens }, { Back: Morph }, { Back: Graph }, { Back: Board, whole: true, className: "on-board" }, { Back: Paper, whole: true }, { Back: Bars }];

/** ?hero=2 shows the second background and a small switch, without it the page has the first. */
export function useHero() {
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    const asked = Number(new URLSearchParams(location.search).get("hero"));
    if (backgrounds[asked - 1]) setPick(asked);
  }, []);
  const choose = (n: number) => { setPick(n); history.replaceState(null, "", `?hero=${n}`); };
  return { pick, choose, shown: pick ?? 1 };
}

export function Chooser({ pick, choose }: { pick: number | null; choose: (n: number) => void }) {
  if (pick === null) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-full bg-white p-1 shadow-[0_0_0_1px_rgb(0_0_0/0.08),0_8px_30px_rgb(0_0_0/0.16)]">
      <Segmented label="Background" size="md" value={String(pick)} onValueChange={(v) => choose(Number(v))} options={backgrounds.map((_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
    </div>
  );
}

/** The real thing, running. */
export function Hero({ shown, github }: HeroProps & { shown: number }) {
  const { Back, whole, className } = backgrounds[shown - 1]!;
  return (
    <section id="top" className={cn("relative isolate overflow-x-clip", className)}>
      {whole && <Back />}
      <div className="relative">
        {!whole && <Back />}
        <div className={wide}><Words github={github} /></div>
      </div>
      <div className={wide}>
        <div id="try" role="group" aria-label="Try pastemath"><Tool /></div>
        <p className="hero-quiet mx-auto mt-3 max-w-[620px] text-center text-[13px] text-balance text-muted-foreground">Made to look like ChatGPT, signed in, on 1 January 2027. pastemath works in the chat you build, not in ChatGPT.</p>
      </div>
    </section>
  );
}
