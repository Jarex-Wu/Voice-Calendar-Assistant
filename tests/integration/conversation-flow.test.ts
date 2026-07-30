import { beforeEach, describe, expect, it } from "vitest";
import { ConversationManager } from "@/lib/assistant/conversation-manager";
import { DailyBriefingService } from "@/lib/briefing/daily-briefing-service";
import { CalendarService } from "@/lib/calendar/calendar-service";
import { MockCalendarProvider } from "@/lib/calendar/mock-calendar-provider";
import { FixedClock } from "@/lib/datetime/clock";
import { prisma } from "@/lib/db";
import { MockWeatherProvider } from "@/lib/weather/mock-weather-provider";
import { WeatherService } from "@/lib/weather/weather-service";

const clock = new FixedClock("2026-07-29T10:00:00+08:00");

function createTestManager(failCalendar = false) {
  const provider = new MockCalendarProvider(failCalendar);
  const calendar = new CalendarService(provider);
  const weather = new WeatherService(new MockWeatherProvider());
  const briefing = new DailyBriefingService(calendar, weather, clock);
  return {
    manager: new ConversationManager(calendar, weather, briefing, clock),
    calendar,
    provider
  };
}

async function tomorrowEvents(calendar: CalendarService) {
  return calendar.listEvents({
    startAt: "2026-07-30T00:00:00+08:00",
    endAt: "2026-07-31T00:00:00+08:00"
  });
}

