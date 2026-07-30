import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import {
  getPeriodRange,
  resolveDateTime
} from "@/lib/datetime/resolver";

const NOW = DateTime.fromISO("2026-07-29T10:00:00+08:00", { setZone: true });

describe("中文日期时间解析", () => {
  it.each([
    ["今天下午三点", "2026-07-29", 15],
    ["明天上午十点", "2026-07-30", 10],
    ["后天晚上七点", "2026-07-31", 19],
    ["昨天上午九点", "2026-07-28", 9],
    ["前天下午四点", "2026-07-27", 16]
  ])("%s 能解析为正确日期和小时", (text, date, hour) => {
    const result = resolveDateTime(text, NOW);
    expect(result.start?.toISODate()).toBe(date);
    expect(result.start?.hour).toBe(hour);
    expect(result.hasDate).toBe(true);
    expect(result.hasTime).toBe(true);
  });

  it("下周一按 ISO 周规则解析", () => {
    const result = resolveDateTime("下周一上午九点开会", NOW);
    expect(result.start?.toISODate()).toBe("2026-08-03");
    expect(result.start?.weekday).toBe(1);
  });

  it("本周末返回周六到周日的范围", () => {
    const result = resolveDateTime("本周末有什么安排", NOW);
    expect(result.start?.toISODate()).toBe("2026-08-01");
    expect(result.end?.toISODate()).toBe("2026-08-02");
    expect(result.isRange).toBe(true);
  });

  it("两小时后按当前时刻计算", () => {
    const result = resolveDateTime("两小时后提醒我喝水", NOW);
    expect(result.start?.toISO()).toContain("2026-07-29T12:00:00");
    expect(result.end?.diff(result.start!, "minutes").minutes).toBe(15);
  });

  it("指定年月日可以解析", () => {
    const result = resolveDateTime("2026年8月15日下午三点", NOW);
    expect(result.start?.toISODate()).toBe("2026-08-15");
    expect(result.start?.hour).toBe(15);
  });

  it("不含年份的未来日期使用当前年份", () => {
    const result = resolveDateTime("8月15日上午九点", NOW);
    expect(result.start?.toISODate()).toBe("2026-08-15");
  });

  it("不含年份且已经过去的日期使用下一年", () => {
    const result = resolveDateTime("1月2日上午九点", NOW);
    expect(result.start?.toISODate()).toBe("2027-01-02");
  });

  it("下午三点解析为 15 点", () => {
    expect(resolveDateTime("明天下午三点", NOW).start?.hour).toBe(15);
  });

  it("晚上七点解析为 19 点", () => {
    expect(resolveDateTime("明天晚上七点", NOW).start?.hour).toBe(19);
  });

  it("上午十点解析为 10 点", () => {
    expect(resolveDateTime("明天上午十点", NOW).start?.hour).toBe(10);
  });

  it("三点半解析出 30 分钟", () => {
    const result = resolveDateTime("明天下午三点半", NOW);
    expect(result.start?.hour).toBe(15);
    expect(result.start?.minute).toBe(30);
  });

  it("24 小时制时间可以解析", () => {
    const result = resolveDateTime("明天15:45开会", NOW);
    expect(result.start?.hour).toBe(15);
    expect(result.start?.minute).toBe(45);
  });

  it("只有下午时必须判定缺少具体时间", () => {
    const result = resolveDateTime("明天下午提醒我开会", NOW);
    expect(result.hasDate).toBe(true);
    expect(result.hasTime).toBe(false);
  });

  it("普通事件默认持续 60 分钟", () => {
    const result = resolveDateTime("明天下午三点安排产品讨论", NOW);
    expect(result.end?.diff(result.start!, "minutes").minutes).toBe(60);
  });

  it("提醒类事件默认持续 15 分钟", () => {
    const result = resolveDateTime("明天下午三点提醒我交作业", NOW);
    expect(result.end?.diff(result.start!, "minutes").minutes).toBe(15);
  });

  it.each([
    ["早上", 6, 9],
    ["上午", 9, 12],
    ["中午", 12, 14],
    ["下午", 14, 18],
    ["晚上", 18, 23]
  ])("%s 查询范围正确", (period, startHour, endHour) => {
    const range = getPeriodRange(period, NOW.startOf("day"));
    expect(range.start.hour).toBe(startHour);
    expect(range.end.hour).toBe(endHour);
  });
});
