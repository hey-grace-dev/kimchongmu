"use client";

import { placeEmojis } from "@/lib/places";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/**
 * 장소 이모지 고르기 (shadcn ToggleGroup, 하나만 고른다).
 * 고른 것을 한 번 더 누르면 풀린다 → null (분류 기본 이모지를 쓴다).
 */
export function EmojiPicker({
  value,
  onChange,
  label = "이모지",
}: {
  value: string | null;
  onChange: (emoji: string | null) => void;
  label?: string;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={value ? [value] : []}
      onValueChange={(next: string[]) => onChange(next[0] ?? null)}
      spacing={1}
      className="grid w-full grid-cols-8"
    >
      {placeEmojis.map((emoji) => (
        <ToggleGroupItem
          key={emoji}
          value={emoji}
          aria-label={emoji}
          className="h-10 w-full text-xl aria-pressed:bg-primary-soft aria-pressed:ring-2 aria-pressed:ring-primary"
        >
          {emoji}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
