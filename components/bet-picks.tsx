import { ArrowUpRight } from "lucide-react";
import { pickPresets } from "../lib/bet-picks.mjs";
import { Dropdown } from "./ui/select";

export type Pick = { label: string; url?: string };

export function PickLink({
  pick,
  compact = false,
}: {
  pick?: Pick;
  compact?: boolean;
}) {
  if (!pick) return null;
  if (!pick.url)
    return compact ? null : <span className="pick-label">{pick.label}</span>;
  return (
    <a
      className={"pick-link" + (compact ? " compact" : "")}
      href={pick.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={"Open " + pick.label}
      title={"Open " + pick.label}
    >
      {!compact && <span>{pick.label}</span>}
      <ArrowUpRight aria-hidden />
    </a>
  );
}

export function PickField({
  list,
  title,
  change,
}: {
  list?: string | null;
  title: string;
  change: (list: string | null, title: string) => void;
}) {
  const preset = pickPresets.find((p) => p.list === list);
  const value = preset?.name ?? (list == null ? "Off" : "My list");
  return (
    <label>
      Random pick
      <Dropdown
        label="Random pick"
        value={value}
        options={["Off", ...pickPresets.map((p) => p.name), "My list"]}
        onChange={(value) => {
          const next = pickPresets.find((p) => p.name === value);
          const autoTitle = !title.trim() || title === preset?.name;
          change(
            next?.list ?? (value === "Off" ? null : ""),
            autoTitle && next ? next.name : title,
          );
        }}
      />
    </label>
  );
}

export function PickChoices({
  list,
  change,
}: {
  list: string;
  change: (list: string) => void;
}) {
  const preset = pickPresets.find((p) => p.list === list);
  if (preset) return <small className="pick-hint">{preset.hint}</small>;
  return (
    <label>
      Choices
      <textarea
        required
        rows={4}
        maxLength={50000}
        placeholder={"Read a chapter\nSolve a puzzle\nPractice guitar"}
        value={list}
        onChange={(e) => change(e.target.value)}
      />
      <small className="pick-hint">
        Enter at least two choices, one per line. You can add an HTTPS link
        after each name.
      </small>
    </label>
  );
}
