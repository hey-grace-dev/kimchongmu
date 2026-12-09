import { describe, expect, it } from "vitest";
import type { Place } from "./api";
import { sortCandidates } from "./places";

const place = (id: number, voteCount: number, createdAt: string) => ({ id, voteCount, createdAt }) as Place;

describe("후보 정렬", () => {
  it("표가 많은 순, 같으면 먼저 올린 순. 원래 배열은 바꾸지 않는다", () => {
    const list = [place(1, 1, "2027-01-01T10:00"), place(2, 3, "2027-01-01T11:00"), place(3, 1, "2027-01-01T09:00")];
    expect(sortCandidates(list).map((p) => p.id)).toEqual([2, 3, 1]);
    expect(list.map((p) => p.id)).toEqual([1, 2, 3]);
  });
});
