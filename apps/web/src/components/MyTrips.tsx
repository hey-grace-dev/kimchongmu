"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchMyTrips, type TripSummary } from "@/lib/api";
import { tripSubtitle } from "@/lib/format";

/** 로그인한 사람의 여행 목록. 로그인 안 했거나 여행이 없으면 아무것도 그리지 않는다. */
export function MyTrips() {
  const [trips, setTrips] = useState<TripSummary[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMyTrips()
      .then((t) => !cancelled && setTrips(t))
      .catch(() => !cancelled && setTrips([])); // 401(로그인 전)이면 빈 목록처럼 처리
    return () => {
      cancelled = true;
    };
  }, []);

  if (!trips || trips.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="text-sm font-semibold text-text-muted">내 여행</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {trips.map((t) => (
          <li key={t.id}>
            <Link
              href={`/trips/${t.id}`}
              className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 hover:bg-bg-subtle"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{t.title}</p>
                <p className="truncate text-sm text-text-muted">
                  {[tripSubtitle(t), `${t.memberCount}명`].filter(Boolean).join(" · ")}
                </p>
              </div>
              {t.myRole === "organizer" ? (
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">총무</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
