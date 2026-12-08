"use client";

import { useState, type FormEvent } from "react";
import { CheckIcon, PlusIcon, SparklesIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import type { ChecklistItem } from "@/lib/api";
import {
  useAddChecklistItem,
  useAddSuggested,
  useChecklist,
  useDeleteChecklistItem,
  useToggleChecklist,
} from "@/lib/checklistQueries";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * 준비물
 * - 공용: 어댑터·상비약처럼 한 명만 챙기면 되는 것. "내가 챙길게"를 누르면 챙긴 사람이 보인다(실시간).
 * - 내 준비물: 여권·충전기처럼 각자 챙기는 것. 나만 본다.
 * 목록이 비어 있으면 "추천 준비물 넣기"로 흔한 것들을 한 번에 넣을 수 있다.
 */
export function ChecklistView({ tripId }: { tripId: number }) {
  const { data: items } = useChecklist(tripId);

  if (items === undefined) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="준비물 불러오는 중">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 pb-4">
      <ChecklistSection tripId={tripId} personal={false} title="공용 준비물" hint="한 명만 챙기면 돼요" items={items.filter((i) => !i.personal)} />
      <ChecklistSection tripId={tripId} personal title="내 준비물" hint="나만 보여요" items={items.filter((i) => i.personal)} />
    </div>
  );
}

function ChecklistSection({
  tripId,
  personal,
  title,
  hint,
  items,
}: {
  tripId: number;
  personal: boolean;
  title: string;
  hint: string;
  items: ChecklistItem[];
}) {
  const add = useAddChecklistItem(tripId);
  const suggested = useAddSuggested(tripId);
  const toggle = useToggleChecklist(tripId);
  const remove = useDeleteChecklistItem(tripId);
  const [text, setText] = useState("");
  // 내 준비물은 안 챙긴 것을 위로 (챙긴 것은 아래로 내려가며 흐려진다). 공용은 누가 챙겼는지 보이게 순서를 그대로
  const sorted = personal ? [...items.filter((i) => !i.done), ...items.filter((i) => i.done)] : items;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText(""); // 연달아 여러 개 넣기 좋게 바로 비운다
    try {
      await add.mutateAsync({ title: value, personal });
    } catch {
      setText(value);
      toast.error("추가하지 못했어요");
    }
  }

  const onToggle = (item: ChecklistItem) => toggle.mutate(item, { onError: () => toast.error("바꾸지 못했어요") });

  return (
    <section aria-label={title}>
      <h2 className="text-xs font-extrabold text-muted-foreground">
        {title} · {hint}
      </h2>

      <ul className="mt-1 divide-y divide-border">
        {sorted.map((item) => (
          <li key={item.id} className="flex min-h-14 items-center gap-3 py-2">
            {personal ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={item.done ? `${item.title} 챙김 취소` : `${item.title} 챙김`}
                onClick={() => onToggle(item)}
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                  item.done ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary",
                )}
              >
                {item.done ? <CheckIcon className="size-3.5" strokeWidth={3} /> : null}
              </button>
            ) : null}
            <span className={cn("min-w-0 flex-1 font-semibold", personal && item.done && "text-muted-foreground line-through")}>
              {item.title}
            </span>
            {personal ? null : (
              // 공용: 아직이면 "내가 챙길게", 챙겼으면 챙긴 사람. 다시 누르면 취소
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={item.done ? `${item.title} 챙김 취소` : `${item.title} 챙김`}
                onClick={() => onToggle(item)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full text-xs font-bold transition-colors",
                  item.done ? "text-muted-foreground" : "border border-primary/15 bg-primary-soft px-3 py-1.5 text-primary",
                )}
              >
                {item.done ? (
                  <>
                    <span className="flex size-6 items-center justify-center rounded-full bg-primary-soft text-[11px] font-extrabold text-primary">
                      {(item.doneBy ?? "?").slice(0, 1)}
                    </span>
                    챙김
                  </>
                ) : (
                  "내가 챙길게"
                )}
              </button>
            )}
            {item.canDelete ? (
              <button
                type="button"
                aria-label={`${item.title} 지우기`}
                onClick={() => remove.mutate(item, { onError: () => toast.error("지우지 못했어요") })}
                className="shrink-0 rounded p-1 text-muted-foreground/70 hover:text-foreground"
              >
                <XIcon className="size-4" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      <form onSubmit={onSubmit} className="mt-2 flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={100}
          placeholder={personal ? "예) 여권, 충전기" : "예) 멀티 어댑터"}
          aria-label={`${title} 추가`}
        />
        <Button type="submit" variant="outline" size="icon" aria-label="추가" disabled={!text.trim()}>
          <PlusIcon />
        </Button>
      </form>

      {items.length === 0 ? (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          disabled={suggested.isPending}
          onClick={() => suggested.mutate(personal, { onError: () => toast.error("넣지 못했어요") })}
        >
          <SparklesIcon /> 추천 준비물 넣기
        </Button>
      ) : null}
    </section>
  );
}
