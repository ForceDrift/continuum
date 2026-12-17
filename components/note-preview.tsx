"use client";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { findAndReplace } from "mdast-util-find-and-replace";
import type { NoteItem } from "./note-cards";
import styles from "./notes.module.css";

function wikiLinks() {
  return (tree: Parameters<typeof findAndReplace>[0]) => {
    findAndReplace(
      tree,
      [
        /\[\[([^\]\n]+)\]\]/g,
        (_, name: string) => ({
          type: "link" as const,
          url: "#note-" + encodeURIComponent(name.trim()),
          children: [{ type: "text" as const, value: name.trim() }],
        }),
      ],
      { ignore: ["link", "linkReference"] },
    );
  };
}

export default function NotePreview<T extends NoteItem>({
  text,
  items,
  open,
}: {
  text: string;
  items: T[];
  open: (item: T) => void;
}) {
  return (
    <div className={styles.reading}>
      {text.trim() ? (
        <Markdown
          skipHtml
          remarkPlugins={[gfm, wikiLinks]}
          components={{
            a({ href, children }) {
              if (href?.startsWith("#note-")) {
                const matches = items.filter(
                  (i) => "#note-" + encodeURIComponent(i.title) === href,
                );
                return matches.length === 1 ? (
                  <button
                    className={styles.wiki}
                    onClick={() => open(matches[0])}
                  >
                    {children}
                  </button>
                ) : (
                  <span
                    title={
                      matches.length
                        ? "Multiple notes have this title"
                        : "No matching note"
                    }
                    className={styles.unresolved}
                  >
                    {children}
                  </span>
                );
              }
              return href && /^(https?:|mailto:)/i.test(href) ? (
                <a href={href} target="_blank" rel="noreferrer">
                  {children}
                </a>
              ) : (
                <span>{children}</span>
              );
            },
            img({ src, alt }) {
              return typeof src === "string" && /^https?:/i.test(src) ? (
                <a href={src} target="_blank" rel="noreferrer">
                  {alt || "Open image"}
                </a>
              ) : (
                <span>{alt}</span>
              );
            },
          }}
        >
          {text}
        </Markdown>
      ) : (
        <p className={styles.hint}>Your formatted note will appear here.</p>
      )}
    </div>
  );
}
