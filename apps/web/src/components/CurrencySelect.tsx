"use client";

import { useMemo, useSyncExternalStore, type ComponentProps } from "react";
import { currencyOptions, POPULAR_CURRENCIES } from "@/lib/money";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";

const noop = () => () => {};

/**
 * 통화 고르기: "자주 쓰는 통화" 묶음 + "모든 통화"(전 세계 160여 개, 한국어 가나다순).
 * 휴대폰 기본 선택 창(native select)이라 목록이 길어도 손가락으로 넘기기 쉽다.
 *
 * 통화 목록·이름은 실행 환경의 국제화 데이터(ICU)에서 가져오는데, 서버(Node)와 브라우저의 데이터 버전이 달라
 * 목록이 조금씩 다르다(예: 시에라리온 SLL/SLE). 서버 화면과 브라우저 화면이 다르면 React가 오류를 낸다(hydration).
 * 그래서 서버와 첫 화면에는 자주 쓰는 통화의 코드만 그리고, 브라우저에서 바로 전체 목록으로 바꾼다.
 */
export function CurrencySelect(props: Omit<ComponentProps<typeof NativeSelect>, "children">) {
  // 서버·첫 화면에서는 false, 브라우저에서 다시 그릴 때 true
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  const options = useMemo(() => (inBrowser ? currencyOptions() : null), [inBrowser]);

  if (!options) {
    const selected = String(props.value ?? props.defaultValue ?? "");
    const codes = selected && !POPULAR_CURRENCIES.includes(selected) ? [...POPULAR_CURRENCIES, selected] : POPULAR_CURRENCIES;
    return (
      <NativeSelect {...props}>
        {codes.map((code) => (
          <NativeSelectOption key={code} value={code}>
            {code}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    );
  }

  return (
    <NativeSelect {...props}>
      <NativeSelectOptGroup label="자주 쓰는 통화">
        {options.popular.map((c) => (
          <NativeSelectOption key={c.code} value={c.code}>
            {c.label}
          </NativeSelectOption>
        ))}
      </NativeSelectOptGroup>
      <NativeSelectOptGroup label="모든 통화">
        {options.others.map((c) => (
          <NativeSelectOption key={c.code} value={c.code}>
            {c.label}
          </NativeSelectOption>
        ))}
      </NativeSelectOptGroup>
    </NativeSelect>
  );
}
