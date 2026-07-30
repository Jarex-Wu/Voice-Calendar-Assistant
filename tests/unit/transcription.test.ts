import { describe, expect, it, vi } from "vitest";
import { OpenAITranscriptionProvider } from "@/lib/voice/openai-transcription-provider";
import { voiceAudioMetadataSchema } from "@/lib/voice/voice-schemas";

describe("高准确率中文语音转写", () => {
  it("以服务端密钥上传音频并提供中文日历词汇提示", async () => {
    const fetchMock = vi.fn(
      async (_input: string | URL | Request, init?: RequestInit) => {
        expect(init?.method).toBe("POST");
        expect(init?.headers).toEqual({
          Authorization: "Bearer server-secret"
        });
        const body = init?.body;
        expect(body).toBeInstanceOf(FormData);
        const form = body as FormData;
        expect(form.get("model")).toBe("gpt-4o-transcribe");
        expect(form.get("language")).toBe("zh");
        expect(String(form.get("prompt"))).toContain("明天");
        expect(form.get("file")).toBeInstanceOf(Blob);
        return new Response(
          JSON.stringify({ text: "明天下午三点提醒我交作业" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
    ) as unknown as typeof fetch;
    const provider = new OpenAITranscriptionProvider({
      apiKey: "server-secret",
      model: "gpt-4o-transcribe",
      apiUrl: "https://api.openai.test/v1/audio/transcriptions",
      timeoutMs: 1000,
      fetchImpl: fetchMock
    });

    await expect(
      provider.transcribe(
        new Blob(["audio"], { type: "audio/webm" }),
        "calendar-command.webm"
      )
    ).resolves.toEqual({
      text: "明天下午三点提醒我交作业",
      provider: "openai",
      model: "gpt-4o-transcribe"
    });
  });

  it("拒绝超大或不支持的音频", () => {
    expect(
      voiceAudioMetadataSchema.safeParse({
        size: 11 * 1024 * 1024,
        type: "audio/webm"
      }).success
    ).toBe(false);
    expect(
      voiceAudioMetadataSchema.safeParse({
        size: 1024,
        type: "video/mp4"
      }).success
    ).toBe(false);
  });

  it("不会把上游错误当作成功转写", async () => {
    const provider = new OpenAITranscriptionProvider({
      apiKey: "server-secret",
      model: "gpt-4o-transcribe",
      apiUrl: "https://api.openai.test/v1/audio/transcriptions",
      timeoutMs: 1000,
      fetchImpl: vi.fn(async () => new Response("bad gateway", { status: 502 }))
    });

    await expect(
      provider.transcribe(
        new Blob(["audio"], { type: "audio/webm" }),
        "calendar-command.webm"
      )
    ).rejects.toThrow("语音转写服务返回 502");
  });
});
