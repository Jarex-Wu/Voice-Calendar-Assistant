import { DateTime } from "luxon";
import type { CalendarProvider, ListEventsInput } from "@/lib/calendar/calendar-provider";
import type {
  CalendarEventView,
  CreateEventPayload,
  PendingPayload,
  UpdateEventPayload
} from "@/lib/domain/types";
import {
  createEventPayloadSchema,
  deleteEventPayloadSchema,
  updateEventPayloadSchema
} from "@/lib/validation/schemas";

export class CalendarService {
  constructor(private readonly provider: CalendarProvider) {}

  listEvents(input: ListEventsInput): Promise<CalendarEventView[]> {
    return this.provider.listEvents(input);
  }

  listDay(date: DateTime): Promise<CalendarEventView[]> {
    return this.provider.listEvents({
      startAt: date.startOf("day").toISO() ?? "",
      endAt: date.plus({ days: 1 }).startOf("day").toISO() ?? ""
    });
  }

  getEvent(eventId: string): Promise<CalendarEventView | null> {
    return this.provider.getEvent(eventId);
  }

  async createEvent(input: CreateEventPayload): Promise<CalendarEventView> {
    return this.provider.createEvent(createEventPayloadSchema.parse(input));
  }

  async updateEvent(input: UpdateEventPayload): Promise<CalendarEventView> {
    const parsed = updateEventPayloadSchema.parse(input);
    return this.provider.updateEvent(parsed.eventId, parsed);
  }

  async executePending(payload: PendingPayload): Promise<CalendarEventView | null> {
    if (payload.actionType === "create_event") {
      return this.createEvent(payload.data);
    }
    if (payload.actionType === "update_event") {
      return this.updateEvent(payload.data);
    }
    const input = deleteEventPayloadSchema.parse(payload.data);
    await this.provider.deleteEvent(input.eventId);
    return null;
  }
}
