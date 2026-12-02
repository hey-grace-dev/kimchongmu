"use client";

import { useMemo, type ComponentProps } from "react";
import { currencyOptions } from "@/lib/money";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";

/**
 * 통화 고르기: "자주 쓰는 통화" 묶음 + "모든 통화"(전 세계 160여 개, 한국어 가나다순).
 * 휴대폰 기본 선택 창(native select)이라 목록이 길어도 손가락으로 넘기기 쉽다.
 */
export function CurrencySelect(props: Omit<ComponentProps<typeof NativeSelect>, "children">) {
  const { popular, others } = useMemo(() => currencyOptions(), []);
  return (
    <NativeSelect {...props}>
      <NativeSelectOptGroup label="자주 쓰는 통화">
        {popular.map((c) => (
          <NativeSelectOption key={c.code} value={c.code}>
            {c.label}
          </NativeSelectOption>
        ))}
      </NativeSelectOptGroup>
      <NativeSelectOptGroup label="모든 통화">
        {others.map((c) => (
          <NativeSelectOption key={c.code} value={c.code}>
            {c.label}
          </NativeSelectOption>
        ))}
      </NativeSelectOptGroup>
    </NativeSelect>
  );
}
