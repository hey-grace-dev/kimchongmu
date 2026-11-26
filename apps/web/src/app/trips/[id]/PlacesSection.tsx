"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2Icon,
  ExternalLinkIcon,
  HeartIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  ApiError,
  changePlaceStatus,
  deletePlace,
  fetchPlaces,
  setVote,
  type Place,
} from "@/lib/api";
import { categoryOf, sortCandidates } from "@/lib/places";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { AddPlaceDrawer } from "./AddPlaceDrawer";

type Props = { tripId: number; isOrganizer: boolean };

/** 여행 화면의 "가고 싶은 곳" 영역: 확정된 장소 / 후보(표 많은 순) / 제외된 장소 */
export function PlacesSection({ tripId, isOrganizer }: Props) {
  const [places, setPlaces] = useState<Place[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchPlaces(tripId)
      .then((p) => !cancelled && setPlaces(p))
      .catch(() => {
        if (cancelled) return;
        setPlaces([]);
        toast.error("후보를 불러오지 못했어요");
      });
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  /** 서버가 돌려준 최신 장소 하나로 목록을 갱신 */
  const replace = (updated: Place) => setPlaces((list) => list?.map((p) => (p.id === updated.id ? updated : p)) ?? null);

  /**
   * 낙관적 업데이트: 화면을 먼저 바꾸고 서버에 알린다.
   * 실패하면 원래 값으로 되돌린다. 버튼 반응이 네트워크 속도와 상관없이 즉시 느껴진다.
   */
  async function toggleVote(place: Place) {
    const on = !place.votedByMe;
    replace({ ...place, votedByMe: on, voteCount: place.voteCount + (on ? 1 : -1) });
    try {
      replace(await setVote(place.id, on));
    } catch (e) {
      replace(place);
      toast.error(e instanceof ApiError && e.status === 409 ? "투표가 끝난 장소예요" : "투표하지 못했어요");
    }
  }

  async function changeStatus(place: Place, action: "confirm" | "drop" | "reopen") {
    try {
      replace(await changePlaceStatus(place.id, action));
      const message = { confirm: "확정했어요", drop: "후보에서 뺐어요", reopen: "다시 후보로 돌렸어요" }[action];
      toast.success(`${place.name} · ${message}`);
    } catch {
      toast.error("바꾸지 못했어요");
    }
  }

  async function remove(place: Place) {
    try {
      await deletePlace(place.id);
      setPlaces((list) => list?.filter((p) => p.id !== place.id) ?? null);
      toast(`"${place.name}"을(를) 지웠어요`);
    } catch {
      toast.error("지우지 못했어요");
    }
  }

  const confirmed = places?.filter((p) => p.status === "confirmed") ?? [];
  const candidates = sortCandidates(places?.filter((p) => p.status === "candidate") ?? []);
  const dropped = places?.filter((p) => p.status === "dropped") ?? [];
  const topVotes = candidates[0]?.voteCount ?? 0;

  const card = (place: Place) => (
    <PlaceCard
      key={place.id}
      place={place}
      isOrganizer={isOrganizer}
      isTop={place.status === "candidate" && topVotes > 0 && place.voteCount === topVotes}
      onVote={() => toggleVote(place)}
      onStatus={(action) => changeStatus(place, action)}
      onDelete={() => remove(place)}
    />
  );

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted-foreground">가고 싶은 곳</h2>
        <AddPlaceDrawer tripId={tripId} onAdded={(p) => setPlaces((list) => [...(list ?? []), p])} />
      </div>

      {places === null ? (
        <div className="mt-3 flex flex-col gap-2" aria-busy="true" aria-label="후보 불러오는 중">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-lg" />
          ))}
        </div>
      ) : places.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          아직 후보가 없어요.
          <br />
          가고 싶은 식당이나 장소를 먼저 올려 보세요.
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-5">
          {confirmed.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-primary">확정 {confirmed.length}곳</h3>
              {confirmed.map(card)}
            </div>
          ) : null}
          {candidates.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-muted-foreground">투표 중 {candidates.length}곳</h3>
              {candidates.map(card)}
            </div>
          ) : null}
          {dropped.length > 0 ? (
            <details className="group">
              <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">제외 {dropped.length}곳</summary>
              <div className="mt-2 flex flex-col gap-2 opacity-60">{dropped.map(card)}</div>
            </details>
          ) : null}
        </div>
      )}
    </section>
  );
}

