import "./globals.css";
import { launchCSS, launchLogo, launchScript } from "../lib/launch.mjs";
import { themeCSS, themes } from "../lib/themes";
export const metadata = {
  title: "Continuum",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/logo.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="Default" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCSS + launchCSS }} />
        <script
          dangerouslySetInnerHTML={{
            __html: launchScript(themes),
          }}
        />
      </head>
      <body>
        <div
          className="launch-screen"
          role="status"
          aria-label="Opening Continuum"
          dangerouslySetInnerHTML={{ __html: launchLogo }}
        />
        {children}
      </body>
    </html>
  );
}
