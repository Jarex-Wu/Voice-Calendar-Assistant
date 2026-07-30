import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { locationService } from "@/lib/location";
import {
  coordinatesSchema,
  locationSearchSchema
} from "@/lib/validation/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = coordinatesSchema.parse(await request.json());
    return NextResponse.json(await locationService.resolveCity(input));
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "定位坐标格式不正确" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "暂时无法识别城市，请手动输入"
      },
      { status: 502 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const input = locationSearchSchema.parse(await request.json());
    return NextResponse.json(await locationService.searchCity(input.city));
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "城市名称格式不正确" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "暂时无法搜索城市"
      },
      { status: 502 }
    );
  }
}