type CardProps = {
  place: Place;
  isOrganizer: boolean;
  isTop: boolean;
  onVote: () => void;
  onStatus: (action: "confirm" | "drop" | "reopen") => void;
  onDelete: () => void;
};

function PlaceCard({ place, isOrganizer, isTop, onVote, onStatus, onDelete }: CardProps) {
  const { icon: CategoryIcon, label } = categoryOf(place.category);
  const canDelete = place.status === "candidate" && (isOrganizer || place.addedByMe);
  const showMenu = isOrganizer || canDelete;

  return (
    <article
      className={cn(
        "flex gap-3 rounded-lg border bg-card p-3",
        place.status === "confirmed" ? "border-primary/40 bg-accent/40" : "border-border",
      )}
    >
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <CategoryIcon className="size-4" aria-label={label} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <h4 className="truncate font-semibold">{place.name}</h4>
          {place.status === "confirmed" ? (
            <Badge className="bg-primary text-primary-foreground">
              <CheckCircle2Icon /> 확정
            </Badge>
          ) : isTop ? (
            <Badge variant="secondary" className="bg-accent text-primary">
              1위
            </Badge>
          ) : null}
        </div>
        {place.address ? <p className="truncate text-sm text-muted-foreground">{place.address}</p> : null}
        <div className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
          <span>{place.addedBy.nickname}님이 올림</span>
          {place.mapUrl ? (
            <a
              href={place.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-primary"
            >
              지도 <ExternalLinkIcon className="size-3" />
            </a>
          ) : null}
        </div>
        {place.voters.length > 0 ? (
          <div className="mt-2 flex -space-x-1.5" aria-label={`투표한 사람: ${place.voters.map((v) => v.nickname).join(", ")}`}>
            {place.voters.slice(0, 5).map((v) => (
              <Avatar key={v.id} size="sm" className="ring-2 ring-card">
                {v.avatarUrl ? <AvatarImage src={v.avatarUrl} alt="" /> : null}
                <AvatarFallback>{v.nickname.slice(0, 1)}</AvatarFallback>
              </Avatar>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-col items-end justify-between gap-2">
        {showMenu ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`${place.name} 메뉴`}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
            >
              <MoreHorizontalIcon className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isOrganizer && place.status === "candidate" ? (
                <>
                  <DropdownMenuItem onClick={() => onStatus("confirm")}>
                    <CheckCircle2Icon /> 확정하기
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onStatus("drop")}>
                    <XCircleIcon /> 후보에서 빼기
                  </DropdownMenuItem>
                </>
              ) : null}
              {isOrganizer && place.status !== "candidate" ? (
                <DropdownMenuItem onClick={() => onStatus("reopen")}>
                  <RotateCcwIcon /> 다시 후보로
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <>
                  {isOrganizer ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem variant="destructive" onClick={onDelete}>
                    <Trash2Icon /> 지우기
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <span className="size-8" />
        )}

        {place.status === "candidate" ? (
          <Button
            variant={place.votedByMe ? "default" : "outline"}
            size="sm"
            aria-pressed={place.votedByMe}
            aria-label={place.votedByMe ? `${place.name} 투표 취소` : `${place.name}에 투표`}
            onClick={onVote}
            className="min-w-14"
          >
            <HeartIcon className={cn(place.votedByMe && "fill-current")} /> {place.voteCount}
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">{place.voteCount}표</span>
        )}
      </div>
    </article>
  );
}
