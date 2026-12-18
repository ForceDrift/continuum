"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CirclePlus,
  GraduationCap,
  Layers3,
  Lightbulb,
  Maximize2,
  MessagesSquare,
  Minimize2,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { modules } from "../lib/model.mjs";
import { Brand } from "./brand";
import styles from "./assistant.module.css";

const suggestions = [
  {
    icon: CalendarCheck,
    label: "Plan my day",
    prompt: "Summarize my day, including tasks, bets and assignments.",
  },
  {
    icon: CalendarDays,
    label: "Summarize what’s due this week",
    prompt: "What’s due this week? Include completed items.",
  },
  {
    icon: GraduationCap,
    label: "Find upcoming assignments",
    prompt: "What assignments do I have coming up?",
  },
  {
    icon: ChartNoAxesCombined,
    label: "Review my progress",
    prompt: "Summarize my progress across the workspace this week.",
  },
  {
    icon: Layers3,
    label: "Review active projects",
    prompt: "How are my active projects going?",
  },
  {
    icon: Lightbulb,
    label: "Capture a research idea",
    draft: "Add a research idea about ",
  },
  { icon: CirclePlus, label: "Create a task", draft: "Add a task to " },
];
type Entry = {
  id: string;
  kind: keyof typeof modules;
  title: string;
  date: string;
  done: boolean;
};
type RequestData = {
  requestId: string;
  message: string;
  scope?: string;
  readOnly: boolean;
  history: { user: string; answer: string }[];
};
type Turn = {
  user: string;
  answer: string;
  ids: string[];
  provider?: string;
  scope?: string;
  retry?: RequestData;
};
type Chat = { turns: Turn[]; draft: string };
const empty = { turns: [], draft: "" };

