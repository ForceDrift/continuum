"use client";
import { useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import type { TabDefinition } from "./tab-manager";
import { Dropdown } from "./ui/select";
import { Button } from "./ui/button";
import styles from "./tab-manager.module.css";

type Card = {
  id: string;
  title: string;
  stage?: string;
  date: string;
  done: boolean;
  tag: string;
  priority: string;
};
export function Pipeline<T extends Card>({
  tab,
  items,
  open,
  add,
  save,
}: {
  tab: TabDefinition;
  items: T[];
  open: (item: T) => void;
  add: (stage: string) => void;
  save: (id: string, stage: string) => void;
}) {
  const [drag, setDrag] = useState("");
  const [over, setOver] = useState("");
  const stages = tab.stages;
  return (
    <div className={styles.board}>
      {stages.map((stage) => {
        const cards = items.filter(
          (i) =>
            (i.stage && stages.includes(i.stage) ? i.stage : stages[0]) ===
            stage,
        );
        return (
          <div
            className={styles.column}
            data-over={over === stage}
            key={stage}
            onDragOver={(e) => {
              if (drag) {
                e.preventDefault();
                setOver(stage);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag && !cards.some((c) => c.id === drag)) save(drag, stage);
              setDrag("");
              setOver("");
            }}
          >
            <div className={styles.columnTitle}>
              <strong>{stage}</strong>
              <small>{cards.length}</small>
              <Button
                size="icon"
                variant="ghost"
                title={"Add to " + stage}
                aria-label={"Add to " + stage}
                onClick={() => add(stage)}
              >
                <Plus />
              </Button>
            </div>
            {cards.map((i) => (
              <div
                key={i.id}
                className={styles.card}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", i.id);
                  setDrag(i.id);
                }}
                onDragEnd={() => {
                  setDrag("");
                  setOver("");
                }}
              >
                <button onClick={() => open(i)}>
                  <strong>{i.title}</strong>
                  {i.date && (
                    <small>
                      <CalendarDays />
                      {i.date}
                    </small>
                  )}
                  <small>
                    {[
                      i.done && "Completed",
                      i.tag,
                      i.priority === "High" && "High priority",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </button>
                <Dropdown
                  label={"Stage for " + i.title}
                  options={stages}
                  value={stage}
                  onChange={(next) => save(i.id, next)}
                />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
