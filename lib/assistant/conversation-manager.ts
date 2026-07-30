import { DateTime } from "luxon";
import { z } from "zod";
import type {
  AssistantResponse,
  CalendarEventView,
  CalendarIntent,
  ConversationState,
  PendingActionType,
  PendingActionView,
  PendingPayload
} from "@/lib/domain/types";
import type { CalendarService } from "@/lib/calendar/calendar-service";
import type { Clock } from "@/lib/datetime/clock";
import { getDateInfo } from "@/lib/datetime/lunar";
import {
  formatChineseDateTime,
  getPeriodRange,
  resolveDateTime
} from "@/lib/datetime/resolver";
import { prisma } from "@/lib/db";
import {
  detectIntent,
  extractReminderMinutes,
  extractTargetKeyword,
  extractWeatherCity,
  extractWeatherForecastDays,
  isPendingModification,
  parseIntent,
  weatherCityNeedsClarification
} from "@/lib/assistant/intent-parser";
import {
  formatEventList,
  summarizePending
} from "@/lib/assistant/response-formatter";
import { pendingPayloadSchema } from "@/lib/validation/schemas";
import type { WeatherService } from "@/lib/weather/weather-service";
import type { DailyBriefingService } from "@/lib/briefing/daily-briefing-service";

const contextSchema = z.object({
  draftText: z.string().optional(),
  candidates: z
    .object({
      intent: z.enum(["update_event", "delete_event"]),
      eventIds: z.array(z.string()),
      originalText: z.string()
    })
    .optional(),
  recurrenceDelete: z
    .object({
      eventId: z.string(),
      originalText: z.string()
    })
    .optional(),
  weatherQuery: z
    .object({
      originalText: z.string()
    })
    .optional()
});

type SessionContext = z.infer<typeof contextSchema>;

const SESSION_TTL_HOURS = 24;
const PENDING_TTL_MINUTES = 10;

function safeContext(value: string): SessionContext {
  try {
    return contextSchema.parse(JSON.parse(value));
  } catch {
    return {};
  }
}

function state(value: string): ConversationState {
  const allowed: ConversationState[] = [
    "idle",
    "collecting_information",
    "awaiting_confirmation",
    "executing",
    "completed",
    "failed"
  ];
  return allowed.includes(value as ConversationState)
    ? (value as ConversationState)
    : "idle";
}

function actionType(value: string): PendingActionType {
  const allowed: PendingActionType[] = [
    "create_event",
    "update_event",
    "delete_event",
    "delete_event_series"
  ];
  if (!allowed.includes(value as PendingActionType)) {
    throw new Error("未知的待确认操作");
  }
  return value as PendingActionType;
}

function toPendingView(action: {
  id: string;
  actionType: string;
  confirmationSummary: string;
  status: string;
  expiresAt: Date;
}): PendingActionView {
  return {
    id: action.id,
    actionType: actionType(action.actionType),
    summary: action.confirmationSummary,
    status: action.status as PendingActionView["status"],
    expiresAt: action.expiresAt.toISOString()
  };
}

function queryRange(text: string, now: DateTime) {
  const resolution = resolveDateTime(text, now);
  if (resolution.start) {
    if (resolution.isRange && resolution.end) {
      return {
        startAt: resolution.start.toISO() ?? "",
        endAt: resolution.end.toISO() ?? "",
        label: resolution.dateExpression ?? "这段时间"
      };
    }
    if (/早上|上午|中午|下午|傍晚|晚上/.test(text)) {
      const period = getPeriodRange(text, resolution.start);
      return {
        startAt: period.start.toISO() ?? "",
        endAt: period.end.toISO() ?? "",
        label: resolution.dateExpression ?? "这段时间"
      };
    }
    return {
      startAt: resolution.start.startOf("day").toISO() ?? "",
      endAt: resolution.start.plus({ days: 1 }).startOf("day").toISO() ?? "",
      label: resolution.dateExpression ?? "当天"
    };
  }
  return {
    startAt: now.startOf("day").toISO() ?? "",
    endAt: now.plus({ days: 1 }).startOf("day").toISO() ?? "",
    label: "今天"
  };
}