export function Assistant({
  visible,
  close,
  settings,
  agent,
  items,
  open,
  refresh,
}: {
  visible: boolean;
  close: () => void;
  settings: () => void;
  agent?: { provider: string; model: string };
  items: Entry[];
  open: (id: string) => void;
  refresh: () => Promise<boolean>;
}) {
  const [chats, setChats] = useState<Chat[]>([empty]);
  const [index, select] = useState(0);
  const [expanded, expand] = useState(false);
  const [more, showMore] = useState(false);
  const [banner, setBanner] = useState(true);
  const [scope, setScope] = useState("");
  const [readOnly, setReadOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const history = useRef<HTMLDetailsElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const { turns, draft } = chats[index];

  useEffect(() => {
    if (!visible) return;
    previous.current = document.activeElement as HTMLElement;
    input.current?.focus({ preventScroll: true });
    return () => previous.current?.focus({ preventScroll: true });
  }, [visible]);
  useEffect(() => {
    if (visible && turns.length && scroll.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [visible, turns, busy]);

  function update(patch: Partial<Chat>) {
    setChats((list) =>
      list.map((chat, i) => (i === index ? { ...chat, ...patch } : chat)),
    );
  }
  function switchChat(i: number) {
    select(i);
    showMore(false);
    if (history.current) history.current.open = false;
    input.current?.focus();
  }
  function newChat() {
    if (turns.length || draft) {
      setChats([...chats, empty]);
      switchChat(chats.length);
    } else switchChat(index);
  }
  function fill(message: string) {
    update({ draft: message });
    input.current?.focus();
  }
  async function send(
    message: string,
    retry?: RequestData,
    askOnly = readOnly,
  ) {
    if (busy || !message.trim()) return;
    if (!agent) {
      fill(message);
      settings();
      return;
    }
    const base = retry ? turns.slice(0, -1) : turns;
    const data = retry
      ? { ...retry }
      : {
          requestId: crypto.randomUUID(),
          message: message.trim(),
          scope: scope || undefined,
          readOnly: askOnly,
          history: base
            .filter(
              (t) =>
                !t.retry && t.provider === agent.provider && t.scope === scope,
            )
            .slice(-6)
            .map(({ user, answer }) => ({ user, answer })),
        };
    const turn: Turn = {
      user: data.message,
      answer: "",
      ids: [],
      provider: agent.provider,
      scope,
    };
    if (
      retry &&
      (turns.at(-1)?.provider !== agent.provider ||
        turns.at(-1)?.scope !== scope)
    ) {
      data.history = [];
      data.scope = scope || undefined;
    }
    if (readOnly) data.readOnly = true;
    setBusy(true);
    update({ turns: [...base, turn], draft: retry ? draft : "" });
    try {
      const response = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "assistant", data }),
      });
      const value = await response.json();
      if (!response.ok) throw Error(value.error);
      if (value.created && !(await refresh()))
        throw Error(
          "Saved, but the dashboard couldn’t refresh. Retry to reload the entries.",
        );
      update({ turns: [...base, { ...turn, ...value }] });
    } catch (error) {
      update({
        turns: [
          ...base,
          {
            ...turn,
            retry: data,
            answer:
              error instanceof Error && !(error instanceof TypeError)
                ? error.message
                : "Couldn’t confirm a response. Retry to check this request.",
          },
        ],
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      role="complementary"
      aria-label="AI assistant"
      inert={!visible}
      className={styles.panel}
      data-expanded={expanded}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          if (history.current?.open) history.current.open = false;
          else close();
        }
      }}
    >
      <div className={styles.top}>
        <i className="mark" aria-hidden />
        <details
          ref={history}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget))
              e.currentTarget.open = false;
          }}
        >
          <summary aria-label="Chat history">
            <span>{turns[0]?.user || "New chat"}</span>
            <ChevronDown />
          </summary>
          <div className={styles.menu}>
            <small>Chats this session</small>
            {chats.map((chat, i) => (
              <button
                key={i}
                disabled={busy}
                aria-current={i === index}
                onClick={() => switchChat(i)}
              >
                {chat.turns[0]?.user || chat.draft || "New chat"}
              </button>
            ))}
          </div>
        </details>
        <button
          title="Assistant settings"
          aria-label="Assistant settings"
          onClick={settings}
        >
          {agent ? <Brand name={agent.provider} /> : <SlidersHorizontal />}
        </button>
        <button
          title="New chat"
          aria-label="New chat"
          disabled={busy}
          onClick={newChat}
        >
          <Plus />
        </button>
        <button
          className={styles.expand}
          title={expanded ? "Restore sidebar" : "Expand chat"}
          aria-label={expanded ? "Restore sidebar" : "Expand chat"}
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button
          title="Close assistant"
          aria-label="Close assistant"
          onClick={close}
        >
          <X />
        </button>
      </div>
      <div className={styles.scroll} ref={scroll}>
        {!turns.length ? (
          <div className={styles.intro}>
            <i className="mark" aria-hidden />
            <h2>I’m your AI Assistant, here to help you get things done</h2>
            <div className={styles.start}>
              <BookOpen />
              Get started
            </div>
            {suggestions
              .slice(0, more ? suggestions.length : 4)
              .map(({ icon: Icon, label, prompt, draft }) => (
                <button
                  key={label}
                  onClick={() =>
                    prompt ? send(prompt, undefined, true) : fill(draft!)
                  }
                >
                  <Icon />
                  {label}
                </button>
              ))}
            <button className={styles.more} onClick={() => showMore(!more)}>
              {more ? "View less" : "View more"}
            </button>
          </div>
        ) : (
          <div className={styles.messages} role="log" aria-live="polite">
            {turns.map((turn, i) => (
              <div key={i}>
                <div className={styles.user}>{turn.user}</div>
                <div className={styles.answer}>
                  <i className="mark" aria-hidden />
                  <div>
                    {turn.answer || "Thinking…"}
                    {turn.ids.map((id) => {
                      const entry = items.find((item) => item.id === id);
                      return (
                        <button
                          className={styles.entry}
                          key={id}
                          disabled={!entry}
                          onClick={() => open(id)}
                        >
                          {entry ? (
                            <span>
                              {entry.title}
                              <small>
                                {[
                                  modules[entry.kind],
                                  entry.date,
                                  entry.done && "Completed",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </small>
                            </span>
                          ) : (
                            "Entry no longer available"
                          )}
                          {entry && <ArrowUpRight />}
                        </button>
                      );
                    })}
                    {turn.retry && i === turns.length - 1 && (
                      <div className={styles.retry}>
                        <button onClick={() => send(turn.user, turn.retry)}>
                          Retry
                        </button>
                        <button onClick={settings}>Settings</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className={styles.bottom}>
        {banner && (
          <div className={styles.banner}>
            <button onClick={settings}>
              {agent
                ? "Manage your assistant in Settings"
                : "Connect a provider to start chatting"}
            </button>
            <button
              title="Dismiss"
              aria-label="Dismiss"
              onClick={() => setBanner(false)}
            >
              <X />
            </button>
          </div>
        )}
        <div className={styles.composer}>
          <textarea
            id="assistant-message"
            rows={2}
            ref={input}
            value={draft}
            maxLength={6000}
            placeholder="What can I help you do?"
            aria-label="Message AI assistant"
            onChange={(e) => update({ draft: e.target.value })}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send(draft);
              }
            }}
          />
          <div className={styles.tools}>
            <button
              className={styles.chip}
              onClick={settings}
              title={agent?.model || "Set up AI assistant"}
            >
              {agent && <Brand name={agent.provider} />}
              {agent?.provider || "Set up AI"}
            </button>
            <button
              title="Insert a new entry request"
              aria-label="Insert a new entry request"
              disabled={busy || readOnly}
              onClick={() =>
                fill(draft.trim() ? draft.trimEnd() + "\nAlso add " : "Add ")
              }
            >
              <Plus />
            </button>
            <button
              className={styles.tune}
              title="Provider settings"
              aria-label="Provider settings"
              onClick={settings}
            >
              <SlidersHorizontal />
            </button>
            <button
              className={styles.send}
              title="Send message"
              aria-label="Send message"
              disabled={busy || !draft.trim()}
              onClick={() => send(draft)}
            >
              <ArrowUp />
            </button>
          </div>
        </div>
        <div className={styles.controls}>
          <label title="Limit workspace lookup to a section">
            <BookOpen />
            {modules[scope as keyof typeof modules] || "Context"}
            <select
              aria-label="Workspace context"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="">Relevant entries</option>
              {Object.entries(modules).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label title="Choose whether the assistant can create entries">
            <MessagesSquare />
            {readOnly ? "Ask only" : "Ask & create"}
            <select
              aria-label="Assistant mode"
              value={readOnly ? "ask" : "create"}
              onChange={(e) => setReadOnly(e.target.value === "ask")}
            >
              <option value="create">Ask & create</option>
              <option value="ask">Ask only</option>
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}
