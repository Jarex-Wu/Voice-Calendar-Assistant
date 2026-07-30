import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { calendarService } from "@/lib/calendar";
import { config } from "@/lib/config";
import { eventQuerySchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = eventQuerySchema.parse({
      startAt: url.searchParams.get("startAt") ?? undefined,
      endAt: url.searchParams.get("endAt") ?? undefined,
      keywords: url.searchParams.get("keywords") ?? undefined
    });
    const now = DateTime.now().setZone(config.DEFAULT_TIMEZONE);
    const events = await calendarService.listEvents({
      startAt: query.startAt ?? now.startOf("day").toISO() ?? "",
      endAt: query.endAt ?? now.plus({ days: 14 }).endOf("day").toISO() ?? "",
      keywords: query.keywords ? [query.keywords] : undefined,
      limit: 50
    });
    return NextResponse.json({ events });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "查询参数不正确" }, { status: 400 });
    }
    return NextResponse.json({ error: "暂时无法读取日程" }, { status: 500 });
  }
}
