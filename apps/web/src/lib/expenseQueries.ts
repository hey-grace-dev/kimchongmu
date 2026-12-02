"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createExpense, deleteExpense, fetchExpenses, fetchMe, fetchSettlement, type CreateExpenseInput, type Expense } from "@/lib/api";
import { settleAndRefresh } from "@/lib/queryUtils";

/**
 * 지출 목록과 정산 결과. 지출이 바뀌면 정산 결과도 바뀌므로, 바꾸는 요청이 끝나면 둘 다 다시 불러온다.
 * 정산 계산은 서버가 한다(한 곳에서만 계산해야 사람마다 다른 결과가 나오지 않는다).
 */
export const expensesKey = (tripId: number) => ["trips", tripId, "expenses"] as const;
export const settlementKey = (tripId: number) => ["trips", tripId, "settlement"] as const;

export function useExpenses(tripId: number) {
  return useQuery({ queryKey: expensesKey(tripId), queryFn: () => fetchExpenses(tripId), refetchOnWindowFocus: false });
}

export function useSettlement(tripId: number) {
  return useQuery({ queryKey: settlementKey(tripId), queryFn: () => fetchSettlement(tripId), refetchOnWindowFocus: false });
}

/** 지금 로그인한 사람 (정산에서 "나"를 강조할 때). 거의 바뀌지 않으므로 한 번만 불러온다 */
export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: fetchMe, staleTime: Infinity, refetchOnWindowFocus: false });
}

function useExpenseMutationBase(tripId: number) {
  const qc = useQueryClient();
  const key = expensesKey(tripId);
  return {
    qc,
    key,
    onSettled: () => {
      settleAndRefresh(qc, key);
      void qc.invalidateQueries({ queryKey: settlementKey(tripId) });
    },
  };
}

export function useCreateExpense(tripId: number) {
  const { qc, key, onSettled } = useExpenseMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (input: CreateExpenseInput) => createExpense(tripId, input),
    onSuccess: (e) => qc.setQueryData<Expense[]>(key, (list) => (list && !list.some((x) => x.id === e.id) ? [e, ...list] : list)),
    onSettled,
  });
}

export function useDeleteExpense(tripId: number) {
  const { qc, key, onSettled } = useExpenseMutationBase(tripId);
  return useMutation({
    mutationKey: key,
    mutationFn: (e: Expense) => deleteExpense(e.id),
    onSuccess: (_v, e) => qc.setQueryData<Expense[]>(key, (list) => list?.filter((x) => x.id !== e.id)),
    onSettled,
  });
}
