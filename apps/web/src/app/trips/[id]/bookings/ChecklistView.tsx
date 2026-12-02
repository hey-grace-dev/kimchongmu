"use client";

import { useState, type FormEvent } from "react";
import { CheckIcon, LockIcon, PlusIcon, SparklesIcon, UsersIcon, XIcon } from "lucide-react";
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
 * - 공용: 어댑터·상비약처럼 한 명만 챙기면 되는 것. 누가 챙겼는지 보인다(실시간).
 * - 내 준비물: 여권·충전기처럼 각자 챙기는 것. 나만 본다.
 * 목록이 비어 있으면 "추천 준비물 넣기"로 흔한 것들을 한 번에 넣을 수 있다.
 */
export function ChecklistView({ tripId }: { tripId: number }) {
  const { data: items } = useChecklist(tripId);

  if (items === undefined) {
    return (
      <div className="mt-6 flex flex-col gap-2" aria-busy="true" aria-label="준비물 불러오는 중">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-8">
      <ChecklistSection
        tripId={tripId}
        personal={false}
        icon={UsersIcon}
        title="공용 준비물"
        hint="한 명만 챙기면 되는 것. 챙긴 사람이 표시돼요"
        items={items.filter((i) => !i.personal)}
      />
      <ChecklistSection
        tripId={tripId}
        personal
        icon={LockIcon}
        title="내 준비물"
        hint="나만 보여요"
        items={items.filter((i) => i.personal)}
      />
    </div>
  );
}

function ChecklistSection({
  tripId,
  personal,
  icon: Icon,
  title,
  hint,
  items,
}: {
  tripId: number;
  personal: boolean;
  icon: typeof UsersIcon;
  title: string;
  hint: string;
  items: ChecklistItem[];
}) {
  const add = useAddChecklistItem(tripId);
  const suggested = useAddSuggested(tripId);
  const toggle = useToggleChecklist(tripId);
  const remove = useDeleteChecklistItem(tripId);
  const [text, setText] = useState("");
  const done = items.filter((i) => i.done).length;
  // 안 챙긴 것을 위로 (챙긴 것은 아래로 내려가며 흐려진다)
  const sorted = [...items.filter((i) => !i.done), ...items.filter((i) => i.done)];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const title = text.trim();
    if (!title) return;
    setText(""); // 연달아 여러 개 넣기 좋게 바로 비운다
    try {
      await add.mutateAsync({ title, personal });
    } catch {
      setText(title);
      toast.error("추가하지 못했어요");
    }
  }

  return (
    <section aria-label={title}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-semibold">
          <Icon className="size-4 text-muted-foreground" /> {title}
        </h2>
        {items.length > 0 ? (
          <span className="text-sm text-muted-foreground">
            {done}/{items.length}
          </span>
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>

      <ul className="mt-3 flex flex-col gap-1.5">
        {sorted.map((item) => (
          <li key={item.id} className={cn("flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5", item.done && "opacity-60")}>
            <button
              type="button"
              role="checkbox"
              aria-checked={item.done}
              aria-label={item.done ? `${item.title} 챙김 취소` : `${item.title} 챙김`}
              onClick={() => toggle.mutate(item, { onError: () => toast.error("바꾸지 못했어요") })}
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                item.done ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary",
              )}
            >
              {item.done ? <CheckIcon className="size-3.5" strokeWidth={3} /> : null}
            </button>
            <span className={cn("min-w-0 flex-1 text-sm", item.done && "line-through")}>{item.title}</span>
            {item.doneBy ? <span className="shrink-0 text-xs text-muted-foreground">{item.doneBy}</span> : null}
            {item.canDelete ? (
              <button
                type="button"
                aria-label={`${item.title} 지우기`}
                onClick={() => remove.mutate(item, { onError: () => toast.error("지우지 못했어요") })}
                className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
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
