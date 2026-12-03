"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchTrip, updateTripDates, updateTripDestination } from "@/lib/api";

/**
 * ["trip", id]로 따로 둔다. ["trips", id]로 하면 키가 앞에서부터 일치하는 것을 모두 고르는 규칙 때문에
 * 여행 정보만 다시 불러올 때 ["trips", id, "places"]·["trips", id, "itinerary"]까지 함께 다시 불러오게 된다.
 */
export const tripKey = (tripId: number) => ["trip", tripId] as const;

/** 여행 상세(이름·날짜·멤버). 여행 화면의 탭들이 함께 쓰고, 탭을 옮겨도 다시 불러오지 않는다 */
export function useTrip(tripId: number, enabled = true) {
  return useQuery({
    queryKey: tripKey(tripId),
    queryFn: () => fetchTrip(tripId),
    enabled,
    refetchOnWindowFocus: false,
    retry: false, // 401·404는 다시 시도해도 같다
  });
}

export function useUpdateTripDates(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: tripKey(tripId),
    mutationFn: ({ startDate, endDate }: { startDate: string; endDate: string }) =>
      updateTripDates(tripId, startDate, endDate),
    onSuccess: (trip) => qc.setQueryData(tripKey(tripId), trip),
  });
}

/** 총무: 목적지 바꾸기. 바뀐 목적지에 맞는 추천 장소도 다시 불러온다 */
export function useUpdateTripDestination(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: tripKey(tripId),
    mutationFn: (input: Parameters<typeof updateTripDestination>[1]) => updateTripDestination(tripId, input),
    onSuccess: (trip) => {
      qc.setQueryData(tripKey(tripId), trip);
      void qc.invalidateQueries({ queryKey: ["trips", tripId, "recommendations"] });
    },
  });
}
