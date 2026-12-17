import "./globals.css";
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
        <style dangerouslySetInnerHTML={{ __html: themeCSS }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `try {const theme = localStorage.getItem("continuum.theme"); if (${JSON.stringify(themes)}.includes(theme)) document.documentElement.dataset.theme = theme} catch {}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
