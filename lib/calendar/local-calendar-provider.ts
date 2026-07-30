import type { CalendarEvent } from "@/generated/prisma/client";
import type { CalendarProvider, ListEventsInput } from "@/lib/calendar/calendar-provider";
import { prisma } from "@/lib/db";
import type {
  CalendarEventView,
  CreateEventPayload,
  UpdateEventPayload
} from "@/lib/domain/types";

function toView(event: CalendarEvent): CalendarEventView {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    startAt: event.startAt.toISOString(),
    endAt: event.endAt.toISOString(),
    timezone: event.timezone,
    isAllDay: event.isAllDay,
    reminderMinutes: event.reminderMinutes,
    recurrenceRule: event.recurrenceRule,
    status: event.status
  };
}

export class LocalCalendarProvider implements CalendarProvider {
  async listEvents(input: ListEventsInput): Promise<CalendarEventView[]> {
    const keywordFilters = input.keywords
      ?.filter(Boolean)
      .map((keyword) => ({ title: { contains: keyword } }));

    const events = await prisma.calendarEvent.findMany({
      where: {
        status: "confirmed",
        startAt: { lt: new Date(input.endAt) },
        endAt: { gt: new Date(input.startAt) },
        ...(keywordFilters?.length ? { OR: keywordFilters } : {})
      },
      orderBy: { startAt: "asc" },
      take: input.limit ?? 100
    });
    return events.map(toView);
  }

  async getEvent(eventId: string): Promise<CalendarEventView | null> {
    const event = await prisma.calendarEvent.findUnique({ where: { id: eventId } });
    return event ? toView(event) : null;
  }

  async createEvent(input: CreateEventPayload): Promise<CalendarEventView> {
    const event = await prisma.calendarEvent.create({
      data: {
        title: input.title,
        description: input.description,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        timezone: input.timezone,
        isAllDay: input.isAllDay,
        reminderMinutes: input.reminderMinutes,
        recurrenceRule: input.recurrenceRule,
        originalUserText: input.originalUserText
      }
    });
    return toView(event);
  }

  async updateEvent(
    eventId: string,
    changes: UpdateEventPayload
  ): Promise<CalendarEventView> {
    const event = await prisma.calendarEvent.update({
      where: { id: eventId },
      data: {
        title: changes.title,
        startAt: changes.startAt ? new Date(changes.startAt) : undefined,
        endAt: changes.endAt ? new Date(changes.endAt) : undefined,
        reminderMinutes: changes.reminderMinutes,
        recurrenceRule: changes.recurrenceRule
      }
    });
    return toView(event);
  }

  async deleteEvent(eventId: string): Promise<void> {
    await prisma.calendarEvent.delete({ where: { id: eventId } });
  }
}
