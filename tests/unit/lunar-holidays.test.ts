import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { getDateInfo } from "@/lib/datetime/lunar";

describe("农历、生肖、节气和节日", () => {
  it("返回中文农历日期", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-07-29T10:00:00+08:00", { setZone: true })
    );
    expect(info.lunarDate).toMatch(/^农历/);
    expect(info.lunarDate.length).toBeGreaterThan(4);
  });

  it("2026 年生肖为马", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-07-29T10:00:00+08:00", { setZone: true })
    );
    expect(info.zodiac).toBe("马年");
  });

  it("国际老虎日能被识别", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-07-29T10:00:00+08:00", { setZone: true })
    );
    expect(info.holidays).toContain("国际老虎日");
  });

  it("元旦能被识别", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-01-01T10:00:00+08:00", { setZone: true })
    );
    expect(info.holidays).toContain("元旦");
  });

  it("国庆节能被识别", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-10-01T10:00:00+08:00", { setZone: true })
    );
    expect(info.holidays).toContain("国庆节");
  });

  it("春节能被农历库识别", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-02-17T10:00:00+08:00", { setZone: true })
    );
    expect(info.holidays).toContain("春节");
  });

  it("返回星期文本", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-07-29T10:00:00+08:00", { setZone: true })
    );
    expect(info.weekday).toBe("星期三");
  });

  it("返回标准日期和时间", () => {
    const info = getDateInfo(
      DateTime.fromISO("2026-07-29T10:05:00+08:00", { setZone: true })
    );
    expect(info.isoDate).toBe("2026-07-29");
    expect(info.time).toBe("10:05");
  });
});
