import { z } from "zod";

export const voiceAudioMetadataSchema = z.object({
  size: z
    .number()
    .int()
    .positive("录音内容为空")
    .max(10 * 1024 * 1024, "录音不能超过 10 MB"),
  type: z.enum([
    "audio/webm",
    "audio/mp4",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/ogg"
  ])
});

export const transcriptionResponseSchema = z.object({
  text: z.string().trim().min(1, "没有识别到语音内容").max(10_000)
});
