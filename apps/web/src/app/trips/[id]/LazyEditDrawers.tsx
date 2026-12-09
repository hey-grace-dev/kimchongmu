"use client";

import dynamic from "next/dynamic";
import { useOpenedOnce } from "@/lib/useOpenedOnce";

/**
 * 여행지·기간 바꾸기 서랍을 처음 열 때 불러온다.
 * 기간 서랍에 달력(react-day-picker·date-fns, 약 22KB)이 들어 있어서, 여행 화면 첫 로드에서 뺐다.
 */
const EditDatesDrawer = dynamic(() => import("./TripEditDrawers").then((m) => m.EditDatesDrawer), { ssr: false });
const EditDestinationDrawer = dynamic(() => import("./TripEditDrawers").then((m) => m.EditDestinationDrawer), { ssr: false });

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

export function LazyEditDatesDrawer(props: Props) {
  return useOpenedOnce(props.open) ? <EditDatesDrawer {...props} /> : null;
}

export function LazyEditDestinationDrawer(props: Props) {
  return useOpenedOnce(props.open) ? <EditDestinationDrawer {...props} /> : null;
}