function selectionIndex(text: string): number | null {
  const match = text.match(/第?([一二三四五\d]+)个?/);
  if (!match) return null;
  const map: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5 };
  const value = /^\d+$/.test(match[1]) ? Number(match[1]) : map[match[1]];
  return value ? value - 1 : null;
}

function missingQuestion(missing: Array<string>): string {
  if (missing.includes("date")) return "你希望安排在哪一天？";
  if (missing.includes("time")) return "请告诉我具体几点，模糊时间不会直接保存。";
  if (missing.includes("title")) return "这项日程的标题是什么？";
  if (missing.includes("recurrence")) return "请说明重复规则，例如“每周一”或“每月一号”。";
  return "请再说明一下要操作的日程。";
}

function sameCity(left?: string, right?: string) {
  if (!left || !right) return false;
  const normalize = (value: string) =>
    value.trim().replace(/(?:市|县|区|州|盟|旗)$/u, "");
  return normalize(left) === normalize(right);
}

function updatedDateTime(
  text: string,
  currentStart: DateTime,
  currentEnd: DateTime
): { start: DateTime; end: DateTime } | null {
  let nextStart = currentStart;
  let changed = false;
  const duration = currentEnd.diff(currentStart, "minutes").minutes;
  const dateResolution = resolveDateTime(text, currentStart);

  if (dateResolution.hasDate && dateResolution.start) {
    nextStart = nextStart.set({
      year: dateResolution.start.year,
      month: dateResolution.start.month,
      day: dateResolution.start.day
    });
    changed = true;
  }

  const clock = text.match(
    /(?:改到|改成|挪到|推迟到)\s*(早上|上午|中午|下午|傍晚|晚上)?\s*([零一二两三四五六七八九十\d]{1,3})点(半)?/
  );
  if (clock) {
    const smallMap: Record<string, number> = {
      一: 1,
      二: 2,
      两: 2,
      三: 3,
      四: 4,
      五: 5,
      六: 6,
      七: 7,
      八: 8,
      九: 9,
      十: 10,
      十一: 11,
      十二: 12
    };
    let hour = /^\d+$/.test(clock[2]) ? Number(clock[2]) : smallMap[clock[2]];
    if (hour !== undefined) {
      const period = clock[1];
      if (/下午|傍晚|晚上/.test(period ?? "") && hour < 12) hour += 12;
      if (/中午/.test(period ?? "") && hour < 11) hour += 12;
      if (!period && currentStart.hour >= 12 && hour < 12) hour += 12;
      nextStart = nextStart.set({ hour, minute: clock[3] ? 30 : 0 });
      changed = true;
    }
  }

  return changed
    ? { start: nextStart, end: nextStart.plus({ minutes: duration }) }
    : null;
}

export class ConversationManager {
  constructor(
    private readonly calendar: CalendarService,
    private readonly weather: WeatherService,
    private readonly briefing: DailyBriefingService,
    private readonly clock: Clock
  ) {}

  private async ensureSession(sessionId?: string) {
    const now = this.clock.now();
    if (sessionId) {
      const existing = await prisma.conversationSession.findUnique({
        where: { id: sessionId }
      });
      if (existing && existing.expiresAt > now.toJSDate()) {
        return existing;
      }
    }
    return prisma.conversationSession.create({
      data: {
        expiresAt: now.plus({ hours: SESSION_TTL_HOURS }).toJSDate()
      }
    });
  }

