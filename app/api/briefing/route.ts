import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { dailyBriefingService } from "@/lib/briefing";
import { briefingQuerySchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = briefingQuerySchema.parse({
      city: url.searchParams.get("city") ?? undefined,
      latitude: url.searchParams.get("latitude") ?? undefined,
      longitude: url.searchParams.get("longitude") ?? undefined
    });
    const coordinates =
      query.latitude !== undefined && query.longitude !== undefined
        ? { latitude: query.latitude, longitude: query.longitude }
        : undefined;
    return NextResponse.json(
      await dailyBriefingService.getToday(query.city, coordinates)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "城市参数不正确" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "暂时无法生成简报，日历数据没有发生变化。" },
      { status: 500 }
    );
  }
}
