"use client";

import { useState } from "react";
import { ArrowRightIcon, LinkIcon, PlusIcon, SendIcon, Trash2Icon } from "lucide-react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { useDeleteExpense, useExpenses, useMe, useSettlement } from "@/lib/expenseQueries";
import { currencyDigits, formatMoney } from "@/lib/money";
import { useOpenedOnce } from "@/lib/useOpenedOnce";
import { usePendingExpenses } from "@/lib/pendingExpenses";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentTrip } from "../TripContext";
import { AddExpenseDrawer } from "./AddExpenseDrawer";

/** 송금 링크 등록 서랍은 처음 열 때 불러온다 */
const PaymentLinkDrawer = dynamic(() => import("./PaymentLinkDrawer").then((m) => m.PaymentLinkDrawer), { ssr: false });

/**
 * 송금하기: 금액을 복사해 두고 받는 사람의 토스·카카오페이 링크를 연다.
 * (링크에 금액을 붙이는 방법은 앱마다 달라서, 열린 화면에 붙여 넣을 수 있게 복사해 둔다)
 */
async function openTransfer(link: string, amountMinor: number, currency: string) {
  const amount = (amountMinor / 10 ** currencyDigits(currency)).toString();
  try {
    await navigator.clipboard.writeText(amount);
    toast.success(`금액 ${amount}을(를) 복사했어요. 송금 화면에 붙여 넣어 주세요`);
  } catch {
    // 복사가 막힌 브라우저면 링크만 연다
  }
  window.open(link, "_blank", "noopener,noreferrer");
}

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
  const [editingLink, setEditingLink] = useState(false);
  const pending = usePendingExpenses(trip.id);
  const linkDrawerLoaded = useOpenedOnce(editingLink);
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
      ) : expenses.length === 0 && pending.length === 0 ? (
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
              <p className="mt-2 font-semibold">보낼 돈 없음</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {settlement.transfers.map((t, i) => {
                  const mine = me && (t.from.id === me.id || t.to.id === me.id);
                  const iSend = me?.id === t.from.id;
                  return (
                    <li key={i} className={cn("rounded-md px-3 py-2", mine ? "bg-accent font-semibold" : "bg-muted")}>
                      <div className="flex items-center gap-2">
                        <span className="truncate">{t.from.nickname}</span>
                        <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" aria-label="에게" />
                        <span className="truncate">{t.to.nickname}</span>
                        <span className="ml-auto shrink-0 tabular-nums">{formatMoney(t.amount, base)}</span>
                      </div>
                      {iSend && t.toPaymentLink ? (
                        <Button size="sm" className="mt-2 w-full" onClick={() => openTransfer(t.toPaymentLink!, t.amount, base)}>
                          <SendIcon /> {t.to.nickname}님에게 송금하기
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            {/* 나에게 보낼 사람이 있는데 송금 링크가 없으면 등록을 권한다. 있으면 바꾸기만 작게 */}
            {me && !me.demo ? (
              settlement.transfers.some((t) => t.to.id === me.id) && !me.paymentLink ? (
                <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => setEditingLink(true)}>
                  <LinkIcon /> 내 송금 링크 넣기 (바로 받기)
                </Button>
              ) : (
                <button type="button" className="mt-3 text-xs text-muted-foreground underline" onClick={() => setEditingLink(true)}>
                  {me.paymentLink ? "내 송금 링크 바꾸기" : "내 송금 링크 넣기"}
                </button>
              )
            ) : null}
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
              {/* 인터넷이 끊긴 동안 기록해 둔 것: 연결되면 자동으로 보내고, 그 전에는 정산에 들어가지 않는다 */}
              {pending.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-lg border border-dashed border-border bg-card p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.input.title}</p>
                    <p className="text-xs text-muted-foreground">인터넷이 연결되면 보내요 · 정산에는 아직 안 들어갔어요</p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatMoney(p.input.amount, p.input.currency)}</p>
                </li>
              ))}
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

      {linkDrawerLoaded ? (
        <PaymentLinkDrawer tripId={trip.id} current={me?.paymentLink} open={editingLink} onOpenChange={setEditingLink} />
      ) : null}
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
