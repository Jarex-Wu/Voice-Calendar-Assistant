import { describe, expect, it } from "vitest";
import { CalendarService } from "@/lib/calendar/calendar-service";
import { MockCalendarProvider } from "@/lib/calendar/mock-calendar-provider";

const EVENT = {
  title: "产品讨论",
  startAt: "2026-07-30T15:00:00+08:00",
  endAt: "2026-07-30T16:00:00+08:00",
  timezone: "Asia/Shanghai",
  isAllDay: false,
  reminderMinutes: 30,
  originalUserText: "明天下午三点安排产品讨论"
};

describe("Calendar Provider 契约", () => {
  it("可以创建并查询事件", async () => {
    const service = new CalendarService(new MockCalendarProvider());
    const created = await service.createEvent(EVENT);
    const events = await service.listEvents({
      startAt: "2026-07-30T00:00:00+08:00",
      endAt: "2026-07-31T00:00:00+08:00"
    });
    expect(events).toHaveLength(1);
    expect(events[0].id).toBe(created.id);
  });

  it("可以修改事件", async () => {
    const service = new CalendarService(new MockCalendarProvider());
    const created = await service.createEvent(EVENT);
    const updated = await service.updateEvent({
      eventId: created.id,
      title: "项目讨论",
      originalUserText: "标题改成项目讨论"
    });
    expect(updated.title).toBe("项目讨论");
  });

  it("可以删除事件", async () => {
    const service = new CalendarService(new MockCalendarProvider());
    const created = await service.createEvent(EVENT);
    await service.executePending({
      actionType: "delete_event",
      data: {
        eventId: created.id,
        deleteSeries: false,
        originalUserText: "删除产品讨论"
      }
    });
    expect(await service.getEvent(created.id)).toBeNull();
  });

  it("Provider 失败会真实抛出错误", async () => {
    const service = new CalendarService(new MockCalendarProvider(true));
    await expect(service.createEvent(EVENT)).rejects.toThrow("日历服务暂时不可用");
  });

  it("结束时间早于开始时间会被 Zod 拒绝", async () => {
    const service = new CalendarService(new MockCalendarProvider());
    await expect(
      service.createEvent({
        ...EVENT,
        endAt: "2026-07-30T14:00:00+08:00"
      })
    ).rejects.toThrow();
  });
});
