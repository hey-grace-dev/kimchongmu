"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  CheckCircle2Icon,
  ExternalLinkIcon,
  HeartIcon,
  ListIcon,
  MapIcon,
  MoreHorizontalIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SmileIcon,
  TicketIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AFFILIATE_REL, klookUrl } from "@/lib/affiliate";
import { useCurrentTrip } from "./TripContext";
import { ApiError, type Place } from "@/lib/api";
import { useChangePlaceStatus, useDeletePlace, usePlaces, useVote } from "@/lib/placeQueries";
import { categoryOf, sortCandidates } from "@/lib/places";
import { cn } from "@/lib/utils";
import { useOpenedOnce } from "@/lib/useOpenedOnce";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useGeoEnabled } from "@/components/PlaceSearch";
import type { MapPin } from "@/components/TripMap";
import { PlacePhoto } from "@/components/PlacePhoto";
import { PhotoViewer, type PhotoTarget } from "@/components/PhotoViewer";
import { SwipeAction, SwipeRow } from "@/components/SwipeRow";
import { CandidatePages } from "./CandidatePages";
import { Recommendations } from "./Recommendations";

/** 지도는 무거워서(MapLibre) 펼칠 때만 불러온다. 서버에서는 그리지 않는다(브라우저 전용) */
/** 후보 올리기 서랍은 처음 열 때 불러온다 (서랍·검색 코드가 커서 첫 화면을 늦추지 않게) */
const loadAddPlaceDrawer = () => import("./AddPlaceDrawer").then((m) => m.AddPlaceDrawer);
const AddPlaceDrawer = dynamic(loadAddPlaceDrawer, { ssr: false });
/** 이모지 고르기 서랍도 처음 열 때 불러온다 (이모지 목록이 커서) */
const PlaceEmojiDrawer = dynamic(() => import("./PlaceEmojiDrawer").then((m) => m.PlaceEmojiDrawer), { ssr: false });

const TripMap = dynamic(() => import("@/components/TripMap").then((m) => m.TripMap), {
  ssr: false,
  loading: () => <Skeleton className="h-80 w-full rounded-lg" />,
});

type Props = { tripId: number; isOrganizer: boolean; center?: { lat: number; lng: number } };

