"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { fetchMyTrips } from "@/lib/api";
import { useMe } from "@/lib/expenseQueries";
import { tripSubtitle } from "@/lib/format";

/**
 * 로그인한 사람의 여행 목록. 로그인 안 했으면 아무것도 그리지 않고, 여행이 없으면 시작 안내를 보여준다.
 * 로그인을 먼저 확인하고 그때만 목록을 부른다 (로그인 안 한 방문자에게 401 오류가 쌓이지 않게).
 */
export function MyTrips() {
  const { data: me } = useMe();
  const { data: trips } = useQuery({ queryKey: ["my-trips"], queryFn: fetchMyTrips, enabled: !!me, retry: false });

  if (!trips) return null;
  if (trips.length === 0) {
    return (
      <p className="mt-8 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-text-muted">
        아직 여행이 없어요.
        <br />
        새 여행을 만들거나, 받은 초대 링크로 들어와 주세요.
      </p>
    );
  }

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
