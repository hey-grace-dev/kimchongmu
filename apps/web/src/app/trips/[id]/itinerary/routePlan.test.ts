import { describe, expect, it } from "vitest";
import { pathLength, shorterOrder } from "./routePlan";

/** 위도 0 근처의 직선 위 점 (경도 0.01 ≈ 1.1km) */
const at = (name: string, lng: number) => ({ name, lat: 0, lng });

describe("동선: 최소 거리 순서", () => {
  it("처음과 끝은 그대로 두고 사이만 바꿔 가장 짧은 순서를 찾는다", () => {
    const stops = [at("숙소", 0), at("C", 0.03), at("A", 0.01), at("B", 0.02), at("공항", 0.04)];
    const best = shorterOrder(stops);
    expect(best.map((s) => s.name)).toEqual(["숙소", "A", "B", "C", "공항"]);
    expect(pathLength(best)).toBeLessThan(pathLength(stops));
  });

  it("3곳 이하는 바꿀 것이 없다", () => {
    const stops = [at("a", 0), at("c", 0.02), at("b", 0.01)];
    expect(shorterOrder(stops)).toBe(stops);
  });

  it("사이가 8곳 이상이면 근사(가까운 곳부터 + 2-opt)로도 직선 위에서는 정답을 찾는다", () => {
    const names = "ABCDEFGHI".split("");
    const shuffled = [5, 2, 8, 1, 7, 3, 6, 4, 9].map((i) => at(names[i - 1], i * 0.01));
    const stops = [at("숙소", 0), ...shuffled, at("공항", 0.1)];
    expect(shorterOrder(stops).map((s) => s.name).join("")).toBe(`숙소${names.join("")}공항`);
  });
});
