"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, MapIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, itemName, type ItineraryItem } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { useMoveItinerary } from "@/lib/itineraryQueries";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ItemDrawer } from "./ItemDrawer";

/** 날짜 → 그날 일정 id (순서대로) */
type Columns = Record<string, number[]>;

const dayId = (day: string) => `day:${day}`;

function columnsOf(items: ItineraryItem[], days: string[]): Columns {
  const columns: Columns = Object.fromEntries(days.map((d) => [d, []]));
  for (const item of [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    columns[item.dayDate]?.push(item.id);
  }
  return columns;
}

/** 드래그 대상 id가 어느 날에 있는지. 빈 날의 칸 자체(day:…)일 수도 있다 */
function dayOf(columns: Columns, id: UniqueIdentifier): string | undefined {
  if (typeof id === "string" && id.startsWith("day:")) return id.slice(4);
  return Object.keys(columns).find((day) => columns[day].includes(id as number));
}

export function conflictMessage(e: unknown, fallback: string) {
  return e instanceof ApiError && e.status === 409 ? "다른 사람이 먼저 바꿨어요. 최신 일정으로 맞췄어요" : fallback;
}

/**
 * 날짜별 일정과 드래그 앤 드롭 (dnd-kit)
 * - 손잡이(⋮⋮)를 끌어 같은 날 안에서 순서를 바꾸거나 다른 날로 옮긴다. 카드 나머지는 눌러서 고친다.
 *   손잡이에만 touch-action: none을 걸어, 휴대폰에서 카드 위를 밀면 화면이 그대로 스크롤된다.
 * - 끄는 동안에는 화면 속 사본(drag.columns)으로 그린다. 그사이 실시간 이벤트로 목록이 바뀌어도
 *   손가락 아래 카드가 튀지 않는다. 놓는 순간 서버에 "누구 다음"으로 보낸다.
 * - 키보드: 손잡이에서 스페이스로 집고, 화살표로 옮기고, 스페이스로 놓는다.
 */
export function ItineraryBoard({
  tripId,
  days,
  items,
  onAddCustom,
  onShowRoute,
}: {
  tripId: number;
  days: string[];
  items: ItineraryItem[];
  onAddCustom: (day: string) => void;
  /** 그날 동선을 지도로 보기 (위치 있는 장소가 있는 날에만 버튼이 보인다) */
  onShowRoute?: (day: string) => void;
}) {
  const move = useMoveItinerary(tripId);
  /**
   * 끄는 동안 화면에 그릴 사본.
   * droppedAt: 놓은 순간의 items. items가 이것과 달라지면(= 옮긴 결과가 목록에 들어오면) 사본 대신 saved를 쓴다.
   * 놓자마자 사본을 버리면 안 된다: TanStack Query는 바뀐 데이터를 화면에 한 박자 늦게(setTimeout) 알려서
   * 그 사이 예전 순서가 한 번 그려진다(놓은 카드가 제자리로 튀었다 돌아오는 깜빡임, 브라우저로 확인).
   */
  const [drag, setDrag] = useState<{ activeId: number; columns: Columns; droppedAt?: ItineraryItem[] } | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const saved = useMemo(() => columnsOf(items, days), [items, days]);
  const dragging = drag !== null && (drag.droppedAt === undefined || drag.droppedAt === items);
  const columns = dragging ? drag.columns : saved;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const nameOf = (id: UniqueIdentifier) => {
    const item = byId.get(id as number);
    return item ? itemName(item) : "";
  };
  const describe = (id: UniqueIdentifier) => {
    const day = dayOf(columns, id);
    return day ? `${days.indexOf(day) + 1}일차` : "";
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `${nameOf(active.id)}을(를) 집었어요.`,
    onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)}: ${describe(over.id)}` : `${nameOf(active.id)}: 놓을 곳 밖`),
    onDragEnd: ({ active, over }) => (over ? `${nameOf(active.id)}을(를) ${describe(over.id)}에 놓았어요.` : "옮기지 않았어요."),
    onDragCancel: ({ active }) => `${nameOf(active.id)} 옮기기를 취소했어요.`,
  };

  function onDragStart({ active }: DragStartEvent) {
    setDrag({ activeId: active.id as number, columns: saved });
  }

  /** 다른 날 위로 끌고 가면 그날 목록으로 옮겨 보여 준다 (같은 날 안의 순서는 SortableContext가 그린다) */
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    setDrag((d) => {
      if (!d) return d;
      const from = dayOf(d.columns, active.id);
      const to = dayOf(d.columns, over.id);
      if (!from || !to || from === to) return d;
      const target = [...d.columns[to]];
      const overIndex = typeof over.id === "number" ? target.indexOf(over.id) : -1;
      target.splice(overIndex < 0 ? target.length : overIndex, 0, active.id as number);
      return { ...d, columns: { ...d.columns, [from]: d.columns[from].filter((id) => id !== active.id), [to]: target } };
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const d = drag;
    const item = byId.get(active.id as number);
    if (!d || !over || !item) {
      setDrag(null);
      return;
    }

    const day = dayOf(d.columns, active.id)!;
    let list = d.columns[day];
    if (typeof over.id === "number" && over.id !== active.id && list.includes(over.id)) {
      list = arrayMove(list, list.indexOf(item.id), list.indexOf(over.id));
    }
    const index = list.indexOf(item.id);
    const afterItemId = index > 0 ? list[index - 1] : null;

    // 제자리에 놓았으면 보내지 않는다
    const before = saved[item.dayDate];
    const beforeIndex = before.indexOf(item.id);
    if (item.dayDate === day && (beforeIndex > 0 ? before[beforeIndex - 1] : null) === afterItemId) {
      setDrag(null);
      return;
    }

    setDrag({ ...d, columns: { ...d.columns, [day]: list }, droppedAt: items });
    move.move({ item, dayDate: day, afterItemId }, { onError: (e) => toast.error(conflictMessage(e, "옮기지 못했어요")) });
  }

  const active = drag && !drag.droppedAt ? byId.get(drag.activeId) : undefined;
  const openItem = openId !== null ? byId.get(openId) : undefined;

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable: "스페이스나 엔터로 집고, 화살표 키로 옮긴 뒤 다시 스페이스로 놓아요. Esc를 누르면 취소돼요.",
          },
        }}
      >
        <div className="mt-6 flex flex-col gap-6">
          {days.map((day, index) => (
            <DayColumn
              key={day}
              day={day}
              index={index}
              ids={columns[day] ?? []}
              byId={byId}
              onOpen={setOpenId}
              onAdd={() => onAddCustom(day)}
              onShowRoute={onShowRoute ? () => onShowRoute(day) : undefined}
            />
          ))}
        </div>
        <DragOverlay>{active ? <ItemCard item={active} lifted /> : null}</DragOverlay>
      </DndContext>

      <ItemDrawer
        tripId={tripId}
        days={days}
        columns={saved}
        item={openItem}
        onClose={() => setOpenId(null)}
      />
    </>
  );
}

function DayColumn({
  day,
  index,
  ids,
  byId,
  onOpen,
  onAdd,
  onShowRoute,
}: {
  day: string;
  index: number;
  ids: number[];
  byId: Map<number, ItineraryItem>;
  onOpen: (id: number) => void;
  onAdd: () => void;
  onShowRoute?: () => void;
}) {
  // 빈 날에도 끌어다 놓을 수 있게 날짜 칸 자체를 놓을 곳으로 만든다.
  // 항목이 있는 날은 항목 위에 놓으면 되므로 끈다: 켜 두면 키보드 ↑↓가 날짜 칸을 "가장 가까운 곳"으로 잡아
  // 한 번에 두 칸씩 움직였다(브라우저로 확인).
  const { setNodeRef, isOver } = useDroppable({ id: dayId(day), disabled: ids.length > 0 });
  const headingId = `day-${day}`;
  return (
    <section aria-labelledby={headingId}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="flex items-baseline gap-2 text-sm">
          <span className="font-semibold">{index + 1}일차</span>
          <span className="text-muted-foreground">{formatDay(day)}</span>
        </h2>
        {onShowRoute && ids.some((id) => byId.get(id)?.place?.lat != null) ? (
          <Button variant="ghost" size="sm" className="h-7 text-primary" onClick={onShowRoute} aria-label={`${index + 1}일차 동선 지도`}>
            <MapIcon /> 동선
          </Button>
        ) : null}
      </div>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol
          ref={setNodeRef}
          className={cn("mt-2 flex min-h-14 flex-col gap-2 rounded-lg transition-colors", isOver && ids.length === 0 && "bg-accent/50")}
        >
          {ids.map((id) => {
            const item = byId.get(id);
            return item ? <SortableItem key={id} item={item} onOpen={() => onOpen(id)} /> : null;
          })}
          {ids.length === 0 ? (
            <li className="flex h-14 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              아직 일정이 없어요
            </li>
          ) : null}
        </ol>
      </SortableContext>
      <Button variant="ghost" size="sm" className="mt-1 text-muted-foreground" onClick={onAdd}>
        <PlusIcon /> 직접 추가
      </Button>
    </section>
  );
}

function SortableItem({ item, onOpen }: { item: ItineraryItem; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "opacity-30")}
    >
      <ItemCard
        item={item}
        onOpen={onOpen}
        handle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`${itemName(item)} 옮기기`}
            className="flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
          >
            <GripVerticalIcon className="size-4" />
          </button>
        }
      />
    </li>
  );
}

function ItemCard({
  item,
  handle,
  onOpen,
  lifted,
}: {
  item: ItineraryItem;
  handle?: React.ReactNode;
  onOpen?: () => void;
  lifted?: boolean;
}) {
  const sub = item.place?.address ?? null;
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-lg border border-border bg-card py-1.5 pr-1.5 pl-1",
        lifted && "shadow-lg ring-2 ring-primary/40",
      )}
    >
      {handle ?? (
        <span className="flex size-9 shrink-0 items-center justify-center text-muted-foreground">
          <GripVerticalIcon className="size-4" />
        </span>
      )}
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 py-1 text-left">
        <span className="flex items-center gap-2">
          {item.startTime ? (
            <span className="shrink-0 text-xs font-semibold text-primary tabular-nums">{item.startTime}</span>
          ) : null}
          <span className="truncate font-semibold">{itemName(item)}</span>
        </span>
        {sub ? <span className="block truncate text-xs text-muted-foreground">{sub}</span> : null}
        {item.memo ? <span className="block truncate text-xs text-muted-foreground">{item.memo}</span> : null}
      </button>
      {item.place?.mapUrl ? (
        <a
          href={item.place.mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${itemName(item)} 지도`}
          className="flex size-9 shrink-0 items-center justify-center rounded-md text-primary hover:bg-muted"
        >
          <MapIcon className="size-4" />
        </a>
      ) : null}
    </div>
  );
}
