import { config } from "@/lib/config";
import { CalendarService } from "@/lib/calendar/calendar-service";
import { LocalCalendarProvider } from "@/lib/calendar/local-calendar-provider";
import { MockCalendarProvider } from "@/lib/calendar/mock-calendar-provider";

const provider =
  config.CALENDAR_PROVIDER === "mock"
    ? new MockCalendarProvider()
    : new LocalCalendarProvider();

export const calendarService = new CalendarService(provider);
