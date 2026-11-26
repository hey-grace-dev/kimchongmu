"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, CalendarDaysIcon, MapPinIcon, SearchXIcon } from "lucide-react";
import { ApiError, fetchTrip, type Trip } from "@/lib/api";
import { formatDateRange } from "@/lib/format";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { InviteShare } from "./InviteShare";
import { PlacesSection } from "./PlacesSection";

type State = { kind: "loading" } | { kind: "notFound" } | { kind: "error" } | { kind: "ok"; trip: Trip };

export function TripView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchTrip(id)
      .then((trip) => !cancelled && setState({ kind: "ok", trip }))
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(`/trips/${id}`)}`);
        } else if (e instanceof ApiError && e.status === 404) {
          setState({ kind: "notFound" });
        } else {
          setState({ kind: "error" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, router]);

  if (state.kind === "loading") return <TripSkeleton />;
  if (state.kind === "notFound" || state.kind === "error") {
    return (
      <div className="mt-16 flex flex-col items-center text-center">
        <SearchXIcon className="size-10 text-muted-foreground" />
        <p className="mt-4 font-semibold">
          {state.kind === "notFound" ? "여행을 찾을 수 없어요" : "여행을 불러오지 못했어요"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {state.kind === "notFound" ? "초대받은 여행이라면 받은 초대 링크로 다시 들어와 주세요." : "잠시 후 다시 시도해 주세요."}
        </p>
        <Link href="/" className="mt-6 text-sm font-semibold text-primary">
          처음으로
        </Link>
      </div>
    );
  }

  const { trip } = state;
  const dates = formatDateRange(trip.startDate, trip.endDate);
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

      <PlacesSection tripId={trip.id} isOrganizer={trip.myRole === "organizer"} />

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

      <div className="mt-auto pt-10">
        <InviteShare code={trip.inviteCode} title={trip.title} />
      </div>
    </>
  );
}

/**
 * 불러오는 동안 실제 화면과 같은 자리에 회색 막대를 보여준다(스켈레톤).
 * "불러오는 중…" 글자보다 화면이 덜 흔들리고, 무엇이 나올지 미리 짐작할 수 있다.
 */
function TripSkeleton() {
  return (
    <div aria-busy="true" aria-label="여행 불러오는 중">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="mt-5 h-8 w-3/4" />
      <Skeleton className="mt-3 h-4 w-1/2" />
      <Skeleton className="mt-10 h-4 w-20" />
      <div className="mt-3 flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 rounded-lg border border-border px-4 py-3">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
