"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

type Choice = string | { value: string; label: string };

export function Dropdown({
  label,
  value,
  options,
  onChange,
  disabled,
  themes = false,
  icon,
}: {
  label: string;
  value: string;
  options: readonly Choice[];
  onChange: (value: string) => void;
  disabled?: boolean;
  themes?: boolean;
  icon?: (value: string) => React.ReactNode;
}) {
  return (
    <Select.Root value={value} onValueChange={onChange} disabled={disabled}>
      <Select.Trigger className="picker" aria-label={label}>
        <Select.Value />
        <Select.Icon asChild>
          <ChevronDown />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="choices"
          position="popper"
          sideOffset={5}
          collisionPadding={10}
        >
          <Select.ScrollUpButton className="scroll-choice">
            <ChevronUp />
          </Select.ScrollUpButton>
          <Select.Viewport>
            {options.map((option) => {
              const { value: id, label: text } =
                typeof option === "string"
                  ? { value: option, label: option }
                  : option;
              return (
                <Select.Item
                  className="choice"
                  key={id}
                  value={id}
                  textValue={text}
                >
                  <Select.ItemText>
                    {themes && (
                      <i aria-hidden data-theme={id} className="swatch" />
                    )}
                    {icon?.(id)}
                    {text}
                  </Select.ItemText>
                  <Select.ItemIndicator>
                    <Check />
                  </Select.ItemIndicator>
                </Select.Item>
              );
            })}
          </Select.Viewport>
          <Select.ScrollDownButton className="scroll-choice">
            <ChevronDown />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
