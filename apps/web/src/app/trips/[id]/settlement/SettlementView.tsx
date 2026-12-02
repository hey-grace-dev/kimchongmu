"use client";

import { useState } from "react";
import { ArrowRightIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { useDeleteExpense, useExpenses, useMe, useSettlement } from "@/lib/expenseQueries";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentTrip } from "../TripContext";
import { AddExpenseDrawer } from "./AddExpenseDrawer";

/**
 * 정산 탭
 * - 위: 누가 누구에게 얼마 보내면 끝나는지(송금 목록). 나와 관련된 송금은 강조
 * - 사람별 낸 돈·차액, 아래: 지출 목록. 계산은 서버가 하고 화면은 보여주기만 한다
 */
export function SettlementView() {
  const trip = useCurrentTrip();
  const { data: settlement } = useSettlement(trip.id);
  const { data: expenses } = useExpenses(trip.id);
  const { data: me } = useMe();
  const remove = useDeleteExpense(trip.id);
  const [adding, setAdding] = useState(false);
  const base = settlement?.baseCurrency ?? trip.baseCurrency;

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">정산</h1>
          <p className="mt-1 text-sm text-muted-foreground">기준 통화 {base}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <PlusIcon /> 지출 기록
        </Button>
      </div>

      {settlement === undefined || expenses === undefined ? (
        <div className="mt-6 flex flex-col gap-2" aria-busy="true" aria-label="정산 불러오는 중">
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-16 w-full rounded-lg" />
        </div>
      ) : expenses.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          아직 기록한 지출이 없어요.
          <br />
          누가 얼마를 냈는지 적어 두면 마지막에 송금할 금액을 계산해 드려요.
        </div>
      ) : (
        <>
          <section className="mt-6 rounded-lg border border-border bg-card p-4" aria-label="송금 목록">
            <p className="text-sm text-muted-foreground">총 지출 {formatMoney(settlement.totalSpent, base)}</p>
            {settlement.transfers.length === 0 ? (
              <p className="mt-2 font-semibold">보낼 돈이 없어요. 모두 똑같이 냈어요</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {settlement.transfers.map((t, i) => {
                  const mine = me && (t.from.id === me.id || t.to.id === me.id);
                  return (
                    <li
                      key={i}
                      className={cn("flex items-center gap-2 rounded-md px-3 py-2", mine ? "bg-accent font-semibold" : "bg-muted")}
                    >
                      <span className="truncate">{t.from.nickname}</span>
                      <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" aria-label="에게" />
                      <span className="truncate">{t.to.nickname}</span>
                      <span className="ml-auto shrink-0 tabular-nums">{formatMoney(t.amount, base)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="mt-6">
            <h2 className="text-xs font-semibold text-muted-foreground">사람별</h2>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {settlement.balances.map((b) => (
                <li key={b.person.id} className="flex items-center justify-between rounded-md px-1 py-1">
                  <span>
                    {b.person.nickname}
                    <span className="ml-2 text-xs text-muted-foreground">낸 돈 {formatMoney(b.paid, base)}</span>
                  </span>
                  <span className={cn("tabular-nums font-semibold", b.net > 0 && "text-primary", b.net < 0 && "text-danger")}>
                    {b.net > 0 ? "받을 돈 " : b.net < 0 ? "낼 돈 " : ""}
                    {formatMoney(Math.abs(b.net), base)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-6">
            <h2 className="text-xs font-semibold text-muted-foreground">지출 {expenses.length}건</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.payer.nickname}님이 냄 · {e.shares.length}명이 나눔
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatMoney(e.amount, e.currency)}</p>
                    {e.currency !== base ? (
                      <p className="text-xs text-muted-foreground tabular-nums">{formatMoney(e.amountInBase, base)}</p>
                    ) : null}
                  </div>
                  {e.canDelete ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${e.title} 지우기`}
                      onClick={() =>
                        remove.mutate(e, {
                          onSuccess: () => toast(`${e.title}을(를) 지웠어요`),
                          onError: () => toast.error("지우지 못했어요"),
                        })
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <AddExpenseDrawer
        tripId={trip.id}
        baseCurrency={trip.baseCurrency}
        localCurrency={trip.localCurrency}
        members={trip.members}
        meId={me?.id}
        open={adding}
        onClose={() => setAdding(false)}
      />
    </>
  );
}
