"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPinIcon, SearchIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, fetchGeoEnabled, geoAutocomplete, geoPlace, type GeoPlace, type GeoSuggestion } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

/** 검색 기능이 켜져 있는지 (서버에 Google 키가 있는지). 앱을 쓰는 동안 거의 바뀌지 않아 한 번만 묻는다 */
export function useGeoEnabled(): boolean {
  const { data } = useQuery({ queryKey: ["geo-enabled"], queryFn: fetchGeoEnabled, staleTime: Infinity, retry: false });
  return data === true;
}

/** 검색 세션 id. 입력하는 동안의 추천과 마지막 선택을 한 세션으로 묶으면 Google이 추천 요금을 받지 않는다 */
const newSession = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

type Props = {
  id?: string;
  kind: "city" | "place";
  placeholder: string;
  /** 이 근처 결과를 먼저 (여행 목적지 좌표) */
  bias?: { lat: number; lng: number };
  /** 입력 글자가 바뀔 때 (고르지 않고 직접 쓰는 경우를 위해) */
  onTextChange?: (text: string) => void;
  onPick: (place: GeoPlace) => void;
  defaultValue?: string;
  /** 보이는 라벨이 없을 때 읽어 줄 이름 */
  ariaLabel?: string;
};

/**
 * 장소·도시 검색 칸. 입력하는 동안 추천 목록을 보여주고, 고르면 상세(주소·좌표·나라 통화)를 불러온다.
 * - 0.3초 동안 입력이 멈췄을 때만 묻는다(글자마다 묻지 않게: 무료 한도와 휴대폰 데이터를 아끼려고)
 * - 늦게 도착한 예전 검색 결과가 최신 결과를 덮지 않도록, 마지막 요청의 결과만 쓴다
 */
export function PlaceSearch({ id, kind, placeholder, bias, onTextChange, onPick, defaultValue, ariaLabel }: Props) {
  const [text, setText] = useState(defaultValue ?? "");
  const [suggestions, setSuggestions] = useState<GeoSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const session = useRef(newSession());
  const latest = useRef(0);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2 || !open) return;
    const ticket = ++latest.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const list = await geoAutocomplete(q, session.current, kind, bias);
        if (ticket === latest.current) setSuggestions(list);
      } catch {
        if (ticket === latest.current) setSuggestions([]);
      } finally {
        if (ticket === latest.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [text, kind, bias, open]);

  async function pick(s: GeoSuggestion) {
    setOpen(false);
    setText(s.main);
    setLoading(true);
    try {
      onPick(await geoPlace(s.placeId, session.current));
    } catch (e) {
      // 이름은 칸에 남겨 두어 그대로 직접 입력으로 이어갈 수 있다. 429 = 오늘 구글 호출 상한
      toast.error(
        e instanceof ApiError && e.status === 429
          ? "오늘은 장소 검색을 많이 써서 쉬고 있어요. 이름을 직접 적어 주세요"
          : "장소 정보를 불러오지 못했어요",
      );
    } finally {
      setLoading(false);
      session.current = newSession(); // 하나 골랐으면 다음 검색은 새 세션
    }
  }

  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id={id}
        value={text}
        autoComplete="off"
        aria-label={ariaLabel}
        enterKeyHint="search"
        maxLength={100}
        role="combobox"
        aria-expanded={open && suggestions.length > 0}
        aria-autocomplete="list"
        placeholder={placeholder}
        className="pl-9"
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          if (e.target.value.trim().length < 2) setSuggestions([]);
          onTextChange?.(e.target.value);
        }}
        onFocus={() => setOpen(true)}
        // 엔터로 바로 검색하면(바깥 form 제출) 추천 목록은 닫는다
        onKeyDown={(e) => e.key === "Enter" && setOpen(false)}
        // 목록을 누르는 동안 칸이 포커스를 잃어 목록이 먼저 닫히지 않게 조금 늦게 닫는다
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {loading ? <Spinner className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground" /> : null}
      {open && suggestions.length > 0 ? (
        <ul role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-md border border-border bg-popover shadow-md">
          {suggestions.map((s) => (
            <li key={s.placeId} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void pick(s)}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left hover:bg-muted"
              >
                <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{s.main}</span>
                  {s.secondary ? <span className="block truncate text-xs text-muted-foreground">{s.secondary}</span> : null}
                </span>
              </button>
            </li>
          ))}
          <li className="px-3 py-1.5 text-right text-[10px] text-muted-foreground">Google 제공</li>
        </ul>
      ) : null}
    </div>
  );
}
