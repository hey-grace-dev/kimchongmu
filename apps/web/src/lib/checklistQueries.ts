"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addChecklistItem,
  addSuggestedChecklist,
  deleteChecklistItem,
  fetchChecklist,
  setChecklistDone,
  type ChecklistItem,
} from "@/lib/api";
import { settleAndRefresh } from "@/lib/queryUtils";

/**
 * 준비물 목록. 예약·할 일(bookingQueries)과 같은 방식:
 * 정답은 서버, 화면은 사본. 공용 준비물이 바뀌면 실시간 이벤트(checklist.updated)로 다시 불러온다.
 */
export const checklistKey = (tripId: number) => ["trips", tripId, "checklist"] as const;

export function useChecklist(tripId: number) {
  return useQuery({ queryKey: checklistKey(tripId), queryFn: () => fetchChecklist(tripId), refetchOnWindowFocus: false });
}

function useBase(tripId: number) {
  const qc = useQueryClient();
  const key = checklistKey(tripId);
  const setList = (fn: (list: ChecklistItem[]) => ChecklistItem[]) =>
    qc.setQueryData<ChecklistItem[]>(key, (list) => (list ? fn(list) : list));
  const replace = (item: ChecklistItem) => setList((list) => list.map((x) => (x.id === item.id ? item : x)));
  return { qc, key, setList, replace, onSettled: () => settleAndRefresh(qc, key) };
}

/** 체크·해제: 먼저 화면에 표시하고(낙관적 업데이트), 실패하면 되돌린다 */
export function useToggleChecklist(tripId: number) {
  const { qc, key, replace, onSettled } = useBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (item: ChecklistItem) => setChecklistDone(item.id, !item.done),
    onMutate: async (item) => {
      await qc.cancelQueries({ queryKey: key });
      replace({ ...item, done: !item.done });
    },
    onSuccess: (updated) => replace(updated),
    onError: (_e, item) => replace(item),
    onSettled,
  });
}

export function useAddChecklistItem(tripId: number) {
  const { setList, key, onSettled } = useBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (input: { title: string; personal: boolean }) => addChecklistItem(tripId, input),
    onSuccess: (item) => setList((list) => (list.some((x) => x.id === item.id) ? list : [...list, item])),
    onSettled,
  });
}

export function useAddSuggested(tripId: number) {
  const { qc, key, onSettled } = useBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (personal: boolean) => addSuggestedChecklist(tripId, personal),
    onSuccess: (list) => qc.setQueryData(key, list),
    onSettled,
  });
}

export function useDeleteChecklistItem(tripId: number) {
  const { setList, key, onSettled } = useBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (item: ChecklistItem) => deleteChecklistItem(item.id),
    onSuccess: (_v, item) => setList((list) => list.filter((x) => x.id !== item.id)),
    onSettled,
  });
}
