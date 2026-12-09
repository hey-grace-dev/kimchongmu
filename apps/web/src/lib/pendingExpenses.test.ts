// @vitest-environment happy-dom
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createExpense = vi.fn();
vi.mock("@/lib/api", async (orig) => ({ ...(await orig<typeof import("@/lib/api")>()), createExpense }));
const { ApiError } = await import("@/lib/api");
const { enqueueExpense, flushPendingExpenses, isNetworkError } = await import("./pendingExpenses");

const input = { title: "편의점", amount: 3500, currency: "KRW", rateToBase: 1, payerId: 1, participantIds: [1] };
const pending = () => JSON.parse(localStorage.getItem("kc-pending-expenses") ?? "[]");

describe("오프라인 지출 대기열", () => {
  beforeEach(() => {
    localStorage.clear();
    createExpense.mockReset();
  });

  it("연결 문제(TypeError)와 서버 거절(ApiError)을 구분한다", () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new ApiError(400, "bad"))).toBe(false);
  });

  it("연결되면 차례로 보내고 목록에서 뺀다", async () => {
    enqueueExpense(7, input);
    enqueueExpense(7, { ...input, title: "택시" });
    createExpense.mockResolvedValue({});
    expect(await flushPendingExpenses(new QueryClient())).toEqual([2, 0]);
    expect(createExpense.mock.calls.map((c) => c[1].title)).toEqual(["편의점", "택시"]);
    expect(pending()).toEqual([]);
  });

  it("아직 연결이 불안정하면 남겨 두고 멈춘다 (다음에 다시)", async () => {
    enqueueExpense(7, input);
    enqueueExpense(7, { ...input, title: "택시" });
    createExpense.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await flushPendingExpenses(new QueryClient())).toEqual([0, 0]);
    expect(pending()).toHaveLength(2);
    expect(createExpense).toHaveBeenCalledTimes(1);
  });

  it("서버가 거절한 것은 다시 보내도 같으니 버린다", async () => {
    enqueueExpense(7, input);
    createExpense.mockRejectedValueOnce(new ApiError(404, "not member"));
    expect(await flushPendingExpenses(new QueryClient())).toEqual([0, 1]);
    expect(pending()).toEqual([]);
  });
});
