"use client";

import { createContext, useContext } from "react";
import type { Trip } from "@/lib/api";

/** 여행 화면의 탭들이 함께 쓰는 여행 정보. TripShell이 불러와서 넣어 준다. */
const TripContext = createContext<Trip | null>(null);

export const TripProvider = TripContext.Provider;

export function useCurrentTrip(): Trip {
  const trip = useContext(TripContext);
  if (!trip) throw new Error("useCurrentTrip은 TripShell 안에서만 쓸 수 있어요");
  return trip;
}
