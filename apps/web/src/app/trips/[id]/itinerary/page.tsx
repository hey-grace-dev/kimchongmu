import type { Metadata } from "next";
import { ItineraryView } from "./ItineraryView";

export const metadata: Metadata = { title: "일정" };

export default function ItineraryPage() {
  return <ItineraryView />;
}