  private async weatherResponse(
    sessionId: string,
    message: string,
    now: DateTime,
    currentCity?: string,
    currentCoordinates?: { latitude: number; longitude: number },
    forcedCity?: string
  ): Promise<AssistantResponse> {
    const targetCity = forcedCity ?? extractWeatherCity(message);
    const resolution = resolveDateTime(message, now);
    const targetDate = resolution.start?.startOf("day") ?? now.startOf("day");
    const daysFromToday = Math.round(
      targetDate.diff(now.startOf("day"), "days").days
    );

    if (daysFromToday < 0) {
      await this.setSession(sessionId, {
        state: "completed",
        intent: "get_weather"
      });
      return {
        sessionId,
        reply: "天气服务提供的是当前和未来预报，暂时不能查询过去的天气。",
        intent: "get_weather",
        state: "completed"
      };
    }
    if (daysFromToday > 6) {
      await this.setSession(sessionId, {
        state: "completed",
        intent: "get_weather"
      });
      return {
        sessionId,
        reply:
          "目前可以可靠查询今天起 7 天内的天气。请换成今天、明天、后天或未来一周内的日期。",
        intent: "get_weather",
        state: "completed"
      };
    }

    const queryCity = targetCity ?? currentCity;
    const coordinates =
      !targetCity || sameCity(targetCity, currentCity)
        ? currentCoordinates
        : undefined;
    try {
      const weather = await this.weather.getWeather(
        targetDate.toISODate() ?? now.toISODate() ?? "",
        queryCity,
        coordinates
      );
      const forecastDays = extractWeatherForecastDays(message);
      if (forecastDays) {
        const items = weather.forecast
          .slice(0, forecastDays)
          .map((day, index) => {
            const label =
              index === 0
                ? "今天"
                : DateTime.fromISO(day.date)
                    .setLocale("zh-CN")
                    .toFormat("M月d日");
            return `${label}${day.condition}，${Math.round(day.maxTemperatureC)}°/${Math.round(day.minTemperatureC)}°，降雨${Math.round(day.precipitationProbability)}%`;
          });
        const highestRain = Math.max(
          ...weather.forecast
            .slice(0, forecastDays)
            .map((day) => day.precipitationProbability)
        );
        const reminder =
          highestRain >= 50
            ? "这几天有较高降雨概率，出门前记得再确认天气并带伞。"
            : "整体降雨概率不高，出门前仍建议查看当天更新。";
        await this.setSession(sessionId, {
          state: "completed",
          intent: "get_weather"
        });
        return {
          sessionId,
          reply: `${weather.isFallback ? "模拟预报" : "天气预报"}：${weather.locationName}未来${forecastDays}天，${items.join("；")}。${reminder}${targetCity ? " 本次查询不会更改首页当前城市。" : ""}`,
          intent: "get_weather",
          state: "completed"
        };
      }
      const forecast =
        weather.forecast.find(
          (day) => day.date === targetDate.toISODate()
        ) ?? weather.forecast[0];
      const dateLabel =
        resolution.dateExpression ??
        (daysFromToday === 0 ? "今天" : targetDate.toFormat("M月d日"));
      const suggestions = forecast
        ? this.weather.getSuggestions({
            precipitationProbability: forecast.precipitationProbability,
            maxTemperatureC: forecast.maxTemperatureC,
            minTemperatureC: forecast.minTemperatureC,
            humidityPercent:
              daysFromToday === 0 ? weather.humidityPercent : 50,
            windSpeedKph: daysFromToday === 0 ? weather.windSpeedKph : 0,
            airQualityIndex:
              daysFromToday === 0 ? weather.airQualityIndex : undefined,
            uvIndex: daysFromToday === 0 ? weather.uvIndex : undefined
          })
        : [];
      const suggestionText = suggestions.length
        ? `生活建议：${suggestions.join("；")}。`
        : "";
      const reply =
        daysFromToday === 0
          ? `${weather.isFallback ? "模拟天气" : "实时天气"}：${weather.locationName}${dateLabel}${weather.condition}，${weather.temperatureC}℃，体感${weather.apparentTemperatureC}℃，最高${weather.maxTemperatureC}℃，最低${weather.minTemperatureC}℃，湿度${weather.humidityPercent}%，降雨概率${weather.precipitationProbability}%。空气质量指数${weather.airQualityIndex ?? "暂无"}，${weather.airQualityLabel}。${suggestionText}`
          : `${weather.isFallback ? "模拟预报" : "天气预报"}：${weather.locationName}${dateLabel}${forecast?.condition ?? weather.condition}，最高${forecast?.maxTemperatureC ?? weather.maxTemperatureC}℃，最低${forecast?.minTemperatureC ?? weather.minTemperatureC}℃，降雨概率${forecast?.precipitationProbability ?? weather.precipitationProbability}%。${suggestionText}`;
      await this.setSession(sessionId, {
        state: "completed",
        intent: "get_weather"
      });
      return {
        sessionId,
        reply: `${reply}${targetCity ? " 本次查询不会更改首页当前城市。" : ""}`,
        intent: "get_weather",
        state: "completed"
      };
    } catch (error) {
      await this.setSession(sessionId, {
        state: "failed",
        intent: "get_weather"
      });
      return {
        sessionId,
        reply:
          error instanceof Error
            ? `${error.message}。请检查城市名称后再试。`
            : "暂时没有查到这个城市的天气，请稍后再试。",
        intent: "get_weather",
        state: "failed"
      };
    }
  }

