"use client";

import { useMemo, useState } from "react";
import { CalendarDaysIcon, MapPinIcon, PencilIcon, type LucideIcon } from "lucide-react";
import { formatDateRange } from "@/lib/format";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { NotificationToggle } from "@/components/NotificationToggle";
import { InviteShare } from "./InviteShare";
import { PlacesSection } from "./PlacesSection";
import { TripDashboard } from "./TripDashboard";
import { EditDatesDrawer, EditDestinationDrawer } from "./TripEditDrawers";
import { useCurrentTrip } from "./TripContext";

/** 여행 홈 탭: 여행 정보, 한눈에 보기(남은 일), 후보·투표, 멤버, 초대 */
export function TripHome() {
  const trip = useCurrentTrip();
  const dates = formatDateRange(trip.startDate, trip.endDate);
  const isOrganizer = trip.myRole === "organizer";
  const [editing, setEditing] = useState<"destination" | "dates" | null>(null);
  // 좌표 객체를 렌더마다 새로 만들면 지도가 매번 다시 그려지므로, 좌표가 바뀔 때만 만든다
  const center = useMemo(
    () => (trip.lat != null && trip.lng != null ? { lat: trip.lat, lng: trip.lng } : undefined),
    [trip.lat, trip.lng],
  );
  return (
    <>
      <h1 className="text-2xl font-bold">{trip.title}</h1>
      <div className="mt-2 flex flex-col items-start gap-0.5 text-sm text-muted-foreground">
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
      <EditDestinationDrawer open={editing === "destination"} onOpenChange={(o) => setEditing(o ? "destination" : null)} />
      <EditDatesDrawer open={editing === "dates"} onOpenChange={(o) => setEditing(o ? "dates" : null)} />

      <TripDashboard />

      <PlacesSection
        tripId={trip.id}
        isOrganizer={isOrganizer}
        center={center}
      />

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-muted-foreground">멤버 {trip.members.length}명</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {trip.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
              <Avatar>
                {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt="" /> : null}
                <AvatarFallback>{m.nickname.slice(0, 1)}</AvatarFallback>
              </Avatar>
              <span className="font-semibold">{m.nickname}</span>
              {m.role === "organizer" ? (
                <Badge variant="secondary" className="ml-auto bg-accent text-primary">
                  총무
                </Badge>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <NotificationToggle />

      <div className="mt-auto pt-10">
        <InviteShare code={trip.inviteCode} title={trip.title} />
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
      <span className="inline-flex items-center gap-1.5 py-1">
        <Icon className="size-4" /> {value}
      </span>
    ) : null;
  }
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={value ? `${editLabel}: ${value}` : empty}
      className="-mx-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-muted"
    >
      <Icon className="size-4" />
      {value ? <span>{value}</span> : <span className="font-medium text-primary">{empty}</span>}
      <PencilIcon className="size-3 opacity-60" aria-hidden />
    </button>
  );
}
