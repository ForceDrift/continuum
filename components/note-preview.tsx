"use client";
import { useState, isValidElement, type ReactNode } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { findAndReplace } from "mdast-util-find-and-replace";
import { Check, Copy, FileDown, ExternalLink } from "lucide-react";
import "katex/dist/katex.min.css";
import {
  isImagePath,
  parseWikiSpec,
  resolveNoteTarget,
  slugifyHeading,
} from "../lib/note-links.mjs";
import type { NoteItem } from "./note-cards";
import styles from "./notes.module.css";

function extractFrontmatter(markdown: string) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return { props: [] as [string, string][], body: markdown };
  const props: [string, string][] = [];
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (kv && kv[2].trim()) {
      props.push([kv[1], kv[2].trim().replace(/^["']|["']$/g, "")]);
    }
  }
  return { props, body: markdown.slice(match[0].length) };
}

function wikiLinks() {
  return (tree: Parameters<typeof findAndReplace>[0]) => {
    findAndReplace(
      tree,
      [
        /(!?)\[\[([^\]\n]+)\]\]/g,
        (full: string, bang: string, raw: string) => {
          const { target, heading, alias, display } = parseWikiSpec(raw);
          if (!target && !heading) return full;
          if (bang === "!") {
            if (isImagePath(target)) {
              const width = /^\d+$/.test(alias) ? alias : undefined;
              return {
                type: "image" as const,
                url: "#asset-" + encodeURIComponent(target),
                alt: width ? target : alias || target,
                title: width,
              };
            }
            if (/\.[a-z0-9]{1,8}$/i.test(target)) {
              return {
                type: "link" as const,
                url: "#asset-" + encodeURIComponent(target),
                children: [{ type: "text" as const, value: display }],
              };
            }
          }
          const hash = heading ? "#" + encodeURIComponent(heading) : "";
          return {
            type: "link" as const,
            url: "#note-" + encodeURIComponent(target) + hash,
            children: [{ type: "text" as const, value: display }],
          };
        },
      ],
      { ignore: ["link", "linkReference", "code", "inlineCode"] },
    );
  };
}

function textFromChildren(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number")
    return String(children);
  if (Array.isArray(children)) return children.map(textFromChildren).join("");
  if (isValidElement<{ children?: ReactNode }>(children)) {
    return textFromChildren(children.props.children);
  }
  return "";
}

function buildAssetUrl(
  rawPath: string,
  noteId: string,
  download = false,
): string {
  let clean = rawPath;
  try {
    clean = decodeURIComponent(rawPath);
  } catch {}
  const params = new URLSearchParams({ path: clean, noteId });
  if (download) params.set("download", "1");
  return "/api/note-assets?" + params.toString();
}

function isRelativePath(url = "") {
  return (
    !!url &&
    !/^(https?:|mailto:|data:|blob:|#|\/)/i.test(url) &&
    !url.startsWith("//")
  );
}

function CodeBlock({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  let lang = "";
  let codeText = "";

  if (isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    const match = (children.props.className || "").match(/language-([a-z0-9_+-]+)/i);
    if (match) lang = match[1];
    codeText = textFromChildren(children.props.children);
  } else {
    codeText = textFromChildren(children);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(codeText.replace(/\n$/, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  }

  return (
    <div className={styles.codeblock}>
      <div className={styles.codebar}>
        <span>{lang || "code"}</span>
        <button
          type="button"
          className={styles.copybtn}
          onClick={copy}
          aria-label="Copy code"
          title="Copy code"
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className={className}>{children}</pre>
    </div>
  );
}

function NoteImage({
  src,
  alt,
  title,
  noteId,
}: {
  src?: string;
  alt?: string;
  title?: string;
  noteId: string;
}) {
  const [broken, setBroken] = useState(false);
  if (!src) return <span>{alt}</span>;

  let resolvedSrc = "";
  if (src.startsWith("#asset-")) {
    resolvedSrc = buildAssetUrl(src.slice(7), noteId);
  } else if (isRelativePath(src)) {
    resolvedSrc = buildAssetUrl(src, noteId);
  } else if (/^https?:/i.test(src)) {
    resolvedSrc = src;
  } else {
    return <span>{alt}</span>;
  }

  let cleanAlt = alt || "";
  let width: number | undefined =
    title && /^\d+$/.test(title) ? Number(title) : undefined;
  const pipeSize = cleanAlt.match(/^(.*?)\|(\d{2,4})$/);
  if (pipeSize) {
    cleanAlt = pipeSize[1].trim();
    width = Number(pipeSize[2]);
  }

  if (broken) {
    return (
      <span className={styles.brokenImg}>
        Image not found: {cleanAlt || src}
      </span>
    );
  }

  return (
    <figure className={styles.figure}>
      <a href={resolvedSrc} target="_blank" rel="noreferrer">
        <img
          src={resolvedSrc}
          alt={cleanAlt}
          loading="lazy"
          style={width ? { maxWidth: `min(100%, ${width}px)` } : undefined}
          onError={() => setBroken(true)}
        />
      </a>
      {cleanAlt && !/\.[a-z0-9]{2,5}$/i.test(cleanAlt) && (
        <figcaption>{cleanAlt}</figcaption>
      )}
    </figure>
  );
}

export default function NotePreview<T extends NoteItem>({
  text,
  noteId,
  items,
  open,
  onCreateLink,
  onToggleTask,
}: {
  text: string;
  noteId: string;
  items: T[];
  open: (item: T, heading?: string) => void;
  onCreateLink?: (title: string) => void;
  onToggleTask?: (line: number) => void;
}) {
  const { props: frontmatter, body } = extractFrontmatter(text);

  function scrollToHeading(heading: string) {
    const slug = slugifyHeading(heading);
    if (!slug) return;
    const el = document.getElementById("note-heading-" + slug);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const headingComponent =
    (Tag: "h1" | "h2" | "h3" | "h4" | "h5" | "h6") =>
    ({ children }: { children?: ReactNode }) => {
      const slug = slugifyHeading(textFromChildren(children));
      return (
        <Tag id={slug ? "note-heading-" + slug : undefined}>{children}</Tag>
      );
    };

  return (
    <div className={styles.reading}>
      {frontmatter.length > 0 && (
        <div className={styles.frontmatter} aria-label="Note properties">
          {frontmatter.map(([key, value], index) => (
            <span key={key + index}>
              <b>{key}</b>
              {value}
            </span>
          ))}
        </div>
      )}
      {body.trim() ? (
        <Markdown
          skipHtml
          remarkPlugins={[gfm, remarkMath, wikiLinks]}
          rehypePlugins={[rehypeKatex, [rehypeHighlight, { ignoreMissing: true }]]}
          components={{
            h1: headingComponent("h1"),
            h2: headingComponent("h2"),
            h3: headingComponent("h3"),
            h4: headingComponent("h4"),
            h5: headingComponent("h5"),
            h6: headingComponent("h6"),
            pre({ children, className }) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            },
            table({ children }) {
              return (
                <div className={styles.tableWrap}>
                  <table>{children}</table>
                </div>
              );
            },
            input({ node, checked, type }) {
              if (type !== "checkbox") return <input type={type} />;
              const line = node?.position?.start?.line;
              return (
                <input
                  type="checkbox"
                  checked={!!checked}
                  disabled={!onToggleTask || !line}
                  aria-label="Toggle task item"
                  onChange={() => {
                    if (line && onToggleTask) onToggleTask(line);
                  }}
                />
              );
            },
            a({ href, children }) {
              if (href?.startsWith("#note-")) {
                const payload = href.slice(6);
                const hashIdx = payload.indexOf("#");
                const rawTarget =
                  hashIdx >= 0 ? payload.slice(0, hashIdx) : payload;
                const rawHeading =
                  hashIdx >= 0 ? payload.slice(hashIdx + 1) : "";
                let target = rawTarget;
                let heading = rawHeading;
                try {
                  target = decodeURIComponent(rawTarget);
                  heading = decodeURIComponent(rawHeading);
                } catch {}

                if (!target && heading) {
                  return (
                    <button
                      type="button"
                      className={styles.wiki}
                      onClick={() => scrollToHeading(heading)}
                    >
                      {children}
                    </button>
                  );
                }

                const resolved = resolveNoteTarget(target, items);
                if (resolved.status === "resolved" && resolved.match) {
                  const targetItem = resolved.match as T;
                  return (
                    <button
                      type="button"
                      className={styles.wiki}
                      title={`Open ${targetItem.title}`}
                      onClick={() => open(targetItem, heading || undefined)}
                    >
                      {children}
                    </button>
                  );
                }
                if (resolved.status === "ambiguous") {
                  return (
                    <span
                      title="Multiple notes share this title"
                      className={styles.unresolved}
                    >
                      {children}
                    </span>
                  );
                }
                if (onCreateLink) {
                  return (
                    <button
                      type="button"
                      className={styles.unresolved}
                      title={`No matching note — click to create "${target}"`}
                      onClick={() => onCreateLink(target)}
                    >
                      {children}
                    </button>
                  );
                }
                return (
                  <span title="No matching note" className={styles.unresolved}>
                    {children}
                  </span>
                );
              }

              if (href?.startsWith("#asset-")) {
                const assetHref = buildAssetUrl(href.slice(7), noteId, true);
                return (
                  <a
                    href={assetHref}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.attachmentLink}
                  >
                    <FileDown />
                    {children}
                  </a>
                );
              }

              if (href?.startsWith("#")) {
                const anchor = href.slice(1);
                return (
                  <button
                    type="button"
                    className={styles.wiki}
                    onClick={() => scrollToHeading(anchor)}
                  >
                    {children}
                  </button>
                );
              }

              if (href && isRelativePath(href)) {
                const [filePart, fragment] = href.split("#");
                const cleanFile = filePart.trim();
                if (/\.md$/i.test(cleanFile)) {
                  const resolved = resolveNoteTarget(cleanFile, items);
                  if (resolved.status === "resolved" && resolved.match) {
                    const targetItem = resolved.match as T;
                    return (
                      <button
                        type="button"
                        className={styles.wiki}
                        onClick={() =>
                          open(
                            targetItem,
                            fragment ? decodeURIComponent(fragment) : undefined,
                          )
                        }
                      >
                        {children}
                      </button>
                    );
                  }
                }
                return (
                  <a
                    href={buildAssetUrl(cleanFile, noteId, true)}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.attachmentLink}
                  >
                    <FileDown />
                    {children}
                  </a>
                );
              }

              return href && /^(https?:|mailto:)/i.test(href) ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.extLink}
                >
                  {children}
                  <ExternalLink />
                </a>
              ) : (
                <span>{children}</span>
              );
            },
            img({ src, alt, title }) {
              return (
                <NoteImage
                  src={typeof src === "string" ? src : undefined}
                  alt={alt}
                  title={title}
                  noteId={noteId}
                />
              );
            },
          }}
        >
          {body}
        </Markdown>
      ) : (
        <p className={styles.hint}>Your formatted note will appear here.</p>
      )}
    </div>
  );
}
