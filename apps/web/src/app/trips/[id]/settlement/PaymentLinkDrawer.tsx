"use client";

import { type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, updatePaymentLink, type Me } from "@/lib/api";
import { settlementKey } from "@/lib/expenseQueries";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

type Props = { tripId: number; current: string | null | undefined; open: boolean; onOpenChange: (open: boolean) => void };

/**
 * 내 송금 링크 등록. 정산에서 나에게 보낼 사람이 "송금하기"를 누르면 이 링크가 열린다.
 * 계좌번호는 받지 않는다: 토스·카카오페이 링크만 저장하고, 돈은 그 앱 안에서만 오간다.
 */
export function PaymentLinkDrawer({ tripId, current, open, onOpenChange }: Props) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: updatePaymentLink,
    onSuccess: ({ link }) => {
      qc.setQueryData<Me | null>(["me"], (me) => (me ? { ...me, paymentLink: link } : me));
      void qc.invalidateQueries({ queryKey: settlementKey(tripId) });
      toast.success(link ? "송금 링크를 저장했어요" : "송금 링크를 지웠어요");
      onOpenChange(false);
    },
    onError: (err) =>
      toast.error(err instanceof ApiError && err.status === 400 ? "토스(toss.me)나 카카오페이 송금 링크만 넣을 수 있어요" : "저장하지 못했어요"),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const link = (new FormData(e.currentTarget).get("link") as string).trim();
    save.mutate(link || null);
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {open ? (
          <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-col">
            <DrawerHeader>
              <DrawerTitle>내 송금 링크</DrawerTitle>
              <DrawerDescription className="break-keep">
                넣어 두면 나에게 보낼 친구가 정산 화면에서 바로 송금할 수 있어요. 토스는 토스 앱 → 전체 → 토스아이디, 카카오페이는 송금 →
                송금코드에서 링크를 복사해요.
              </DrawerDescription>
            </DrawerHeader>
            <div className="flex flex-col gap-2 px-5">
              <Label htmlFor="payment-link">링크</Label>
              <Input
                id="payment-link"
                name="link"
                inputMode="url"
                autoComplete="off"
                placeholder="toss.me/아이디 또는 qr.kakaopay.com/…"
                defaultValue={current ?? ""}
              />
            </div>
            <DrawerFooter>
              <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
                {save.isPending ? <Spinner /> : null} 저장
              </Button>
              {current ? (
                <Button type="button" variant="ghost" className="w-full" disabled={save.isPending} onClick={() => save.mutate(null)}>
                  링크 지우기
                </Button>
              ) : null}
            </DrawerFooter>
          </form>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
