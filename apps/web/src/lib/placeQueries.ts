"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  addPlace,
  changePlaceStatus,
  deletePlace,
  fetchPlaces,
  setVote,
  type AddPlaceInput,
  type Place,
} from "@/lib/api";

/**
 * 후보 목록을 TanStack Query로 관리한다.
 * - 목록의 "정답"은 서버(GET /api/trips/{id}/places)다. 화면은 그 사본(캐시)을 보여준다.
 * - 실시간 이벤트가 오면 캐시를 "낡음"으로 표시(invalidate)하고 다시 불러온다 → useTripEvents
 * - 같은 데이터를 다시 받아 오면 TanStack Query가 기존 객체를 그대로 재사용해서(structural sharing)
 *   화면이 다시 그려지지 않는다. 그래서 내 동작이 이벤트로 되돌아와도 깜빡이지 않는다.
 */
export const placesKey = (tripId: number) => ["trips", tripId, "places"] as const;

export function usePlaces(tripId: number) {
  return useQuery({
    queryKey: placesKey(tripId),
    queryFn: () => fetchPlaces(tripId),
    // 탭으로 돌아왔을 때의 새로고침은 useTripEvents가 다시 연결하면서 한 번만 한다
    refetchOnWindowFocus: false,
  });
}

/**
 * 이 여행의 후보를 바꾸는 요청이 아직 진행 중인지.
 * 진행 중에 목록을 다시 불러오면, 서버가 아직 내 변경을 반영하기 전의 목록이 와서
 * 낙관적으로 바꿔 둔 화면(예: 하트 켜짐)을 덮어쓴다 → 꺼졌다 켜지는 깜빡임.
 * 그래서 진행 중일 때는 다시 불러오기를 미루고, 마지막 요청이 끝날 때 한 번만 불러온다.
 */
export function isMutatingPlaces(qc: QueryClient, tripId: number) {
  return qc.isMutating({ mutationKey: placesKey(tripId) }) > 0;
}

/** 이벤트 등으로 목록을 다시 불러와야 할 때. 내 요청이 진행 중이면 그 요청이 끝날 때 불러온다. */
export function refreshPlaces(qc: QueryClient, tripId: number) {
  if (isMutatingPlaces(qc, tripId)) return;
  void qc.invalidateQueries({ queryKey: placesKey(tripId) });
}

/** 모든 후보 변경 요청에 공통: 같은 mutationKey + 마지막 요청이 끝나면 한 번 다시 불러오기 */
function usePlaceMutationBase(tripId: number) {
  const qc = useQueryClient();
  const key = placesKey(tripId);
  const setPlaces = (fn: (list: Place[]) => Place[]) => qc.setQueryData<Place[]>(key, (list) => (list ? fn(list) : list));
  const replace = (updated: Place) => setPlaces((list) => list.map((p) => (p.id === updated.id ? updated : p)));
  return {
    qc,
    key,
    setPlaces,
    replace,
    // onSettled 시점에는 지금 끝난 요청도 아직 "진행 중" 하나로 센다 → 1이면 마지막 요청
    onSettled: () => {
      if (qc.isMutating({ mutationKey: key }) === 1) void qc.invalidateQueries({ queryKey: key });
    },
  };
}

/**
 * 투표·취소. 낙관적 업데이트: 화면을 먼저 바꾸고 서버에 알린다.
 * 실패하면 그 장소만 원래 값으로 되돌린다 (목록 전체를 되돌리면 동시에 진행 중인 다른 변경까지 지워진다).
 */
export function useVote(tripId: number) {
  const { qc, key, replace, onSettled } = usePlaceMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: ({ place, on }: { place: Place; on: boolean }) => setVote(place.id, on),
    onMutate: async ({ place, on }) => {
      // 이미 출발한 목록 요청이 늦게 도착해 낙관적 값을 덮어쓰지 않도록 취소한다
      await qc.cancelQueries({ queryKey: key });
      replace({ ...place, votedByMe: on, voteCount: place.voteCount + (on ? 1 : -1) });
    },
    onSuccess: (updated) => replace(updated),
    onError: (_e, { place }) => replace(place),
    onSettled,
  });
}

export function useChangePlaceStatus(tripId: number) {
  const { key, replace, onSettled } = usePlaceMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: ({ place, action }: { place: Place; action: "confirm" | "drop" | "reopen" }) =>
      changePlaceStatus(place.id, action),
    onSuccess: (updated) => replace(updated),
    onSettled,
  });
}

export function useDeletePlace(tripId: number) {
  const { key, setPlaces, onSettled } = usePlaceMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (place: Place) => deletePlace(place.id),
    onSuccess: (_v, place) => setPlaces((list) => list.filter((p) => p.id !== place.id)),
    onSettled,
  });
}

export function useAddPlace(tripId: number) {
  const { key, setPlaces, onSettled } = usePlaceMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (input: AddPlaceInput) => addPlace(tripId, input),
    // 이벤트로 먼저 다시 불러와 이미 들어 있을 수도 있으니, 없을 때만 붙인다
    onSuccess: (place) => setPlaces((list) => (list.some((p) => p.id === place.id) ? list : [...list, place])),
    onSettled,
  });
}
