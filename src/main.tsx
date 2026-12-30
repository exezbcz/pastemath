import "./site.css";
import { hydrateRoot } from "react-dom/client";
import { Page } from "@/page";

hydrateRoot(document.getElementById("root")!, <Page />);

/** Vercel counts visits on ondrejpulc.com, so Ondra can ask how many. Copies of the page elsewhere have no counter to load. */
if (/(^|\.)ondrejpulc\.com$/.test(location.hostname)) {
  const counter = document.createElement("script");
  counter.src = "/_vercel/insights/script.js";
  document.head.append(counter);
}
