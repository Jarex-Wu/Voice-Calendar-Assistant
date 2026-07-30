import { z } from "zod";

const configSchema = z.object({
  DATABASE_URL: z.string().startsWith("file:").default("file:./dev.db"),
  DEFAULT_LOCALE: z.string().default("zh-CN"),
  DEFAULT_TIMEZONE: z.string().default("Asia/Shanghai"),
  DEFAULT_CITY: z.string().default("上海"),
  DEFAULT_LATITUDE: z.coerce.number().min(-90).max(90).default(31.23),
  DEFAULT_LONGITUDE: z.coerce.number().min(-180).max(180).default(121.47),
  CALENDAR_PROVIDER: z.enum(["local", "mock"]).default("local"),
  WEATHER_PROVIDER: z.enum(["open-meteo", "mock"]).default("open-meteo"),
  GEOCODING_PROVIDER: z.enum(["nominatim", "mock"]).default("nominatim"),
  NOMINATIM_BASE_URL: z
    .string()
    .url()
    .default("https://nominatim.openstreetmap.org"),
  NOMINATIM_USER_AGENT: z
    .string()
    .min(10)
    .default("RLiVoiceCalendar/0.1 (local single-user app)"),
  OPEN_METEO_WEATHER_URL: z
    .string()
    .url()
    .default("https://api.open-meteo.com/v1/forecast"),
  OPEN_METEO_AIR_URL: z
    .string()
    .url()
    .default("https://air-quality-api.open-meteo.com/v1/air-quality"),
  OPEN_METEO_GEOCODING_URL: z
    .string()
    .url()
    .default("https://geocoding-api.open-meteo.com/v1/search"),
  WEATHER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(7000),
  OPENAI_API_KEY: z.string().trim().min(8).optional(),
  OPENAI_TRANSCRIPTION_MODEL: z
    .string()
    .trim()
    .min(1)
    .default("gpt-4o-transcribe"),
  OPENAI_AUDIO_URL: z
    .string()
    .url()
    .default("https://api.openai.com/v1/audio/transcriptions"),
  OPENAI_AUDIO_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60000)
    .default(30000)
});

export const config = configSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  DEFAULT_LOCALE: process.env.DEFAULT_LOCALE,
  DEFAULT_TIMEZONE: process.env.DEFAULT_TIMEZONE,
  DEFAULT_CITY: process.env.DEFAULT_CITY,
  DEFAULT_LATITUDE: process.env.DEFAULT_LATITUDE,
  DEFAULT_LONGITUDE: process.env.DEFAULT_LONGITUDE,
  CALENDAR_PROVIDER: process.env.CALENDAR_PROVIDER,
  WEATHER_PROVIDER: process.env.WEATHER_PROVIDER,
  GEOCODING_PROVIDER: process.env.GEOCODING_PROVIDER,
  NOMINATIM_BASE_URL: process.env.NOMINATIM_BASE_URL,
  NOMINATIM_USER_AGENT: process.env.NOMINATIM_USER_AGENT,
  OPEN_METEO_WEATHER_URL: process.env.OPEN_METEO_WEATHER_URL,
  OPEN_METEO_AIR_URL: process.env.OPEN_METEO_AIR_URL,
  OPEN_METEO_GEOCODING_URL: process.env.OPEN_METEO_GEOCODING_URL,
  WEATHER_TIMEOUT_MS: process.env.WEATHER_TIMEOUT_MS,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || undefined,
  OPENAI_TRANSCRIPTION_MODEL: process.env.OPENAI_TRANSCRIPTION_MODEL,
  OPENAI_AUDIO_URL: process.env.OPENAI_AUDIO_URL,
  OPENAI_AUDIO_TIMEOUT_MS: process.env.OPENAI_AUDIO_TIMEOUT_MS
});
