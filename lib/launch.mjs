import { readFileSync } from "node:fs";

// Both the offline Mac launch screen and the first server render use the
// actual brand artwork. Keep the paths inline so each blade can animate.
export const launchLogo = readFileSync("public/logo.svg", "utf8");
export const launchCSS = readFileSync("app/launch.css", "utf8");
export function launchScript(themes) {
  return `(() => {
    const root = document.documentElement;
    try {
      const theme = localStorage.getItem("continuum.theme");
      if (${JSON.stringify(themes)}.includes(theme)) root.dataset.theme = theme;
    } catch {}
    // Continue the animation when WebKit navigates from the offline screen.
    const elapsed = Date.now() - window.continuumLaunchTime;
    if (elapsed > 0 && elapsed < 120000)
      root.style.setProperty("--launch-elapsed", elapsed + "ms");
  })()`;
}
