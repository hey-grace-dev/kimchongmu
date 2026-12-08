"use client";

import { useQuery } from "@tanstack/react-query";
import { PlusIcon, SparklesIcon } from "lucide-react";
import { toast } from "sonner";
import { fetchRecommendations, type GeoPlace, type Place } from "@/lib/api";
import { categoryOf } from "@/lib/places";
import { useAddPlace } from "@/lib/placeQueries";
import { Button } from "@/components/ui/button";
import { PlacePhoto } from "@/components/PlacePhoto";
import { Skeleton } from "@/components/ui/skeleton";

export const recommendationsKey = (tripId: number) => ["trips", tripId, "recommendations"] as const;

export function useRecommendations(tripId: number, enabled: boolean) {
  return useQuery({
    queryKey: recommendationsKey(tripId),
    queryFn: () => fetchRecommendations(tripId),
    enabled,
    staleTime: 60 * 60 * 1000, // 추천은 자주 바뀌지 않는다 (서버도 하루 캐시)
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/**
 * 목적지 근처 추천 장소 "이런 곳은 어때요?" (Google 검색 결과). "+"를 누르면 바로 후보로 올라간다.
 * 이미 후보에 있는 곳(이름이 같은 곳)은 빼고 보여준다.
 */
export function Recommendations({ tripId, places }: { tripId: number; places: Place[] }) {
  const { data, isLoading } = useRecommendations(tripId, true);
  const add = useAddPlace(tripId);
  const taken = new Set(places.map((p) => p.name));
  const list = (data ?? []).filter((r) => !taken.has(r.name));

  async function addOne(r: GeoPlace) {
    try {
      await add.mutateAsync({
        name: r.name,
        address: r.address ?? undefined,
        localAddress: r.localAddress ?? undefined,
        mapUrl: r.mapUrl ?? undefined,
        category: r.category,
        lat: r.lat ?? undefined,
        lng: r.lng ?? undefined,
        googlePlaceId: r.placeId,
      });
      toast.success(`"${r.name}"을(를) 후보로 올렸어요`);
    } catch {
      toast.error("후보로 올리지 못했어요");
    }
  }

  if (!isLoading && list.length === 0) return null;
  return (
    <section className="mt-6" aria-label="추천 장소">
      <h3 className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
        <SparklesIcon className="size-3.5" /> 이런 곳은 어때요?
      </h3>
      <ul data-no-tab-swipe className="-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1">
        {isLoading
          ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-48 w-44 shrink-0 rounded-lg" />)
          : list.map((r) => {
              const { icon: Icon, label } = categoryOf(r.category);
              return (
                <li key={r.placeId} className="flex w-44 shrink-0 flex-col justify-between gap-2 overflow-hidden rounded-lg border border-border bg-card pb-3">
                  <PlacePhoto googlePlaceId={r.placeId} className="h-24 w-full rounded-none" />
                  <div className="min-w-0 px-3">
                    <p className="line-clamp-2 text-sm font-semibold">{r.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <Icon className="size-3" /> {label}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" className="mx-3" onClick={() => void addOne(r)} disabled={add.isPending}>
                    <PlusIcon /> 후보로
                  </Button>
                </li>
              );
            })}
      </ul>
      <p className="mt-1 text-right text-[10px] text-muted-foreground">장소·사진 Google 제공</p>
    </section>
  );
}
