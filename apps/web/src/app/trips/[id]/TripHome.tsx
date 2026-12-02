"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeftIcon, CalendarDaysIcon, MapPinIcon } from "lucide-react";
import { formatDateRange } from "@/lib/format";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { NotificationToggle } from "@/components/NotificationToggle";
import { InviteShare } from "./InviteShare";
import { PlacesSection } from "./PlacesSection";
import { TripDashboard } from "./TripDashboard";
import { useCurrentTrip } from "./TripContext";

/** 여행 홈 탭: 여행 정보, 한눈에 보기(남은 일), 후보·투표, 멤버, 초대 */
export function TripHome() {
  const trip = useCurrentTrip();
  const dates = formatDateRange(trip.startDate, trip.endDate);
  // 좌표 객체를 렌더마다 새로 만들면 지도가 매번 다시 그려지므로, 좌표가 바뀔 때만 만든다
  const center = useMemo(
    () => (trip.lat != null && trip.lng != null ? { lat: trip.lat, lng: trip.lng } : undefined),
    [trip.lat, trip.lng],
  );
  return (
    <>
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeftIcon className="size-4" /> 내 여행
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{trip.title}</h1>
      <div className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
        {trip.city ? (
          <span className="inline-flex items-center gap-1.5">
            <MapPinIcon className="size-4" /> {trip.city}
          </span>
        ) : null}
        {dates ? (
          <span className="inline-flex items-center gap-1.5">
            <CalendarDaysIcon className="size-4" /> {dates}
          </span>
        ) : null}
      </div>

      <TripDashboard />

      <PlacesSection
        tripId={trip.id}
        isOrganizer={trip.myRole === "organizer"}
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