  private async setSession(
    sessionId: string,
    input: {
      state: ConversationState;
      intent?: CalendarIntent | null;
      pendingActionId?: string | null;
      context?: SessionContext;
    }
  ) {
    return prisma.conversationSession.update({
      where: { id: sessionId },
      data: {
        state: input.state,
        currentIntent: input.intent,
        currentPendingActionId: input.pendingActionId,
        contextJson: JSON.stringify(input.context ?? {}),
        expiresAt: this.clock.now().plus({ hours: SESSION_TTL_HOURS }).toJSDate()
      }
    });
  }

  private async createPending(
    sessionId: string,
    payload: PendingPayload,
    summary: string
  ): Promise<PendingActionView> {
    const now = this.clock.now();
    await prisma.pendingAction.updateMany({
      where: { sessionId, status: "pending" },
      data: { status: "cancelled" }
    });
    const action = await prisma.pendingAction.create({
      data: {
        sessionId,
        actionType: payload.actionType,
        payloadJson: JSON.stringify(payload),
        confirmationSummary: summary,
        expiresAt: now.plus({ minutes: PENDING_TTL_MINUTES }).toJSDate()
      }
    });
    await this.setSession(sessionId, {
      state: "awaiting_confirmation",
      intent:
        payload.actionType === "delete_event_series"
          ? "delete_event"
          : payload.actionType,
      pendingActionId: action.id
    });
    return toPendingView(action);
  }

  private async eventForPayload(payload: PendingPayload) {
    if (payload.actionType === "create_event") return undefined;
    return this.calendar.getEvent(payload.data.eventId);
  }

  private async modifyPending(
    session: { id: string; currentPendingActionId: string | null },
    text: string
  ): Promise<AssistantResponse> {
    if (!session.currentPendingActionId) {
      return {
        sessionId: session.id,
        reply: "当前没有待修改的操作。",
        intent: "unknown",
        state: "idle"
      };
    }
    const action = await prisma.pendingAction.findUnique({
      where: { id: session.currentPendingActionId }
    });
    if (!action || action.status !== "pending") {
      return {
        sessionId: session.id,
        reply: "刚才的操作已经失效，请重新说一下。",
        intent: "unknown",
        state: "idle"
      };
    }

    const payload: PendingPayload = pendingPayloadSchema.parse(
      JSON.parse(action.payloadJson)
    );
    if (payload.actionType === "delete_event" || payload.actionType === "delete_event_series") {
      return {
        sessionId: session.id,
        reply: "删除目标不能在确认阶段直接改动，请取消后重新选择。",
        intent: "delete_event",
        state: "awaiting_confirmation",
        pendingAction: toPendingView(action)
      };
    }

    const title = text.match(/标题改成(.+)/)?.[1]?.trim();
    const reminder = extractReminderMinutes(text);
    let updatedPayload: PendingPayload;

    if (payload.actionType === "create_event") {
      const data = { ...payload.data };
      if (title) data.title = title;
      if (reminder !== undefined) data.reminderMinutes = reminder;
      if (/不要重复/.test(text)) data.recurrenceRule = undefined;
      const currentStart = DateTime.fromISO(data.startAt, { setZone: true });
      const currentEnd = DateTime.fromISO(data.endAt, { setZone: true });
      const changedTime = updatedDateTime(text, currentStart, currentEnd);
      if (changedTime) {
        data.startAt = changedTime.start.toISO() ?? data.startAt;
        data.endAt = changedTime.end.toISO() ?? data.endAt;
      }
      updatedPayload = pendingPayloadSchema.parse({
        actionType: "create_event",
        data
      });
    } else {
      const relatedEvent = await this.calendar.getEvent(payload.data.eventId);
      if (!relatedEvent) {
        return {
          sessionId: session.id,
          reply: "要修改的日程已经不存在，请重新发起。",
          intent: "update_event",
          state: "idle"
        };
      }
      const data = { ...payload.data };
      if (title) data.title = title;
      if (reminder !== undefined) data.reminderMinutes = reminder;
      if (/不要重复/.test(text)) data.recurrenceRule = null;
      const currentStart = DateTime.fromISO(
        data.startAt ?? relatedEvent.startAt,
        { setZone: true }
      ).setZone(relatedEvent.timezone);
      const currentEnd = DateTime.fromISO(data.endAt ?? relatedEvent.endAt, {
        setZone: true
      }).setZone(relatedEvent.timezone);
      const changedTime = updatedDateTime(text, currentStart, currentEnd);
      if (changedTime) {
        data.startAt = changedTime.start.toISO() ?? data.startAt;
        data.endAt = changedTime.end.toISO() ?? data.endAt;
      }
      updatedPayload = pendingPayloadSchema.parse({
        actionType: "update_event",
        data
      });
    }
    const relatedEvent = await this.eventForPayload(updatedPayload);
    const summary = summarizePending(updatedPayload, relatedEvent ?? undefined);
    const updated = await prisma.pendingAction.update({
      where: { id: action.id },
      data: {
        payloadJson: JSON.stringify(updatedPayload),
        confirmationSummary: summary,
        expiresAt: this.clock.now().plus({ minutes: PENDING_TTL_MINUTES }).toJSDate()
      }
    });
    return {
      sessionId: session.id,
      reply: `${summary}\n是否确认？`,
      intent: payload.actionType,
      state: "awaiting_confirmation",
      pendingAction: toPendingView(updated)
    };
  }