/** 여행 화면의 "가고 싶은 곳" 영역: 확정된 장소 / 후보(표 많은 순) / 제외된 장소 */
export function PlacesSection({ tripId, isOrganizer, center }: Props) {
  const { city } = useCurrentTrip();
  const { data, isError } = usePlaces(tripId);
  const geoEnabled = useGeoEnabled();
  const [view, setView] = useState<"list" | "map">("list");
  // adding: 서랍이 열려 있나, drawerLoaded: 한 번이라도 열었나 (닫힐 때 애니메이션이 끊기지 않게 계속 둔다)
  const [adding, setAdding] = useState(false);
  const [drawerLoaded, setDrawerLoaded] = useState(false);
  // 밀어서 버튼이 보이는 카드는 한 번에 하나만 / 사진 크게 보기
  const [openId, setOpenId] = useState<number | null>(null);
  const [photo, setPhoto] = useState<PhotoTarget | null>(null);
  // 이모지 바꾸기 서랍을 연 후보
  const [emojiFor, setEmojiFor] = useState<Place | null>(null);
  const emojiLoaded = useOpenedOnce(emojiFor !== null);
  const vote = useVote(tripId);
  const status = useChangePlaceStatus(tripId);
  const del = useDeletePlace(tripId);

  // 처음 불러오기에 실패하면 빈 목록 + 알림. (이미 보이는 목록이 있으면 다시 불러오기 실패는 조용히 넘긴다)
  const loadFailed = isError && data === undefined;
  useEffect(() => {
    if (loadFailed) toast.error("후보를 불러오지 못했어요");
  }, [loadFailed]);

  // 첫 화면이 다 뜬 뒤 서랍 코드를 미리 받아 둔다 → 버튼을 눌렀을 때 기다리지 않게
  useEffect(() => {
    const t = setTimeout(() => void loadAddPlaceDrawer(), 3000);
    return () => clearTimeout(t);
  }, []);
  const places: Place[] | null = useMemo(() => data ?? (loadFailed ? [] : null), [data, loadFailed]);

  function toggleVote(place: Place) {
    vote.mutate(
      { place, on: !place.votedByMe },
      {
        onError: (e) =>
          toast.error(e instanceof ApiError && e.status === 409 ? "투표가 끝난 장소예요" : "투표하지 못했어요"),
      },
    );
  }

  function changeStatus(place: Place, action: "confirm" | "drop" | "reopen") {
    status.mutate(
      { place, action },
      {
        onSuccess: () => {
          const message = { confirm: "확정했어요", drop: "후보에서 뺐어요", reopen: "다시 후보로 돌렸어요" }[action];
          toast.success(`${place.name} · ${message}`);
        },
        onError: () => toast.error("바꾸지 못했어요"),
      },
    );
  }

  function remove(place: Place) {
    del.mutate(place, {
      onSuccess: () => toast(`"${place.name}"을(를) 지웠어요`),
      onError: () => toast.error("지우지 못했어요"),
    });
  }

  const confirmed = places?.filter((p) => p.status === "confirmed") ?? [];
  const candidates = sortCandidates(places?.filter((p) => p.status === "candidate") ?? []);
  const dropped = places?.filter((p) => p.status === "dropped") ?? [];
  const topVotes = candidates[0]?.voteCount ?? 0;
  // 지도에 찍을 핀: 좌표가 있는 후보·확정 장소 (검색으로 올린 장소에만 좌표가 있다)
  const pins = useMemo<MapPin[]>(
    () =>
      (places ?? [])
        .filter((p) => p.status !== "dropped" && p.lat != null && p.lng != null)
        .map((p) => ({ id: p.id, name: p.name, lat: p.lat!, lng: p.lng!, tone: p.status === "confirmed" ? "confirmed" : "candidate" })),
    [places],
  );
  const canShowMap = pins.length > 0 || center !== undefined;

  /** swipe: 밀면 버튼이 나오는 줄로 감쌀지 (슬라이드 안에서는 끈다. 같은 일은 카드의 "…" 메뉴로) */
  const card = (place: Place, swipe = true) => {
    const body = (
      <PlaceCard
        place={place}
        isOrganizer={isOrganizer}
        isTop={place.status === "candidate" && topVotes > 0 && place.voteCount === topVotes}
        onVote={() => toggleVote(place)}
        onStatus={(action) => changeStatus(place, action)}
        onDelete={() => remove(place)}
        city={city}
        onEmoji={() => setEmojiFor(place)}
        onOpenPhoto={() => setPhoto({ googlePlaceId: place.googlePlaceId, name: place.name, address: place.address })}
      />
    );
    // 밀면 나오는 버튼: 총무는 확정 넣기·빼기, 지울 수 있는 사람은 삭제
    const canDelete = place.status === "candidate" && (isOrganizer || place.addedByMe);
    const close = () => setOpenId(null);
    const actions = [
      isOrganizer && place.status === "candidate" ? (
        <SwipeAction key="confirm" tone="primary" aria-label={`${place.name} 확정하기`} onFocus={() => setOpenId(place.id)} onClick={() => { close(); changeStatus(place, "confirm"); }}>
          <CheckCircle2Icon />
        </SwipeAction>
      ) : null,
      isOrganizer && place.status !== "candidate" ? (
        <SwipeAction key="reopen" tone="point" aria-label={`${place.name} ${place.status === "confirmed" ? "확정 빼기" : "다시 후보로"}`} onFocus={() => setOpenId(place.id)} onClick={() => { close(); changeStatus(place, "reopen"); }}>
          <RotateCcwIcon />
        </SwipeAction>
      ) : null,
      canDelete ? (
        <SwipeAction key="delete" aria-label={`${place.name} 지우기`} onFocus={() => setOpenId(place.id)} onClick={() => { close(); remove(place); }}>
          <Trash2Icon />
        </SwipeAction>
      ) : null,
    ].filter(Boolean);
    if (!swipe || actions.length === 0) return <div key={place.id}>{body}</div>;
    return (
      <SwipeRow key={place.id} open={openId === place.id} onOpenChange={(open) => setOpenId(open ? place.id : null)} actions={actions} count={actions.length}>
        {body}
      </SwipeRow>
    );
  };

  // 후보 추가: 목록 바로 밑에 넓게 (위쪽 머리줄에는 지도 보기만 남긴다)
  const addButton = (
    <Button
      size="lg"
      className="h-12 w-full rounded-xl text-[15px] font-bold"
      onClick={() => {
        setDrawerLoaded(true);
        setAdding(true);
      }}
    >
      <PlusIcon /> 후보 추가
    </Button>
  );

  return (
    <section id="places" className="mt-7 scroll-mt-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[19px] font-extrabold">
          가고 싶은 곳{" "}
          {places && places.length - dropped.length > 0 ? <span className="text-point">{places.length - dropped.length}</span> : null}
        </h2>
        <div className="flex items-center gap-2">
          {canShowMap ? (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={view === "map"}
              onClick={() => setView((v) => (v === "map" ? "list" : "map"))}
            >
              {view === "map" ? <ListIcon /> : <MapIcon />}
              {view === "map" ? "목록" : "지도"}
            </Button>
          ) : null}
        </div>
      </div>

      {view === "map" ? (
        <div className="mt-3">
          <TripMap center={center} pins={pins} />
          <div className="mt-1 flex items-start justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {pins.length > 0 ? "진한 점은 확정, 연한 점은 투표 중이에요." : "장소 검색으로 올린 후보가 지도에 표시돼요."}
            </p>
            <Link href={`/trips/${tripId}/explore`} className={buttonVariants({ variant: "ghost", size: "sm", className: "shrink-0" })}>
              <SearchIcon /> 지도에서 찾기
            </Link>
          </div>
        </div>
      ) : null}

      {places === null ? (
        <div className="mt-3 flex flex-col gap-2" aria-busy="true" aria-label="후보 불러오는 중">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-lg" />
          ))}
        </div>
      ) : places.length === 0 ? (
        <div className="mt-3 flex flex-col gap-2">
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            아직 후보가 없어요.
            <br />
            가고 싶은 식당이나 장소를 먼저 올려 보세요.
          </p>
          {addButton}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-5">
          {confirmed.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-primary">확정</h3>
              {/* 확정도 계속 쌓이니 후보처럼 5곳부터 3곳씩 묶어 옆으로 넘긴다 */}
              {confirmed.length >= 5 ? (
                <CandidatePages items={confirmed} render={(p) => card(p)} label="확정된 곳" />
              ) : (
                confirmed.map((p) => card(p))
              )}
            </div>
          ) : null}
          {candidates.length > 0 ? (
            // "아직 투표 안 한 후보" 알림·요약의 "후보"를 누르면 여기(#vote)로 바로 온다
            <div id="vote" className="flex scroll-mt-4 flex-col gap-2">
              <h3 className="text-xs font-semibold text-muted-foreground">투표</h3>
              {/* 5곳부터는 길어지니 3곳씩 묶어 옆으로 넘긴다 */}
              {candidates.length >= 5 ? (
                <CandidatePages items={candidates} render={(p) => card(p)} label="투표 중인 후보" />
              ) : (
                candidates.map((p) => card(p))
              )}
            </div>
          ) : null}
          {addButton}
          {dropped.length > 0 ? (
            <details className="group">
              <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">제외 {dropped.length}곳</summary>
              <div className="mt-2 flex flex-col gap-2 opacity-60">{dropped.map((p) => card(p))}</div>
            </details>
          ) : null}
        </div>
      )}

      {geoEnabled && places ? <Recommendations tripId={tripId} places={places} /> : null}
      <PhotoViewer target={photo} onClose={() => setPhoto(null)} />
      {emojiLoaded ? <PlaceEmojiDrawer tripId={tripId} place={emojiFor} onClose={() => setEmojiFor(null)} /> : null}
      {drawerLoaded ? <AddPlaceDrawer tripId={tripId} bias={center} open={adding} onOpenChange={setAdding} /> : null}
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
  /** 사진 대신 보여줄 이모지 바꾸기 (올린 사람·총무) */
  onEmoji: () => void;
  /** 카드(버튼·링크 밖)를 누르면 사진 크게 보기 */
  onOpenPhoto: () => void;
  /** 여행 도시 (입장권·투어 검색어에 붙인다) */
  city: string | null;
};

