import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import {
  detectIntent,
  extractCreateTitle,
  extractRecurrenceRule,
  extractReminderMinutes,
  extractTargetKeyword,
  extractWeatherCity,
  extractWeatherForecastDays,
  parseIntent
} from "@/lib/assistant/intent-parser";

const NOW = DateTime.fromISO("2026-07-29T10:00:00+08:00", { setZone: true });

describe("中文意图解析", () => {
  it.each([
    ["今天几号", "get_current_date"],
    ["今天农历是多少", "get_lunar_date"],
    ["今天是什么节日", "get_holiday_info"],
    ["今天会下雨吗", "get_weather"],
    ["我在哪个城市", "get_location"],
    ["给我今天的简报", "get_daily_briefing"],
    ["明天有什么安排", "list_events"],
    ["明天下午三点提醒我交作业", "create_event"],
    ["把产品讨论改到四点", "update_event"],
    ["删除明天的会议", "delete_event"],
    ["确认", "confirm_action"],
    ["取消", "cancel_action"],
    ["随便聊聊", "unknown"]
  ])("%s 识别为 %s", (text, intent) => {
    expect(detectIntent(text)).toBe(intent);
  });

  it("提取创建标题并移除日期时间", () => {
    expect(extractCreateTitle("明天下午三点提醒我交课程作业")).toBe(
      "交课程作业"
    );
  });

  it("默认提醒为提前 30 分钟", () => {
    expect(extractReminderMinutes("明天下午三点提醒我交作业")).toBe(30);
  });

  it("提前半小时解析为 30 分钟", () => {
    expect(extractReminderMinutes("提前半小时提醒")).toBe(30);
  });

  it("提前两小时解析为 120 分钟", () => {
    expect(extractReminderMinutes("提前两小时提醒")).toBe(120);
  });

  it("每周一生成简单重复规则", () => {
    expect(extractRecurrenceRule("每周一上午九点开晨会")).toBe(
      "FREQ=WEEKLY;BYDAY=MO"
    );
  });

  it("每月一号生成简单重复规则", () => {
    expect(extractRecurrenceRule("每月1号提醒我交房租")).toBe(
      "FREQ=MONTHLY;BYMONTHDAY=1"
    );
  });

  it("缺少具体时间时列出 time", () => {
    const parsed = parseIntent("明天下午提醒我开会", NOW);
    expect(parsed.missingFields).toContain("time");
  });

  it("缺少日期时列出 date", () => {
    const parsed = parseIntent("下午三点提醒我开会", NOW);
    expect(parsed.missingFields).toContain("date");
  });

  it("完整创建意图要求确认", () => {
    const parsed = parseIntent("明天下午三点提醒我交作业", NOW);
    expect(parsed.missingFields).toEqual([]);
    expect(parsed.requiresConfirmation).toBe(true);
  });

  it("修改命令能提取目标关键词", () => {
    expect(extractTargetKeyword("把明天下午的产品讨论改到四点")).toBe(
      "产品讨论"
    );
  });

  it("删除命令能提取会议关键词", () => {
    expect(extractTargetKeyword("删除明天的项目会议")).toBe("项目会议");
  });

  it.each([
    ["我想知道杭州的天气", "杭州"],
    ["北京明天天气怎么样", "北京"],
    ["我明天去杭州市，天气怎么样", "杭州市"],
    ["帮我查一下广州会不会下雨", "广州"],
    ["深圳市温度怎么样", "深圳市"],
    ["杭州未来一周天气", "杭州"]
  ])("从“%s”提取天气城市 %s", (text, expected) => {
    expect(extractWeatherCity(text)).toBe(expected);
  });

  it("当前天气查询不会把今天误认为城市", () => {
    expect(extractWeatherCity("今天天气怎么样")).toBeUndefined();
  });

  it.each([
    ["杭州未来三天天气", 3],
    ["北京未来一周天气", 7],
    ["上海接下来5天天气", 5]
  ])("从“%s”提取连续预报天数 %s", (text, expected) => {
    expect(extractWeatherForecastDays(text)).toBe(expected);
  });
});