  private async confirm(
    session: { id: string; currentPendingActionId: string | null }
  ): Promise<AssistantResponse> {
    if (!session.currentPendingActionId) {
      return {
        sessionId: session.id,
        reply: "当前没有等待确认的操作。",
        intent: "confirm_action",
        state: "idle"
      };
    }
    const action = await prisma.pendingAction.findUnique({
      where: { id: session.currentPendingActionId }
    });
    if (!action) {
      return {
        sessionId: session.id,
        reply: "没有找到待确认操作，请重新说一下。",
        intent: "confirm_action",
        state: "idle"
      };
    }
    const now = this.clock.now();
    if (action.expiresAt <= now.toJSDate()) {
      await prisma.pendingAction.update({
        where: { id: action.id },
        data: { status: "cancelled" }
      });
      await this.setSession(session.id, {
        state: "idle",
        intent: null,
        pendingActionId: null
      });
      return {
        sessionId: session.id,
        reply: "刚才的操作已经过期，请重新说一下需要处理的日程。",
        intent: "confirm_action",
        state: "idle"
      };
    }
    if (action.status === "executed") {
      return {
        sessionId: session.id,
        reply: "这个操作已经执行过，不会重复提交。",
        intent: "confirm_action",
        state: "completed"
      };
    }
    if (action.status !== "pending") {
      return {
        sessionId: session.id,
        reply: "这个操作已经取消或失败，请重新发起。",
        intent: "confirm_action",
        state: "idle"
      };
    }

    const claimed = await prisma.pendingAction.updateMany({
      where: { id: action.id, status: "pending" },
      data: { status: "confirmed" }
    });
    if (claimed.count !== 1) {
      return {
        sessionId: session.id,
        reply: "这个操作正在处理，不会重复提交。",
        intent: "confirm_action",
        state: "executing"
      };
    }

    await this.setSession(session.id, {
      state: "executing",
      intent: action.actionType as CalendarIntent,
      pendingActionId: action.id
    });

    try {
      const payload = pendingPayloadSchema.parse(JSON.parse(action.payloadJson));
      await this.calendar.executePending(payload);
      await prisma.pendingAction.update({
        where: { id: action.id },
        data: { status: "executed", executedAt: now.toJSDate() }
      });
      await this.setSession(session.id, {
        state: "completed",
        intent: action.actionType as CalendarIntent,
        pendingActionId: action.id
      });
      const verb =
        payload.actionType === "create_event"
          ? "创建"
          : payload.actionType === "update_event"
            ? "修改"
            : "删除";
      return {
        sessionId: session.id,
        reply: `已经${verb}。`,
        intent: "confirm_action",
        state: "completed",
        didMutate: true
      };
    } catch {
      await prisma.pendingAction.update({
        where: { id: action.id },
        data: { status: "failed" }
      });
      await this.setSession(session.id, {
        state: "failed",
        intent: action.actionType as CalendarIntent,
        pendingActionId: action.id
      });
      return {
        sessionId: session.id,
        reply: "操作没有写入成功，请稍后重试。数据库未返回成功，因此日程没有被更改。",
        intent: "confirm_action",
        state: "failed"
      };
    }
  }

