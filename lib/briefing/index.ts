import { DailyBriefingService } from "@/lib/briefing/daily-briefing-service";
import { calendarService } from "@/lib/calendar";
import { SystemClock } from "@/lib/datetime/clock";
import { weatherService } from "@/lib/weather";

export const dailyBriefingService = new DailyBriefingService(
  calendarService,
  weatherService,
  new SystemClock()
);
