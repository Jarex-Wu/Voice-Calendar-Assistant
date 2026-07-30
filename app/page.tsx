import { DateTime } from "luxon";
import { CalendarDashboard } from "@/components/calendar-dashboard";
import { dailyBriefingService } from "@/lib/briefing";
import { calendarService } from "@/lib/calendar";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const now = DateTime.now().setZone(config.DEFAULT_TIMEZONE);
  const [briefing, events] = await Promise.all([
    dailyBriefingService.getToday(),
    calendarService.listEvents({
      startAt: now.startOf("day").toISO() ?? "",
      endAt: now.plus({ days: 14 }).endOf("day").toISO() ?? "",
      limit: 50
    })
  ]);
  return (
    <CalendarDashboard initialBriefing={briefing} initialEvents={events} />
  );
}
