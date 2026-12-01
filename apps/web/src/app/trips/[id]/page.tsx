import type { Metadata } from "next";
import { TripHome } from "./TripHome";

export const metadata: Metadata = { title: "여행" };

export default function TripPage() {
  return <TripHome />;
}
