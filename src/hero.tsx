import { GithubLogo } from "@phosphor-icons/react";
import { useEffect, useState, type Ref } from "react";
import { CopyButton } from "@/components/copy-button";
import { Segmented } from "@/components/ui/segmented-control";
import { INSTALL, PROMPT, REPO } from "@/setup";
import { Tool } from "@/tool";

type HeroProps = { github: Ref<HTMLAnchorElement> };

function Words({ github }: HeroProps) {
  return (
    <div className="mx-auto max-w-[780px] pt-12 pb-10 text-center sm:pt-14">
      <h1 className="text-[34px] leading-[1.08] tracking-[-0.035em] sm:text-[38px] lg:text-[48px]">REPLACE: the result, in six words</h1>
      <p className="mx-auto mt-4 max-w-[600px] text-[17px] leading-normal text-balance text-muted-foreground">REPLACE: pastemath is one sentence that says exactly what it is.</p>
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
    </section>
  );
}

/** The best one is first, and that is the page. The others are for Ondra to choose from: ?hero=2 shows the second and a small switch. */
const heroes = [Live];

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
