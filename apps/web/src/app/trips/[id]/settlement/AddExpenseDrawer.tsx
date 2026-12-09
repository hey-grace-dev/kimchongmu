"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckIcon } from "lucide-react";
import { toast } from "sonner";
import { enqueueExpense, isNetworkError } from "@/lib/pendingExpenses";
import { fetchExchangeRate, type ExchangeRate, type Member } from "@/lib/api";
import { useCreateExpense } from "@/lib/expenseQueries";
import { currencyDigits, formatMoney, parseMoney } from "@/lib/money";
import { CurrencySelect } from "@/components/CurrencySelect";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";

type Props = {
  tripId: number;
  baseCurrency: string;
  /** 목적지 나라 통화. 처음 기록할 때 기본으로 고른다 */
  localCurrency: string | null;
  members: Member[];
  meId: number | undefined;
  open: boolean;
  onClose: () => void;
};

/** 여행마다 마지막에 고른 통화를 기억한다 (여행 중에는 보통 같은 현지 통화를 계속 쓴다) */
const lastCurrencyKey = (tripId: number) => `kimchongmu:last-currency:${tripId}`;

function readLastCurrency(tripId: number): string | null {
  try {
    return localStorage.getItem(lastCurrencyKey(tripId));
  } catch {
    return null;
  }
}

/** 지출 기록 서랍: 어디에, 얼마(통화), 환율, 누가 냈고, 누구와 나눌지 */
export function AddExpenseDrawer({ open, onClose, ...rest }: Props) {
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>{open ? <ExpenseForm onClose={onClose} {...rest} /> : null}</DrawerContent>
    </Drawer>
  );
}

