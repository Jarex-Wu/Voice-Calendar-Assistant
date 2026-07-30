import type {
  CalendarEventView,
  CreateEventPayload,
  UpdateEventPayload
} from "@/lib/domain/types";

export type ListEventsInput = {
  startAt: string;
  endAt: string;
  keywords?: string[];
  limit?: number;
};

export interface CalendarProvider {
  listEvents(input: ListEventsInput): Promise<CalendarEventView[]>;
  getEvent(eventId: string): Promise<CalendarEventView | null>;
  createEvent(input: CreateEventPayload): Promise<CalendarEventView>;
  updateEvent(eventId: string, changes: UpdateEventPayload): Promise<CalendarEventView>;
  deleteEvent(eventId: string): Promise<void>;
}
