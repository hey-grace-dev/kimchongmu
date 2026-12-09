import { describe, expect, it } from "vitest";
import { redactUrl } from "./WebAnalytics";

describe("redactUrl: 방문 통계로 보내는 주소에서 여행 번호·초대 코드를 지운다", () => {
  it("여행 번호", () => {
    expect(redactUrl("https://a.app/trips/123/settlement")).toBe("https://a.app/trips/[id]/settlement");
    expect(redactUrl("https://a.app/trips/9")).toBe("https://a.app/trips/[id]");
  });

  it("초대 코드와 주소 뒤 값", () => {
    expect(redactUrl("https://a.app/invite/AbC123xy?from=kakao#top")).toBe("https://a.app/invite/[code]");
  });

  it("새 여행 만들기 같은 다른 화면은 그대로", () => {
    expect(redactUrl("https://a.app/trips/new")).toBe("https://a.app/trips/new");
    expect(redactUrl("https://a.app/privacy")).toBe("https://a.app/privacy");
  });
});
