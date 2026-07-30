import { z } from "zod";

const isoDateTimeWithZone = z
  .string()
  .datetime({ offset: true })
  .refine((value) => /(?:Z|[+-]\d{2}:\d{2})$/.test(value), {
    message: "时间必须包含时区"
  });

export const assistantRequestSchema = z
  .object({
    sessionId: z.string().min(1).max(100).optional(),
    message: z
      .string()
      .trim()
      .min(1, "请输入内容")
      .max(500, "输入不能超过 500 个字符"),
    city: z.string().trim().min(1).max(80).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional()
  })
  .refine(
    (value) =>
      (value.latitude === undefined && value.longitude === undefined) ||
      (value.latitude !== undefined && value.longitude !== undefined),
    {
      message: "经纬度必须同时提供"
    }
  );

export const citySchema = z
  .string()
  .trim()
  .min(1, "请输入城市")
  .max(80, "城市名称不能超过 80 个字符")
  .regex(/^[\p{L}\p{N}\s·.'’()-]+$/u, "城市名称包含不支持的字符");

export const briefingQuerySchema = z.object({
  city: citySchema.optional(),
  latitude: z.coerce.number().finite().min(-90).max(90).optional(),
  longitude: z.coerce.number().finite().min(-180).max(180).optional()
}).refine(
  (value) =>
    (value.latitude === undefined && value.longitude === undefined) ||
    (value.latitude !== undefined && value.longitude !== undefined),
  {
    message: "经纬度必须同时提供"
  }
);

export const coordinatesSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180)
});

export const nominatimReverseResponseSchema = z.object({
  display_name: z.string().optional(),
  address: z
    .object({
      city: z.string().optional(),
      town: z.string().optional(),
      village: z.string().optional(),
      municipality: z.string().optional(),
      county: z.string().optional(),
      state_district: z.string().optional(),
      state: z.string().optional(),
      country: z.string().optional(),
      country_code: z.string().optional()
    })
    .passthrough()
});

export const nominatimSearchResponseSchema = z.array(
  z.object({
    lat: z.string(),
    lon: z.string(),
    display_name: z.string().optional(),
    name: z.string().optional(),
    address: nominatimReverseResponseSchema.shape.address
  })
);

export const locationSearchSchema = z.object({
  city: citySchema
});

const nullableMetric = z.number().finite().nullable();

export const openMeteoGeocodingResponseSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number().finite(),
        longitude: z.number().finite(),
        timezone: z.string().optional(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        population: z.number().optional()
      })
    )
    .optional()
});

export const openMeteoWeatherResponseSchema = z.object({
  timezone: z.string(),
  current: z.object({
    time: z.string(),
    temperature_2m: z.number().finite(),
    relative_humidity_2m: z.number().finite(),
    apparent_temperature: z.number().finite(),
    is_day: z.number().int(),
    precipitation: z.number().finite(),
    weather_code: z.number().int(),
    wind_speed_10m: z.number().finite()
  }),
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_max: z.array(z.number().finite()),
    temperature_2m_min: z.array(z.number().finite()),
    precipitation_probability_max: z.array(z.number().finite()),
    weather_code: z.array(z.number().int())
  })
});

export const openMeteoAirQualityResponseSchema = z.object({
  current: z.object({
    time: z.string(),
    us_aqi: nullableMetric,
    pm10: nullableMetric,
    pm2_5: nullableMetric,
    uv_index: nullableMetric
  })
});

export const eventQuerySchema = z.object({
  startAt: isoDateTimeWithZone.optional(),
  endAt: isoDateTimeWithZone.optional(),
  keywords: z.string().trim().max(100).optional()
});

export const createEventPayloadSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1000).optional(),
    startAt: isoDateTimeWithZone,
    endAt: isoDateTimeWithZone,
    timezone: z.string().min(1).max(80),
    isAllDay: z.boolean(),
    reminderMinutes: z.number().int().min(0).max(43_200).optional(),
    recurrenceRule: z.string().max(200).optional(),
    originalUserText: z.string().min(1).max(500)
  })
  .refine((value) => new Date(value.endAt) > new Date(value.startAt), {
    message: "结束时间必须晚于开始时间",
    path: ["endAt"]
  });

export const updateEventPayloadSchema = z.object({
  eventId: z.string().min(1),
  title: z.string().trim().min(1).max(120).optional(),
  startAt: isoDateTimeWithZone.optional(),
  endAt: isoDateTimeWithZone.optional(),
  reminderMinutes: z.number().int().min(0).max(43_200).optional(),
  recurrenceRule: z.string().max(200).nullable().optional(),
  originalUserText: z.string().min(1).max(500)
});

export const deleteEventPayloadSchema = z.object({
  eventId: z.string().min(1),
  deleteSeries: z.boolean(),
  originalUserText: z.string().min(1).max(500)
});

export const pendingPayloadSchema = z.discriminatedUnion("actionType", [
  z.object({
    actionType: z.literal("create_event"),
    data: createEventPayloadSchema
  }),
  z.object({
    actionType: z.literal("update_event"),
    data: updateEventPayloadSchema
  }),
  z.object({
    actionType: z.literal("delete_event"),
    data: deleteEventPayloadSchema
  }),
  z.object({
    actionType: z.literal("delete_event_series"),
    data: deleteEventPayloadSchema
  })
]);
