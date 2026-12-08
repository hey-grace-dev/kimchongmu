"use client";

import { useMemo, useState } from "react";
import { CalendarDaysIcon, MapPinIcon, PencilIcon, Share2Icon, type LucideIcon } from "lucide-react";
import { shareInvite } from "@/lib/invite";
import { formatDateRangeShort } from "@/lib/format";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InviteShare } from "./InviteShare";
import { PlacesSection } from "./PlacesSection";
import { NextTodo, TripHero } from "./TripDashboard";
import { EditDatesDrawer, EditDestinationDrawer } from "./TripEditDrawers";
import { useCurrentTrip } from "./TripContext";

/**
 * 여행 홈 탭 (시안 1): 위는 남색 머리(여행 정보·D-day·숫자 네 칸), 그 위로 둥근 흰 시트가 겹쳐 올라온다.
 * 시트 안: 지금 할 일 → 가고 싶은 곳 → 멤버 → 초대
 */
export function TripHome() {
  const trip = useCurrentTrip();
  const dates = formatDateRangeShort(trip.startDate, trip.endDate);
  const isOrganizer = trip.myRole === "organizer";
  const [editing, setEditing] = useState<"destination" | "dates" | null>(null);
  // 좌표 객체를 렌더마다 새로 만들면 지도가 매번 다시 그려지므로, 좌표가 바뀔 때만 만든다
  const center = useMemo(
    () => (trip.lat != null && trip.lng != null ? { lat: trip.lat, lng: trip.lng } : undefined),
    [trip.lat, trip.lng],
  );
  return (
    <>
      <TripHero
        title={trip.title}
        facts={
          <div className="flex flex-wrap items-center gap-x-2">
            <TripFact
              icon={MapPinIcon}
              value={trip.city}
              empty="목적지 정하기"
              editLabel="목적지 바꾸기"
              canEdit={isOrganizer}
              onEdit={() => setEditing("destination")}
            />
            <TripFact
              icon={CalendarDaysIcon}
              value={dates}
              empty="여행 기간 정하기"
              editLabel="여행 기간 바꾸기"
              canEdit={isOrganizer}
              onEdit={() => setEditing("dates")}
            />
          </div>
        }
      />
      <EditDestinationDrawer open={editing === "destination"} onOpenChange={(o) => setEditing(o ? "destination" : null)} />
      <EditDatesDrawer open={editing === "dates"} onOpenChange={(o) => setEditing(o ? "dates" : null)} />

      {/* 남색 머리 위로 둥글게 겹쳐 올라오는 흰 시트 */}
      <div className="relative -mx-5 -mt-8 flex flex-1 flex-col rounded-t-3xl bg-background px-5 pt-5">
        <NextTodo />

        <PlacesSection tripId={trip.id} isOrganizer={isOrganizer} center={center} />

        <section className="mt-8" aria-labelledby="members-title">
          <div className="flex items-center justify-between">
            <h2 id="members-title" className="text-[19px] font-extrabold">
              멤버 {trip.members.length}명
            </h2>
            <Button variant="ghost" size="sm" className="text-point-strong" onClick={() => void shareInvite(trip.inviteCode, trip.title)}>
              <Share2Icon /> 초대
            </Button>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-3">
            {trip.members.map((m) => (
              <li key={m.id} className="flex w-14 flex-col items-center gap-1 text-center">
                <Avatar className="size-11">
                  {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt="" /> : null}
                  <AvatarFallback className="bg-primary-soft font-bold text-primary">{m.nickname.slice(0, 1)}</AvatarFallback>
                </Avatar>
                <span className="w-full truncate text-xs font-semibold">{m.nickname}</span>
                {m.role === "organizer" ? (
                  <Badge variant="secondary" className="-mt-0.5 h-4 bg-primary px-1.5 text-[10px] text-primary-foreground">
                    총무
                  </Badge>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-auto pt-10">
          <InviteShare code={trip.inviteCode} title={trip.title} />
        </div>
      </div>
    </>
  );
}

/**
 * 제목 밑 한 줄 (목적지·기간). 총무는 눌러서 바로 고친다 (연필 아이콘으로 누를 수 있다는 걸 알려 준다).
 * 멤버에게는 글자로만 보이고, 정해지지 않았으면 줄을 숨긴다.
 */
function TripFact({
  icon: Icon,
  value,
  empty,
  editLabel,
  canEdit,
  onEdit,
}: {
  icon: LucideIcon;
  value: string | null;
  empty: string;
  editLabel: string;
  canEdit: boolean;
  onEdit: () => void;
}) {
  if (!canEdit) {
    return value ? (
      <span className="inline-flex items-center gap-1 py-1">
        <Icon className="size-3.5" /> {value}
      </span>
    ) : null;
  }
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={value ? `${editLabel}: ${value}` : empty}
      className="-mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-white/10"
    >
      <Icon className="size-3.5" />
      {value ? <span>{value}</span> : <span className="font-semibold text-on-hero underline underline-offset-2">{empty}</span>}
      <PencilIcon className="size-3 opacity-60" aria-hidden />
    </button>
  );
}
