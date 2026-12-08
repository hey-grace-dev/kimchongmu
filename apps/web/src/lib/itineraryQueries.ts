"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type AddItineraryInput,
  ApiError,
  addItineraryItem,
  byItineraryOrder,
  deleteItineraryItem,
  fetchItinerary,
  moveItineraryItem,
  updateItineraryItem,
  updateItineraryLocation,
  type ItineraryItem,
} from "@/lib/api";
import { settleAndRefresh } from "@/lib/queryUtils";

/**
 * 일정을 TanStack Query로 관리한다. 구조는 후보 목록(placeQueries)과 같다.
 * - 정답은 서버. 실시간 이벤트(itinerary.*)가 오면 다시 불러온다.
 * - 같은 mutationKey로 묶어, 내 요청이 진행 중일 때는 다시 불러오기를 미룬다(깜빡임 방지).
 */
export const itineraryKey = (tripId: number) => ["trips", tripId, "itinerary"] as const;

export function useItinerary(tripId: number) {
  return useQuery({
    queryKey: itineraryKey(tripId),
    queryFn: () => fetchItinerary(tripId),
    refetchOnWindowFocus: false, // 탭 복귀 새로고침은 useTripEvents가 맡는다
  });
}

/**
 * 화면에서 먼저 옮겨 놓기(낙관적 업데이트).
 * 서버와 같은 규칙: itemId를 dayDate의 afterItemId 다음에 넣고, 그날 순서를 0,1,2…로 다시 매긴다.
 */
export function applyMove(
  items: ItineraryItem[],
  itemId: number,
  dayDate: string,
  afterItemId: number | null,
): ItineraryItem[] {
  const moving = items.find((i) => i.id === itemId);
  if (!moving) return items;
  const day = items
    .filter((i) => i.dayDate === dayDate && i.id !== itemId)
    .sort(byItineraryOrder);
  const at = afterItemId === null ? 0 : day.findIndex((i) => i.id === afterItemId) + 1;
  // 서버도 성공하면 version을 1 올린다. 같이 올려 두어야 바로 이어서 한 번 더 옮길 때 409가 나지 않는다
  day.splice(at, 0, { ...moving, dayDate, version: moving.version + 1 });
  const reordered = new Map(day.map((item, index) => [item.id, { ...item, sortOrder: index }]));
  return items.map((i) => reordered.get(i.id) ?? i);
}

function useBase(tripId: number) {
  const qc = useQueryClient();
  const key = itineraryKey(tripId);
  const setItems = (fn: (items: ItineraryItem[]) => ItineraryItem[]) =>
    qc.setQueryData<ItineraryItem[]>(key, (items) => (items ? fn(items) : items));
  return { qc, key, setItems, onSettled: () => settleAndRefresh(qc, key) };
}

type MoveInput = { item: ItineraryItem; dayDate: string; afterItemId: number | null };

/**
 * 옮기기. move/moveAsync를 쓴다(mutate를 바로 부르지 않는다).
 * 화면을 먼저 바꾸는 일(낙관적 업데이트)을 onMutate가 아니라 호출한 순간 "동기로" 한다.
 * onMutate는 한 박자 늦게 실행돼서, 드래그를 놓은 직후 그 사이에 예전 순서가 한 번 보였다가 바뀌는
 * 깜빡임이 생긴다(브라우저 두 개로 확인).
 */
export function useMoveItinerary(tripId: number) {
  const { qc, key, setItems, onSettled } = useBase(tripId);
  const mutation = useMutation({
    mutationKey: key,
    // 옮기기는 한 번에 하나씩 보낸다. 같은 항목을 연달아 옮길 때 앞 요청보다 뒤 요청이 먼저 도착하면
    // version이 어긋나 괜히 409가 나기 때문
    scope: { id: `itinerary-move-${tripId}` },
    mutationFn: (input: MoveInput) =>
      moveItineraryItem(input.item.id, { version: input.item.version, dayDate: input.dayDate, afterItemId: input.afterItemId }),
    onSuccess: (items) => qc.setQueryData(key, items),
    // 실패하면 onSettled의 다시 불러오기가 서버 상태로 되돌린다
    onSettled,
  });

  function applyNow({ item, dayDate, afterItemId }: MoveInput) {
    // 진행 중인 목록 요청을 버린다. revert: false — 기본값(true)은 요청 전 값으로 되돌려 방금 바꾼 화면을 지운다
    void qc.cancelQueries({ queryKey: key }, { revert: false });
    setItems((items) => applyMove(items, item.id, dayDate, afterItemId));
  }

  return {
    isPending: mutation.isPending,
    move: (input: MoveInput, options?: Parameters<typeof mutation.mutate>[1]) => {
      applyNow(input);
      mutation.mutate(input, options);
    },
    moveAsync: (input: MoveInput) => {
      applyNow(input);
      return mutation.mutateAsync(input);
    },
  };
}

export function useAddItinerary(tripId: number) {
  const { key, setItems, onSettled } = useBase(tripId);
  const qc = useQueryClient();
  return useMutation({
    mutationKey: key,
    mutationFn: (input: AddItineraryInput) => addItineraryItem(tripId, input),
    onSuccess: (item, input) => {
      setItems((items) => (items.some((i) => i.id === item.id) ? items : [...items, item]));
      // 지도에서 새 장소를 넣었으면 확정 장소 목록에도 새로 생겼다
      if (input.place) void qc.invalidateQueries({ queryKey: ["trips", tripId, "places"] });
    },
    onSettled,
  });
}

export function useUpdateItinerary(tripId: number) {
  const { key, setItems, onSettled } = useBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: ({ item, ...input }: { item: ItineraryItem; startTime: string | null; memo: string | null; title: string | null }) =>
      updateItineraryItem(item.id, { version: item.version, ...input }),
    onSuccess: (updated) => setItems((items) => items.map((i) => (i.id === updated.id ? updated : i))),
    onSettled,
  });
}

/** 직접 적은 일정의 지도 위치 붙이기·떼기 */
export function useLocateItinerary(tripId: number) {
  const { key, setItems, onSettled } = useBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: ({ item, location }: { item: ItineraryItem; location: { lat: number; lng: number; address: string | null } | null }) =>
      updateItineraryLocation(item.id, item.version, location),
    onSuccess: (updated) => setItems((items) => items.map((i) => (i.id === updated.id ? updated : i))),
    onSettled,
  });
}

export function useDeleteItinerary(tripId: number) {
  const { key, setItems, onSettled } = useBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (item: ItineraryItem) => deleteItineraryItem(item.id),
    onSuccess: (_v, item) => setItems((items) => items.filter((i) => i.id !== item.id)),
    onSettled,
  });
}

/** 일정 바꾸기 실패 문구: 다른 사람이 먼저 바꿔서 409면 최신으로 맞췄다고 알린다 */
export function conflictMessage(e: unknown, fallback: string) {
  return e instanceof ApiError && e.status === 409 ? "다른 사람이 먼저 바꿨어요. 최신 일정으로 맞췄어요" : fallback;
}
