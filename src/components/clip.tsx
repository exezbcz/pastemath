import { useEffect, useRef } from "react";
import { asset, cn } from "@/lib/utils";

/**
 * A silent loop from public/media that behaves like a picture: nothing to press, pause or select.
 * It plays only while it is on screen, and lies over its own still, so a browser's play button never shows.
 */
export function Clip({ name, label, className }: { name: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current!, calm = matchMedia("(prefers-reduced-motion: reduce)");
    let near = false;
    video.muted = true;
    // Playing can fail in Low Power Mode. The still stays, and the next touch tries again.
    const play = () => { if (near && !calm.matches && !document.hidden && video.paused) void video.play().catch(() => {}); };
    const show = () => { video.style.opacity = video.paused ? "0" : "1"; };
    const watch = new IntersectionObserver(([entry]) => { near = entry!.isIntersecting; if (near) play(); else video.pause(); }, { rootMargin: "120px" });
    watch.observe(video);
    for (const event of ["playing", "pause"]) video.addEventListener(event, show);
    for (const event of ["visibilitychange", "pointerup", "touchend"]) document.addEventListener(event, play);
    return () => { watch.disconnect(); for (const event of ["visibilitychange", "pointerup", "touchend"]) document.removeEventListener(event, play); };
  }, []);
  return (
    <div className={cn("relative select-none [-webkit-touch-callout:none] *:pointer-events-none *:w-full", className)}>
      <img src={asset(`media/${name}.jpg`)} width={1280} height={960} loading="lazy" decoding="async" className="block h-auto" alt={label} />
      <video ref={ref} className="absolute inset-0 h-full opacity-0" muted loop playsInline disablePictureInPicture preload="none" src={asset(`media/${name}.mp4`)} aria-label={label} />
    </div>
  );
}