function ExpenseForm({ tripId, baseCurrency, localCurrency, members, meId, onClose }: Omit<Props, "open">) {
  const create = useCreateExpense(tripId);
  const [currency, setCurrency] = useState(() => readLastCurrency(tripId) ?? localCurrency ?? baseCurrency);
  const [amountText, setAmountText] = useState("");
  const [rateText, setRateText] = useState("1");
  const [rateInfo, setRateInfo] = useState<ExchangeRate | null | "loading">(null);
  const [payerId, setPayerId] = useState<number | undefined>(meId ?? members[0]?.id);
  const [participants, setParticipants] = useState<Set<number>>(() => new Set(members.map((m) => m.id)));
  const isBase = currency === baseCurrency;

  // 통화를 바꾸면 지금 환율을 불러와 채운다. 지원하지 않는 통화면 비워 두고 직접 입력하게 한다
  useEffect(() => {
    if (isBase) return; // 기준 통화는 환율 1 (아래 rate 계산에서 처리)
    let cancelled = false;
    // 외부(서버 환율)와 맞추는 effect라 "불러오는 중" 표시를 여기서 켠다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRateInfo("loading");
    fetchExchangeRate(currency, baseCurrency)
      .then((r) => {
        if (cancelled) return;
        setRateInfo(r);
        setRateText(r ? String(r.rate) : "");
      })
      .catch(() => !cancelled && (setRateInfo(null), setRateText("")));
    return () => {
      cancelled = true;
    };
  }, [currency, baseCurrency, isBase]);

  const amount = parseMoney(amountText, currency);
  const rate = isBase ? 1 : Number(rateText);
  const rateValid = Number.isFinite(rate) && rate > 0;
  // 최소 단위끼리 바꿀 때는 두 통화의 소수 자릿수 차이를 맞춘다 (KRW 0자리 → HKD 2자리면 ×100)
  const perPerson =
    amount && rateValid && participants.size > 0
      ? Math.round((amount * rate * 10 ** (currencyDigits(baseCurrency) - currencyDigits(currency))) / participants.size)
      : null;

  function toggle(id: number) {
    setParticipants((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = ((new FormData(e.currentTarget).get("title") as string) ?? "").trim();
    if (!amount) return toast.error("금액을 확인해 주세요");
    if (!rateValid) return toast.error("환율을 입력해 주세요");
    if (participants.size === 0) return toast.error("나눌 사람을 한 명 이상 골라 주세요");
    if (!payerId) return toast.error("낸 사람을 골라 주세요");
    try {
      await create.mutateAsync({ title, amount, currency, rateToBase: rate, payerId, participantIds: [...participants] });
      try {
        localStorage.setItem(lastCurrencyKey(tripId), currency);
      } catch {
        // 저장이 안 되는 브라우저(사생활 보호 모드 등)면 기억하지 않는다
      }
      toast.success(`${title} · ${formatMoney(amount, currency)} 기록했어요`);
      onClose();
    } catch (err) {
      if (isNetworkError(err)) {
        // 인터넷이 끊겼으면 버리지 않고 모아 두었다가 연결되면 보낸다
        enqueueExpense(tripId, { title, amount, currency, rateToBase: rate, payerId, participantIds: [...participants] });
        toast(`${title} · ${formatMoney(amount, currency)} 저장해 뒀어요. 인터넷이 연결되면 자동으로 보낼게요`);
        onClose();
        return;
      }
      toast.error("기록하지 못했어요");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md min-w-0 flex-col overflow-x-hidden">
      <DrawerHeader className="px-5 pt-5 pb-6">
        <DrawerTitle>지출 기록</DrawerTitle>
      </DrawerHeader>

      <div className="flex min-w-0 flex-col gap-5 px-5 pb-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="expense-title">어디에 썼나요</Label>
          <Input id="expense-title" name="title" required maxLength={200} placeholder="예) 저녁, 택시, 입장권" />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,8.5rem)] gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="expense-amount">금액</Label>
            <Input
              id="expense-amount"
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="0"
              aria-invalid={amountText !== "" && amount === null}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="expense-currency">통화</Label>
            <CurrencySelect id="expense-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full" />
          </div>
        </div>

        {!isBase ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="expense-rate">
              환율 <span className="font-normal text-muted-foreground">1 {currency} = ? {baseCurrency}</span>
            </Label>
            <Input
              id="expense-rate"
              inputMode="decimal"
              autoComplete="off"
              value={rateText}
              onChange={(e) => setRateText(e.target.value)}
              placeholder={rateInfo === "loading" ? "불러오는 중…" : "직접 입력"}
              aria-invalid={rateText !== "" && !rateValid}
            />
            <p className="text-xs text-muted-foreground">
              {rateInfo === "loading"
                ? "지금 환율을 불러오고 있어요"
                : rateInfo
                  ? `${rateInfo.date} 유럽중앙은행 기준 환율이에요. 카드·환전 환율과 다르면 고쳐 주세요`
                  : "이 통화는 자동 환율이 없어요. 직접 입력해 주세요"}
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="expense-payer">낸 사람</Label>
          <NativeSelect
            id="expense-payer"
            value={payerId ?? ""}
            onChange={(e) => setPayerId(Number(e.target.value))}
            className="w-full"
          >
            {members.map((m) => (
              <NativeSelectOption key={m.id} value={m.id}>
                {m.nickname}
                {m.id === meId ? " (나)" : ""}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">
            누구와 나눌까요 <span className="font-normal text-muted-foreground">똑같이 나눠요</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => {
              const on = participants.has(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(m.id)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm transition-colors",
                    on ? "border-primary bg-accent font-semibold text-primary" : "border-border text-muted-foreground",
                  )}
                >
                  <Avatar size="sm" className="size-7">
                    {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt="" /> : null}
                    <AvatarFallback>{m.nickname.slice(0, 1)}</AvatarFallback>
                  </Avatar>
                  {m.nickname}
                  {on ? <CheckIcon className="size-3.5" /> : null}
                </button>
              );
            })}
          </div>
          {perPerson !== null ? (
            <p className="text-sm text-muted-foreground">
              한 사람당 약 <span className="font-semibold text-foreground">{formatMoney(perPerson, baseCurrency)}</span>
            </p>
          ) : null}
        </fieldset>
      </div>

      <DrawerFooter className="px-5 pt-4">
        <Button type="submit" size="lg" className="w-full" disabled={create.isPending}>
          {create.isPending ? <Spinner /> : null}
          {create.isPending ? "기록하는 중…" : "기록하기"}
        </Button>
      </DrawerFooter>
    </form>
  );
}
