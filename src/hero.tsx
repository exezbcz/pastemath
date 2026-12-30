import { GithubLogo } from "@phosphor-icons/react";
import { useEffect, useState, type Ref } from "react";
import { CopyButton } from "@/components/copy-button";
import { Segmented } from "@/components/ui/segmented-control";
import { INSTALL, PROMPT, REPO } from "@/setup";
import { Formula, MathBox, Today, TodayBox, type Name } from "@/chat";
import { Clip } from "@/components/clip";
import { Panel, Shell } from "@/components/ui/surface";
import { Tag, Tool } from "@/tool";

type HeroProps = { github: Ref<HTMLAnchorElement> };

function Words({ github }: HeroProps) {
  return (
    <div className="mx-auto max-w-[780px] pt-12 pb-10 text-center sm:pt-14">
      <h1 className="text-[34px] leading-[1.08] tracking-[-0.035em] sm:text-[38px] lg:text-[48px]">Copy and paste math without breaking it</h1>
      <p className="mx-auto mt-4 max-w-[600px] text-[17px] leading-normal text-balance text-muted-foreground">pastemath is a free JavaScript library that shows pasted formulas as real math in a text box.</p>
      {/* For a library. A tool that runs right below needs only GitHub. */}
      <div className="mx-auto mt-6 grid w-fit grid-cols-[auto_auto] justify-center gap-2">
        <a ref={github} className="button button-dark" href={REPO}><GithubLogo weight="fill" className="size-4" aria-hidden="true" />GitHub</a>
        <CopyButton className="button" text={PROMPT}>Setup prompt</CopyButton>
        <CopyButton className="button-dashed col-span-2 gap-3" text={INSTALL}><code className="font-mono text-[13px]">{INSTALL}</code></CopyButton>
      </div>
    </div>
  );
}

/** The real thing, running. If it can't run here, the film. If there is nothing to film, one made picture. */
function Live({ github }: HeroProps) {
  return (
    <section id="top" className="mx-auto max-w-[1182px] px-4 sm:px-6">
      <Words github={github} />
      <div id="try" role="group" aria-label="Try pastemath"><Tool /></div>
      <p className="mt-3 text-center text-[13px] text-muted-foreground">Made to look like chatgpt.com on 30 December 2026. ChatGPT does not use pastemath.</p>
    </section>
  );
}

/** The film, for people who only want to look. */
function Film({ github }: HeroProps) {
  return (
    <section id="top" className="mx-auto max-w-[1182px] px-4 sm:px-6">
      <Words github={github} />
      <Clip name="film" label="The same sentence with formulas is copied and pasted in two chats. In ChatGPT, a²+b²=c² turns into a2+b2=c2a2+b2=c2. With pastemath it stays a formula." className="mx-auto max-w-[980px] overflow-hidden rounded-[28px]" />
    </section>
  );
}

const boxed = "min-h-[104px] rounded-2xl bg-surface-inset px-5 py-4 sm:px-6";

/** Only the text boxes, large, under one formula. */
function Boxes({ github }: HeroProps) {
  return (
    <section id="top" className="mx-auto max-w-[1182px] px-4 sm:px-6">
      <Words github={github} />
      <div className="paper rounded-[28px] px-3 pt-8 pb-6 ring-1 ring-black/6 sm:px-10 lg:px-20">
        <Formula name="bell" className="mx-auto mb-8 w-fit rounded-2xl bg-white px-6 py-1 text-[22px] ring-1 ring-black/8 sm:text-[28px]" />
        <div className="grid gap-x-6 gap-y-6 md:grid-cols-2">
          <Today className="grid content-start justify-items-center gap-3"><Tag name="Today" note="pasted as junk" /><Shell><div className={boxed}><TodayBox name="bell" className="[--text:22px]" /></div></Shell></Today>
          <div className="grid content-start justify-items-center gap-3"><Tag good name="pastemath" note="pasted as math" /><Shell><div className={boxed}><MathBox name="bell" className="[--text:22px]" /></div></Shell></div>
        </div>
      </div>
    </section>
  );
}

/** Three formulas, each with what you get when you paste it. */
function Rows({ github }: HeroProps) {
  return (
    <section id="top" className="mx-auto max-w-[1182px] px-4 sm:px-6">
      <Words github={github} />
      <Shell>
        <div className="hidden grid-cols-3 px-5 pt-1.5 pb-2.5 text-[14px] text-muted-foreground md:grid"><span>You copy</span><Tag name="Today" note="you paste this" /><Tag good name="pastemath" note="you paste this" /></div>
        <Panel className="divide-y px-5">
          {(["roots", "bell", "sum"] satisfies Name[]).map((name) => (
            <div key={name} className="grid items-center gap-x-6 gap-y-3 py-5 md:grid-cols-3">
              <Formula name={name} className="w-fit text-[18px]" />
              <Today><TodayBox name={name} className="[--text:17px]" /></Today>
              <MathBox name={name} className="[--text:15px]" />
            </div>
          ))}
        </Panel>
      </Shell>
    </section>
  );
}

/** The best one is first, and that is the page. The others are for Ondra to choose from: ?hero=2 shows the second and a small switch. */
const heroes = [Live, Film, Boxes, Rows];

export function useHero() {
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    const asked = Number(new URLSearchParams(location.search).get("hero"));
    if (heroes[asked - 1]) setPick(asked);
  }, []);
  const choose = (n: number) => { setPick(n); history.replaceState(null, "", `?hero=${n}`); scrollTo({ top: 0, behavior: "instant" }); };
  return { pick, choose, shown: pick ?? 1 };
}

export function Hero({ shown, github }: HeroProps & { shown: number }) {
  const Top = heroes[shown - 1]!;
  return <Top key={shown} github={github} />;
}

export function Chooser({ pick, choose }: { pick: number | null; choose: (n: number) => void }) {
  if (pick === null || heroes.length < 2) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-full bg-white p-1 shadow-[0_0_0_1px_rgb(0_0_0/0.08),0_8px_30px_rgb(0_0_0/0.16)]">
      <Segmented label="Hero" size="md" value={String(pick)} onValueChange={(v) => choose(Number(v))} options={heroes.map((_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
    </div>
  );
}