/** 입장권·투어가 있을 만한 분류 (맛집·카페·쇼핑은 뺀다) */
const TICKET_CATEGORIES = new Set(["sight", "activity", "etc"]);

function PlaceCard({ place, isOrganizer, isTop, onVote, onStatus, onDelete, onEmoji, onOpenPhoto, city }: CardProps) {
  const { icon: CategoryIcon, label } = categoryOf(place.category);
  const canEdit = isOrganizer || place.addedByMe;
  const canDelete = place.status === "candidate" && canEdit;
  // 관광·체험이면 누구에게나 "입장권·투어 찾기"(클룩 제휴 링크)가 있어 메뉴를 보여 준다
  const ticketQuery = TICKET_CATEGORIES.has(place.category ?? "etc") && place.status !== "dropped"
    ? city && !place.name.includes(city) ? `${city} ${place.name}` : place.name
    : null;
  const showMenu = canEdit || ticketQuery !== null;

  return (
    <article
      onClick={(e) => {
        // 투표·메뉴·지도 링크를 누른 건 그대로 두고, 나머지 자리를 누르면 사진 크게 보기
        if ((e.target as HTMLElement).closest("button, a, [role=menu]")) return;
        onOpenPhoto();
      }}
      className={cn(
        "flex cursor-pointer gap-3 rounded-lg border p-3",
        // 밀기 줄 뒤 버튼이 비치지 않게 배경은 불투명하게
        place.status === "confirmed" ? "border-primary/40 bg-[color-mix(in_oklab,var(--accent)_40%,var(--card))]" : "border-border bg-card",
      )}
    >
      <button type="button" onClick={onOpenPhoto} aria-label={`${place.name} 사진 크게 보기`} className="shrink-0 rounded-md">
        <PlacePhoto googlePlaceId={place.googlePlaceId} place={place} className="size-16" />
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <h4 className="truncate font-semibold">{place.name}</h4>
          {place.status === "confirmed" ? (
            <Badge className="bg-primary text-primary-foreground">
              <CheckCircle2Icon /> 확정
            </Badge>
          ) : isTop ? (
            <Badge variant="secondary" className="bg-point-soft text-point-strong">
              1위
            </Badge>
          ) : null}
        </div>
        {place.category || place.address ? (
          <p className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
            {place.category ? (
              <>
                <CategoryIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="shrink-0">{label}</span>
              </>
            ) : null}
            {place.address ? <span className="truncate">{place.category ? "· " : ""}{place.address}</span> : null}
          </p>
        ) : null}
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
              {ticketQuery ? (
                <DropdownMenuItem
                  render={<a href={klookUrl(ticketQuery)} target="_blank" rel={AFFILIATE_REL} />}
                >
                  <TicketIcon /> 입장권·투어 찾기
                </DropdownMenuItem>
              ) : null}
              {canEdit ? (
                <DropdownMenuItem onClick={onEmoji}>
                  <SmileIcon /> 이모지 바꾸기
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <>
                  <DropdownMenuSeparator />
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
            variant="outline"
            size="sm"
            aria-pressed={place.votedByMe}
            aria-label={place.votedByMe ? `${place.name} 투표 취소` : `${place.name}에 투표`}
            onClick={onVote}
            // 투표한 하트는 보조색(살구)으로 채워서 "내가 고른 곳"이 바로 보이게
            className={cn("min-w-14", place.votedByMe && "border-point bg-point text-on-point hover:bg-point/90 hover:text-on-point")}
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