  private async cancel(
    session: { id: string; currentPendingActionId: string | null }
  ): Promise<AssistantResponse> {
    if (session.currentPendingActionId) {
      await prisma.pendingAction.updateMany({
        where: { id: session.currentPendingActionId, status: "pending" },
        data: { status: "cancelled" }
      });
    }
    await this.setSession(session.id, {
      state: "idle",
      intent: null,
      pendingActionId: null
    });
    return {
      sessionId: session.id,
      reply: "好的，已经取消，日历没有发生变化。",
      intent: "cancel_action",
      state: "idle"
    };
  }

  private async createFlow(
    sessionId: string,
    text: string,
    now: DateTime
  ): Promise<AssistantResponse> {
    const parsed = parseIntent(text, now);
    if (parsed.missingFields.length) {
      await this.setSession(sessionId, {
        state: "collecting_information",
        intent: "create_event",
        context: { draftText: text }
      });
      return {
        sessionId,
        reply: missingQuestion(parsed.missingFields),
        intent: "create_event",
        state: "collecting_information"
      };
    }
    const resolved = resolveDateTime(text, now);
    if (!resolved.start || !resolved.end || !parsed.title) {
      throw new Error("完整的创建意图缺少解析结果");
    }
    const payload: PendingPayload = {
      actionType: "create_event",
      data: {
        title: parsed.title,
        startAt: resolved.start.toISO() ?? "",
        endAt: resolved.end.toISO() ?? "",
        timezone: resolved.start.zoneName ?? "Asia/Shanghai",
        isAllDay: false,
        reminderMinutes: parsed.reminderMinutes,
        recurrenceRule: parsed.recurrenceRule,
        originalUserText: text
      }
    };
    const summary = summarizePending(payload);
    const pending = await this.createPending(sessionId, payload, summary);
    return {
      sessionId,
      reply: `${summary}\n是否确认？`,
      intent: "create_event",
      state: "awaiting_confirmation",
      pendingAction: pending
    };
  }

