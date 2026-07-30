import type {
  TranscriptionProvider,
  TranscriptionResult
} from "@/lib/voice/transcription-provider";
import { transcriptionResponseSchema } from "@/lib/voice/voice-schemas";

type OpenAITranscriptionProviderOptions = {
  apiKey: string;
  model: string;
  apiUrl: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
};

const CALENDAR_VOCABULARY =
  "这是一段中文日历指令。常见词包括：今天、明天、后天、下周一、本周末、上午、下午、晚上、几点、提醒、日程、会议、提前半小时、取消、确认。请准确保留日期、时间、数字和事件名称。";

export class OpenAITranscriptionProvider implements TranscriptionProvider {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: OpenAITranscriptionProviderOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async transcribe(
    audio: Blob,
    filename: string
  ): Promise<TranscriptionResult> {
    const body = new FormData();
    body.append("file", audio, filename);
    body.append("model", this.options.model);
    body.append("language", "zh");
    body.append("prompt", CALENDAR_VOCABULARY);
    body.append("response_format", "json");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await this.fetchImpl(this.options.apiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`
        },
        body,
        signal: controller.signal
      });
      if (!response.ok) {
        throw new Error(`语音转写服务返回 ${response.status}`);
      }
      const result = transcriptionResponseSchema.parse(await response.json());
      return {
        text: result.text,
        provider: "openai",
        model: this.options.model
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("语音转写超时，请缩短录音后重试");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}
