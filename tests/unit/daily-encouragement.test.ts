import { describe, expect, it } from "vitest";
import { getDailyEncouragement } from "@/lib/encouragement/daily-encouragement";

describe("每日祝福小笺", () => {
  it("同一天返回稳定的祝福", () => {
    const input = {
      isoDate: "2026-07-29",
      eventCount: 0,
      precipitationProbability: 10
    };
    expect(getDailyEncouragement(input)).toEqual(
      getDailyEncouragement(input)
    );
  });

  it("有日程时给出聚焦当前任务的鼓励", () => {
    const result = getDailyEncouragement({
      isoDate: "2026-07-29",
      eventCount: 2,
      precipitationProbability: 80
    });
    expect(result.context).toContain("2 项安排");
    expect(result.context).toContain("眼前这一件");
  });

  it("没有日程但可能下雨时提醒带好雨具", () => {
    const result = getDailyEncouragement({
      isoDate: "2026-07-30",
      eventCount: 0,
      precipitationProbability: 70
    });
    expect(result.context).toContain("雨具");
  });
});