  private async buildEventPending(
    sessionId: string,
    intent: "update_event" | "delete_event",
    event: CalendarEventView,
    text: string
  ): Promise<AssistantResponse> {
    if (intent === "delete_event") {
      const deleteSeries = /所有|整个|系列/.test(text);
      if (event.recurrenceRule && !/所有|整个|系列|这次|单次/.test(text)) {
        await this.setSession(sessionId, {
          state: "collecting_information",
          intent,
          context: { recurrenceDelete: { eventId: event.id, originalText: text } }
        });
        return {
          sessionId,
          reply: `「${event.title}」是重复事件。你想只删除这一次，还是删除整个重复系列？`,
          intent,
          state: "collecting_information"
        };
      }
      const payload: PendingPayload = {
        actionType: deleteSeries ? "delete_event_series" : "delete_event",
        data: {
          eventId: event.id,
          deleteSeries,
          originalUserText: text
        }
      };
      const summary = summarizePending(payload, event);
      const pending = await this.createPending(sessionId, payload, summary);
      return {
        sessionId,
        reply: `${summary}\n是否确认？`,
        intent,
        state: "awaiting_confirmation",
        pendingAction: pending
      };
    }

    const currentStart = DateTime.fromISO(event.startAt).setZone(event.timezone);
    const currentEnd = DateTime.fromISO(event.endAt).setZone(event.timezone);
    const change = updatedDateTime(text, currentStart, currentEnd);
    const titleChange = text.match(/标题改成(.+)/)?.[1]?.trim();
    const reminder = extractReminderMinutes(text);
    if (!change && !titleChange && reminder === undefined && !/不要重复/.test(text)) {
      await this.setSession(sessionId, {
        state: "collecting_information",
        intent,
        context: { draftText: text }
      });
      return {
        sessionId,
        reply: "你想把这项日程改成什么时间、标题或提醒？",
        intent,
        state: "collecting_information"
      };
    }
    const payload: PendingPayload = {
      actionType: "update_event",
      data: {
        eventId: event.id,
        title: titleChange,
        startAt: change?.start.toISO() ?? undefined,
        endAt: change?.end.toISO() ?? undefined,
        reminderMinutes: reminder,
        recurrenceRule: /不要重复/.test(text) ? null : undefined,
        originalUserText: text
      }
    };
    const summary = summarizePending(payload, event);
    const pending = await this.createPending(sessionId, payload, summary);
    return {
      sessionId,
      reply: `${summary}\n是否确认？`,
      intent,
      state: "awaiting_confirmation",
      pendingAction: pending
    };
  }

  private async eventMutationFlow(
    sessionId: string,
    intent: "update_event" | "delete_event",
    text: string,
    now: DateTime
  ): Promise<AssistantResponse> {
    const range = queryRange(text, now);
    const keyword = extractTargetKeyword(text);
    const events = await this.calendar.listEvents({
      ...range,
      keywords: keyword ? [keyword] : undefined
    });
    if (events.length === 0) {
      return {
        sessionId,
        reply: "没有找到符合条件的日程，请换个标题或时间再试。",
        intent,
        state: "idle",
        events: []
      };
    }
    if (events.length > 1) {
      await this.setSession(sessionId, {
        state: "collecting_information",
        intent,
        context: {
          candidates: {
            intent,
            eventIds: events.map((event) => event.id),
            originalText: text
          }
        }
      });
      const choices = events
        .map(
          (event, index) =>
            `${index + 1}. ${formatChineseDateTime(event.startAt, event.timezone)} ${event.title}`
        )
        .join("\n");
      return {
        sessionId,
        reply: `找到多个日程，请回复“第几个”：\n${choices}`,
        intent,
        state: "collecting_information",
        events
      };
    }
    return this.buildEventPending(sessionId, intent, events[0], text);
  }