describe("文字对话到本地日历的完整流程", () => {
  beforeEach(async () => {
    await prisma.pendingAction.deleteMany();
    await prisma.conversationSession.deleteMany();
  });

  it("创建事件先生成 PendingAction，不直接写入", async () => {
    const { manager, calendar } = createTestManager();
    const response = await manager.handle("明天下午三点提醒我交作业");
    expect(response.state).toBe("awaiting_confirmation");
    expect(response.pendingAction?.actionType).toBe("create_event");
    expect(await tomorrowEvents(calendar)).toHaveLength(0);
  });

  it("确认后才真正创建事件", async () => {
    const { manager, calendar } = createTestManager();
    const pending = await manager.handle("明天下午三点提醒我交作业");
    const confirmed = await manager.handle("确认", pending.sessionId);
    expect(confirmed.didMutate).toBe(true);
    expect((await tomorrowEvents(calendar))[0].title).toBe("交作业");
  });

  it("取消操作不会创建事件", async () => {
    const { manager, calendar } = createTestManager();
    const pending = await manager.handle("明天下午三点提醒我交作业");
    const cancelled = await manager.handle("取消", pending.sessionId);
    expect(cancelled.reply).toContain("已经取消");
    expect(await tomorrowEvents(calendar)).toHaveLength(0);
  });

  it("缺少具体时间时主动追问", async () => {
    const { manager } = createTestManager();
    const response = await manager.handle("明天下午提醒我开会");
    expect(response.state).toBe("collecting_information");
    expect(response.reply).toContain("具体几点");
    expect(response.pendingAction).toBeUndefined();
  });

  it("追问后补充三点可以生成待确认操作", async () => {
    const { manager } = createTestManager();
    const first = await manager.handle("明天下午提醒我开会");
    const second = await manager.handle("三点", first.sessionId);
    expect(second.state).toBe("awaiting_confirmation");
    expect(second.reply).toContain("15:00");
  });

  it("可以修改待确认事件的时间", async () => {
    const { manager, calendar } = createTestManager();
    const first = await manager.handle("明天下午三点提醒我交作业");
    const changed = await manager.handle("改到四点", first.sessionId);
    expect(changed.reply).toContain("16:00");
    await manager.handle("确认", first.sessionId);
    expect((await tomorrowEvents(calendar))[0].startAt).toContain("08:00:00.000Z");
  });

  it("重复点击确认不会重复创建", async () => {
    const { manager, calendar } = createTestManager();
    const first = await manager.handle("明天下午三点提醒我交作业");
    await manager.handle("确认", first.sessionId);
    const repeated = await manager.handle("确认", first.sessionId);
    expect(repeated.reply).toContain("已经执行过");
    expect(await tomorrowEvents(calendar)).toHaveLength(1);
  });

  it("查询操作不需要确认", async () => {
    const { manager, calendar } = createTestManager();
    await calendar.createEvent({
      title: "产品讨论",
      startAt: "2026-07-30T15:00:00+08:00",
      endAt: "2026-07-30T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      isAllDay: false,
      originalUserText: "测试"
    });
    const response = await manager.handle("明天有什么安排");
    expect(response.state).toBe("completed");
    expect(response.reply).toContain("产品讨论");
    expect(response.pendingAction).toBeUndefined();
  });

  it("修改事件必须确认后才写入", async () => {
    const { manager, calendar } = createTestManager();
    const event = await calendar.createEvent({
      title: "产品讨论",
      startAt: "2026-07-30T15:00:00+08:00",
      endAt: "2026-07-30T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      isAllDay: false,
      originalUserText: "测试"
    });
    const pending = await manager.handle("把明天下午的产品讨论改到四点");
    expect(pending.state).toBe("awaiting_confirmation");
    expect((await calendar.getEvent(event.id))?.startAt).toContain("07:00:00.000Z");
    await manager.handle("确认", pending.sessionId);
    expect((await calendar.getEvent(event.id))?.startAt).toContain("08:00:00.000Z");
  });

  it("删除事件必须确认后才执行", async () => {
    const { manager, calendar } = createTestManager();
    const event = await calendar.createEvent({
      title: "项目会议",
      startAt: "2026-07-30T15:00:00+08:00",
      endAt: "2026-07-30T16:00:00+08:00",
      timezone: "Asia/Shanghai",
      isAllDay: false,
      originalUserText: "测试"
    });
    const pending = await manager.handle("删除明天的项目会议");
    expect(await calendar.getEvent(event.id)).not.toBeNull();
    await manager.handle("确认", pending.sessionId);
    expect(await calendar.getEvent(event.id)).toBeNull();
  });

  it("多个同名事件会要求用户选择", async () => {
    const { manager, calendar } = createTestManager();
    for (const hour of [15, 16]) {
      await calendar.createEvent({
        title: "项目会议",
        startAt: `2026-07-30T${hour}:00:00+08:00`,
        endAt: `2026-07-30T${hour + 1}:00:00+08:00`,
        timezone: "Asia/Shanghai",
        isAllDay: false,
        originalUserText: "测试"
      });
    }
    const response = await manager.handle("删除明天下午的项目会议");
    expect(response.state).toBe("collecting_information");
    expect(response.reply).toContain("找到多个日程");
  });

  it("选择多个候选中的第一个后生成删除确认", async () => {
    const { manager, calendar } = createTestManager();
    for (const hour of [15, 16]) {
      await calendar.createEvent({
        title: "项目会议",
        startAt: `2026-07-30T${hour}:00:00+08:00`,
        endAt: `2026-07-30T${hour + 1}:00:00+08:00`,
        timezone: "Asia/Shanghai",
        isAllDay: false,
        originalUserText: "测试"
      });
    }
    const candidates = await manager.handle("删除明天下午的项目会议");
    const selected = await manager.handle("第一个", candidates.sessionId);
    expect(selected.state).toBe("awaiting_confirmation");
    expect(selected.pendingAction?.actionType).toBe("delete_event");
  });

  it("重复事件删除范围不明确时追问", async () => {
    const { manager, calendar } = createTestManager();
    await calendar.createEvent({
      title: "晨会",
      startAt: "2026-07-30T09:00:00+08:00",
      endAt: "2026-07-30T10:00:00+08:00",
      timezone: "Asia/Shanghai",
      isAllDay: false,
      recurrenceRule: "FREQ=WEEKLY;BYDAY=TH",
      originalUserText: "测试"
    });
    const response = await manager.handle("删除明天的晨会");
    expect(response.state).toBe("collecting_information");
    expect(response.reply).toContain("重复系列");
  });

  it("Provider 失败时不声称成功", async () => {
    const { manager } = createTestManager(true);
    const pending = await manager.handle("明天下午三点提醒我交作业");
    const confirmed = await manager.handle("确认", pending.sessionId);
    expect(confirmed.state).toBe("failed");
    expect(confirmed.reply).toContain("没有写入成功");
    expect(confirmed.reply).not.toContain("已经创建");
  });

  it("每日简报是只读操作", async () => {
    const { manager } = createTestManager();
    const response = await manager.handle("给我今天的简报");
    expect(response.state).toBe("completed");
    expect(response.reply).toContain("今天是");
    expect(response.pendingAction).toBeUndefined();
  });

  it("位置查询会使用页面传入的城市且不写入日历", async () => {
    const { manager, calendar } = createTestManager();
    const response = await manager.handle("我在哪个城市", undefined, "杭州市");
    expect(response.state).toBe("completed");
    expect(response.reply).toContain("杭州市");
    expect(await tomorrowEvents(calendar)).toHaveLength(0);
  });

  it("尚未定位时提示用户主动授权或手动输入城市", async () => {
    const { manager } = createTestManager();
    const response = await manager.handle("我的城市是什么");
    expect(response.reply).toContain("还不知道");
    expect(response.reply).toContain("手动输入");
  });

  it("可以查询其他城市且不沿用当前城市", async () => {
    const { manager } = createTestManager();
    const response = await manager.handle(
      "我想知道杭州的天气",
      undefined,
      "上海市"
    );
    expect(response.state).toBe("completed");
    expect(response.reply).toContain("杭州");
    expect(response.reply).not.toContain("上海市今天");
    expect(response.reply).toContain("不会更改首页当前城市");
  });

  it("可以查询其他城市的未来天气", async () => {
    const { manager } = createTestManager();
    const response = await manager.handle(
      "北京明天天气怎么样",
      undefined,
      "上海市"
    );
    expect(response.reply).toContain("北京明天");
    expect(response.reply).toContain("最高");
    expect(response.reply).toContain("最低");
  });

  it("天气城市不明确时追问并接受下一句城市", async () => {
    const { manager } = createTestManager();
    const first = await manager.handle("我想知道哪里的天气");
    expect(first.state).toBe("collecting_information");
    expect(first.reply).toContain("哪个城市");
    const second = await manager.handle("杭州", first.sessionId, "上海市");
    expect(second.state).toBe("completed");
    expect(second.reply).toContain("杭州");
  });

  it("超过七天的天气查询明确说明范围", async () => {
    const { manager } = createTestManager();
    const response = await manager.handle("十天后杭州天气怎么样");
    expect(response.reply).toContain("7 天内");
  });

  it("可以查询其他城市未来一周的连续预报", async () => {
    const { manager } = createTestManager();
    const response = await manager.handle(
      "杭州未来一周天气怎么样",
      undefined,
      "上海市"
    );
    expect(response.reply).toContain("杭州未来7天");
    expect(response.reply).toContain("降雨");
    expect(response.reply).toContain("不会更改首页当前城市");
  });
});
