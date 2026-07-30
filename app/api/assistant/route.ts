import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { conversationManager } from "@/lib/assistant";
import { assistantRequestSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = assistantRequestSchema.parse(await request.json());
    const response = await conversationManager.handle(
      input.message,
      input.sessionId,
      input.city,
      input.latitude !== undefined && input.longitude !== undefined
        ? { latitude: input.latitude, longitude: input.longitude }
        : undefined
    );
    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "输入格式不正确",
          details: error.issues.map((issue) => issue.message)
        },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        error: "服务暂时不可用，日历没有发生变化。"
      },
      { status: 500 }
    );
  }
}