  async handle(
    message: string,
    sessionId?: string,
    city?: string,
    coordinates?: { latitude: number; longitude: number }
  ): Promise<AssistantResponse> {
    const now = this.clock.now();
    const session = await this.ensureSession(sessionId);
    const context = safeContext(session.contextJson);
    const intent = detectIntent(message);

    if (intent === "confirm_action") return this.confirm(session);
    if (intent === "cancel_action") return this.cancel(session);
    if (session.state === "awaiting_confirmation" && isPendingModification(message)) {
      return this.modifyPending(session, message);
    }

    if (context.candidates) {
      const index = selectionIndex(message);
      if (index === null || !context.candidates.eventIds[index]) {
        return {
          sessionId: session.id,
          reply: "请回复候选项编号，例如“第一个”。",
          intent: context.candidates.intent,
          state: "collecting_information"
        };
      }
      const event = await this.calendar.getEvent(context.candidates.eventIds[index]);
      if (!event) {
        await this.setSession(session.id, { state: "idle", intent: null });
        return {
          sessionId: session.id,
          reply: "这项日程已经不存在，请重新查询。",
          intent: context.candidates.intent,
          state: "idle"
        };
      }
      return this.buildEventPending(
        session.id,
        context.candidates.intent,
        event,
        context.candidates.originalText
      );
    }

    if (context.recurrenceDelete) {
      const event = await this.calendar.getEvent(context.recurrenceDelete.eventId);
      if (!event) {
        return {
          sessionId: session.id,
          reply: "这项重复日程已经不存在。",
          intent: "delete_event",
          state: "idle"
        };
      }
      if (!/所有|整个|系列|这次|单次/.test(message)) {
        return {
          sessionId: session.id,
          reply: "请明确回复“只删除这次”或“删除整个系列”。",
          intent: "delete_event",
          state: "collecting_information"
        };
      }
      return this.buildEventPending(
        session.id,
        "delete_event",
        event,
        `${context.recurrenceDelete.originalText} ${message}`
      );
    }

    if (context.weatherQuery) {
      const targetCity = extractWeatherCity(`${message}天气`);
      if (!targetCity) {
        return {
          sessionId: session.id,
          reply: "请告诉我具体城市，例如“杭州”或“北京市”。",
          intent: "get_weather",
          state: "collecting_information"
        };
      }
      return this.weatherResponse(
        session.id,
        `${context.weatherQuery.originalText} ${message}`,
        now,
        city,
        coordinates,
        targetCity
      );
    }

    if (session.state === "collecting_information" && context.draftText) {
      const combined = `${context.draftText} ${message}`;
      const originalIntent = (session.currentIntent ?? "unknown") as CalendarIntent;
      if (originalIntent === "create_event") {
        return this.createFlow(session.id, combined, now);
      }
      if (originalIntent === "update_event") {
        return this.eventMutationFlow(session.id, "update_event", combined, now);
      }
    }

    if (intent === "create_event") {
      return this.createFlow(session.id, message, now);
    }
    if (intent === "update_event" || intent === "delete_event") {
      return this.eventMutationFlow(session.id, intent, message, now);
    }
    if (intent === "list_events") {
      const range = queryRange(message, now);
      const events = await this.calendar.listEvents(range);
      await this.setSession(session.id, { state: "completed", intent });
      return {
        sessionId: session.id,
        reply: formatEventList(events, range.label),
        intent,
        state: "completed",
        events
      };
    }
    if (intent === "get_current_date") {
      const info = getDateInfo(now);
      return {
        sessionId: session.id,
        reply: `今天是${info.displayDate}，${info.weekday}，现在是${info.time}。`,
        intent,
        state: "completed"
      };
    }
    if (intent === "get_lunar_date") {
      const info = getDateInfo(now);
      return {
        sessionId: session.id,
        reply: `今天是${info.lunarDate}，${info.zodiac}。`,
        intent,
        state: "completed"
      };
    }
    if (intent === "get_holiday_info") {
      const info = getDateInfo(now);
      const items = [info.solarTerm, ...info.holidays].filter(Boolean);
      return {
        sessionId: session.id,
        reply: items.length
          ? `今天是${items.join("、")}。`
          : "今天没有识别到重要节气或常见节日。",
        intent,
        state: "completed"
      };
    }
    if (intent === "get_location") {
      return {
        sessionId: session.id,
        reply: city
          ? `当前使用的城市是${city}。位置只会在你主动授权时获取，精确坐标不会保存。`
          : "我还不知道你的城市。请点击页面上的“定位我的城市”，或手动输入城市。",
        intent,
        state: "completed"
      };
    }
    if (intent === "get_weather") {
      const targetCity = extractWeatherCity(message);
      if (!targetCity && weatherCityNeedsClarification(message)) {
        await this.setSession(session.id, {
          state: "collecting_information",
          intent,
          context: {
            weatherQuery: {
              originalText: message
            }
          }
        });
        return {
          sessionId: session.id,
          reply: "你想查询哪个城市的天气？例如可以说“杭州”或“北京市”。",
          intent,
          state: "collecting_information"
        };
      }
      return this.weatherResponse(
        session.id,
        message,
        now,
        city,
        coordinates,
        targetCity
      );
    }
    if (intent === "get_daily_briefing") {
      const briefing = await this.briefing.getToday(city, coordinates);
      return {
        sessionId: session.id,
        reply: briefing.summary,
        intent,
        state: "completed",
        events: briefing.events
      };
    }

    return {
      sessionId: session.id,
      reply:
        "我可以帮你查询日期和日程，或创建、修改、删除本地事件。比如：“明天下午三点提醒我交作业”。",
      intent: "unknown",
      state: state(session.state)
    };
  }
}
