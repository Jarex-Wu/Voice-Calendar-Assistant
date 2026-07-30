import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { OpenAITranscriptionProvider } from "@/lib/voice/openai-transcription-provider";
import { voiceAudioMetadataSchema } from "@/lib/voice/voice-schemas";

export const runtime = "nodejs";

const EXTENSION_BY_TYPE: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg"
};

export async function GET() {
  return NextResponse.json({
    available: Boolean(config.OPENAI_API_KEY),
    mode: config.OPENAI_API_KEY ? "enhanced" : "browser",
    maxDurationSeconds: 30,
    maxSizeBytes: 10 * 1024 * 1024
  });
}

export async function POST(request: Request) {
  if (!config.OPENAI_API_KEY) {
    return NextResponse.json(
      {
        error:
          "高准确率语音尚未配置。请在服务端设置 OPENAI_API_KEY，当前仍可使用浏览器基础识别。"
      },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const audio = formData.get("audio");
    if (!(audio instanceof File)) {
      return NextResponse.json({ error: "请提供录音文件" }, { status: 400 });
    }

    const normalizedType = audio.type.split(";")[0]?.toLowerCase() ?? "";
    const metadata = voiceAudioMetadataSchema.safeParse({
      size: audio.size,
      type: normalizedType
    });
    if (!metadata.success) {
      return NextResponse.json(
        { error: metadata.error.issues[0]?.message ?? "录音格式不正确" },
        { status: 400 }
      );
    }

    const extension = EXTENSION_BY_TYPE[metadata.data.type] ?? "webm";
    const provider = new OpenAITranscriptionProvider({
      apiKey: config.OPENAI_API_KEY,
      model: config.OPENAI_TRANSCRIPTION_MODEL,
      apiUrl: config.OPENAI_AUDIO_URL,
      timeoutMs: config.OPENAI_AUDIO_TIMEOUT_MS
    });
    const result = await provider.transcribe(
      audio,
      `calendar-command.${extension}`
    );
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "语音转写暂时不可用，请稍后重试"
      },
      { status: 502 }
    );
  }
}
