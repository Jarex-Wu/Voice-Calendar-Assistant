import type { CalendarProvider, ListEventsInput } from "@/lib/calendar/calendar-provider";
import type {
  CalendarEventView,
  CreateEventPayload,
  UpdateEventPayload
} from "@/lib/domain/types";

export class MockCalendarProvider implements CalendarProvider {
  private events: CalendarEventView[] = [];
  private id = 0;

  constructor(private readonly shouldFail = false) {}

  private assertAvailable() {
    if (this.shouldFail) {
      throw new Error("日历服务暂时不可用");
    }
  }

  async listEvents(input: ListEventsInput): Promise<CalendarEventView[]> {
    this.assertAvailable();
    const start = new Date(input.startAt).getTime();
    const end = new Date(input.endAt).getTime();
    return this.events
      .filter((event) => {
        const overlaps =
          new Date(event.startAt).getTime() < end &&
          new Date(event.endAt).getTime() > start;
        const keywordMatches =
          !input.keywords?.length ||
          input.keywords.some((keyword) => event.title.includes(keyword));
        return overlaps && keywordMatches;
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .slice(0, input.limit ?? 100);
  }

  async getEvent(eventId: string): Promise<CalendarEventView | null> {
    this.assertAvailable();
    return this.events.find((event) => event.id === eventId) ?? null;
  }

  async createEvent(input: CreateEventPayload): Promise<CalendarEventView> {
    this.assertAvailable();
    const event: CalendarEventView = {
      id: `mock-${++this.id}`,
      title: input.title,
      description: input.description ?? null,
      startAt: new Date(input.startAt).toISOString(),
      endAt: new Date(input.endAt).toISOString(),
      timezone: input.timezone,
      isAllDay: input.isAllDay,
      reminderMinutes: input.reminderMinutes ?? null,
      recurrenceRule: input.recurrenceRule ?? null,
      status: "confirmed"
    };
    this.events.push(event);
    return event;
  }

  async updateEvent(
    eventId: string,
    changes: UpdateEventPayload
  ): Promise<CalendarEventView> {
    this.assertAvailable();
    const index = this.events.findIndex((event) => event.id === eventId);
    if (index < 0) {
      throw new Error("未找到要修改的事件");
    }
    const current = this.events[index];
    const updated: CalendarEventView = {
      ...current,
      title: changes.title ?? current.title,
      startAt: changes.startAt
        ? new Date(changes.startAt).toISOString()
        : current.startAt,
      endAt: changes.endAt ? new Date(changes.endAt).toISOString() : current.endAt,
      reminderMinutes: changes.reminderMinutes ?? current.reminderMinutes,
      recurrenceRule:
        changes.recurrenceRule === undefined
          ? current.recurrenceRule
          : changes.recurrenceRule
    };
    this.events[index] = updated;
    return updated;
  }

  async deleteEvent(eventId: string): Promise<void> {
    this.assertAvailable();
    const before = this.events.length;
    this.events = this.events.filter((event) => event.id !== eventId);
    if (this.events.length === before) {
      throw new Error("未找到要删除的事件");
    }
  }
}
