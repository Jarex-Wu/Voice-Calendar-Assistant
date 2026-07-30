import type {
  CalendarIntent,
  IntentParseResult
} from "@/lib/domain/types";
import { resolveDateTime } from "@/lib/datetime/resolver";
import { DateTime } from "luxon";

const CONFIRMATIONS = /^(确认|是的|可以|没问题|就这样|创建吧|删除吧|确认创建|确认删除)$/;
const CANCELLATIONS = /^(取消|算了|不要了|先不创建|不用删|取消操作)$/;
const WEATHER_LOCATION_PREFIX =
  /^(?:(?:请问|麻烦你|麻烦|请|帮我|帮忙|我想知道|想知道|我想了解|想了解|我想查|想查|我要查|告诉我|给我查查|查一下|查询一下|查询|看看|搜索一下|搜索)\s*)+/u;
const NON_CITY_WEATHER_WORDS =
  /^(?:今天|今日|明天|明日|后天|现在|当前|这里|这边|当地|我这里|我的位置|哪里|哪儿|哪个地方|其他城市|别的城市|其他地方|别的地方)$/u;

const NUMBER_MAP: Record<string, number> = {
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
  十二: 12,
  二十: 20,
  三十: 30
};

function numberFrom(value: string): number | null {
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  return NUMBER_MAP[value] ?? null;
}

export function detectIntent(text: string): CalendarIntent {
  const normalized = text.trim();
  if (CONFIRMATIONS.test(normalized)) return "confirm_action";
  if (CANCELLATIONS.test(normalized)) return "cancel_action";
  if (/简报|早报|今日概览/.test(normalized)) return "get_daily_briefing";
  if (/天气|下雨|带伞|温度|干燥/.test(normalized)) return "get_weather";
  if (/我在哪|哪个城市|我的城市|当前位置|定位.*城市/.test(normalized)) {
    return "get_location";
  }
  if (/农历|阴历|生肖/.test(normalized)) return "get_lunar_date";
  if (/节日|节气|纪念日/.test(normalized)) return "get_holiday_info";
  if (/几号|星期几|周几|几点|当前时间|今天日期/.test(normalized)) {
    return "get_current_date";
  }
  if (/删除|删掉|取消.+(?:会议|日程|提醒|安排)/.test(normalized)) {
    return "delete_event";
  }
  if (/修改|改到|改成|挪到|推迟|提前.+(?:会议|日程)/.test(normalized)) {
    return "update_event";
  }
  if (/有什么安排|哪些安排|查看.+(?:安排|日程)|(?:安排|日程).*(?:吗|有哪些)/.test(normalized)) {
    return "list_events";
  }
  if (/提醒我|创建|新增|加一个|每周|每月/.test(normalized)) {
    return "create_event";
  }
  if (/安排/.test(normalized) && !/什么|哪些|查看|查询/.test(normalized)) {
    return "create_event";
  }
  if (/安排|日程|事件|会议|有什么事|空闲/.test(normalized)) {
    return "list_events";
  }
  return "unknown";
}

function cleanWeatherCityCandidate(value: string): string | undefined {
  const city = value
    .trim()
    .replace(WEATHER_LOCATION_PREFIX, "")
    .replace(/^(?:今天|今日|明天|明日|后天)/u, "")
    .replace(/(?:今天|今日|明天|明日|后天)$/u, "")
    .replace(
      /(?:未来|接下来|近)?(?:[一二三四五六七\d]+天|一周|一个星期)$/u,
      ""
    )
    .replace(/^(?:去|到|在)/u, "")
    .replace(/(?:那边|那里|当地)$/u, "")
    .trim();
  if (
    city.length < 2 ||
    city.length > 20 ||
    NON_CITY_WEATHER_WORDS.test(city) ||
    !/^[\p{Script=Han}A-Za-z·.'’\-\s]+$/u.test(city)
  ) {
    return undefined;
  }
  return city;
}

export function extractWeatherCity(text: string): string | undefined {
  const normalized = text.replace(/[？?！!。]/gu, "").trim();
  const travelMatch = normalized.match(
    /(?:去|到|在)\s*([\p{Script=Han}A-Za-z·.'’\-\s]{2,20}?(?:市|县|区|州|盟|旗)?)(?:的|那边|那里)?[\s，,]*(?:今天|今日|明天|明日|后天)?(?:的)?(?:天气|气温|温度|会不会下雨|下不下雨)/u
  );
  if (travelMatch) {
    const city = cleanWeatherCityCandidate(travelMatch[1]);
    if (city) return city;
  }

  const weatherMatch = normalized.match(
    /([\p{Script=Han}A-Za-z·.'’\-\s]{2,28}?)(?:的)?(?:今天|今日|明天|明日|后天)?(?:的)?(?:天气|气温|温度)/u
  );
  if (weatherMatch) {
    const city = cleanWeatherCityCandidate(weatherMatch[1]);
    if (city) return city;
  }

  const rainMatch = normalized.match(
    /([\p{Script=Han}A-Za-z·.'’\-\s]{2,28}?)(?:今天|今日|明天|明日|后天)?(?:会不会|会|可能|下不下)?下雨/u
  );
  return rainMatch
    ? cleanWeatherCityCandidate(rainMatch[1])
    : undefined;
}

export function weatherCityNeedsClarification(text: string): boolean {
  return /哪里|哪儿|哪个地方|其他城市|别的城市|其他地方|别的地方/.test(
    text
  );
}

export function extractWeatherForecastDays(text: string): number | undefined {
  if (/未来一周|未来七天|未来7天|近一周|一个星期|一周天气/.test(text)) {
    return 7;
  }
  const match = text.match(/(?:未来|接下来)([三四五六七\d]+)天/);
  if (!match) return undefined;
  const days = numberFrom(match[1]);
  return days !== null && days >= 2 && days <= 7 ? days : undefined;
}

export function extractReminderMinutes(text: string): number | undefined {
  if (/到点提醒/.test(text)) return 0;
  if (/提前半小时/.test(text)) return 30;
  const hours = text.match(/提前([一二两三四五六七八九十\d]+)个?小时/);
  if (hours) {
    const value = numberFrom(hours[1]);
    return value === null ? undefined : value * 60;
  }
  const minutes = text.match(/提前([一二两三四五六七八九十\d]+)分钟/);
  if (minutes) {
    return numberFrom(minutes[1]) ?? undefined;
  }
  return /提醒我/.test(text) ? 30 : undefined;
}

export function extractRecurrenceRule(text: string): string | undefined {
  const weekly = text.match(/每周([一二三四五六日天])/);
  if (weekly) {
    const dayMap: Record<string, string> = {
      一: "MO",
      二: "TU",
      三: "WE",
      四: "TH",
      五: "FR",
      六: "SA",
      日: "SU",
      天: "SU"
    };
    return `FREQ=WEEKLY;BYDAY=${dayMap[weekly[1]]}`;
  }
  const monthly = text.match(/每月([一二两三四五六七八九十\d]+)[日号]/);
  if (monthly) {
    const day = numberFrom(monthly[1]);
    return day ? `FREQ=MONTHLY;BYMONTHDAY=${day}` : undefined;
  }
  return undefined;
}

function cleanCommon(text: string): string {
  return text
    .replace(/\d{4}年\d{1,2}月\d{1,2}[日号]?/g, "")
    .replace(/\d{1,2}月\d{1,2}[日号]?/g, "")
    .replace(
      /(前天|昨天|今天|今日|明天|明日|后天|下周[一二三四五六日天]|本周末|这个周末|本周|下周)/g,
      ""
    )
    .replace(/(?:早上|上午|中午|下午|傍晚|晚上)?\s*(?:\d{1,2}:\d{2})/g, "")
    .replace(
      /(?:早上|上午|中午|下午|傍晚|晚上)?\s*[零一二两三四五六七八九十\d]{1,3}点(?:半|[零一二两三四五六七八九十\d]{1,3}分?)?/g,
      ""
    )
    .replace(/早上|上午|中午|下午|傍晚|晚上/g, "")
    .replace(/[一二两三四五六七八九十\d]+个?小时(?:以)?后/g, "")
    .replace(/提前(?:半小时|[一二两三四五六七八九十\d]+个?小时|[一二两三四五六七八九十\d]+分钟)/g, "")
    .replace(/每周[一二三四五六日天]|每月[一二两三四五六七八九十\d]+[日号]/g, "")
    .replace(/[，。！？,.!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractCreateTitle(text: string): string {
  return cleanCommon(text)
    .replace(/^(请|帮我|麻烦|给我)/, "")
    .replace(/(提醒我|安排|创建|新增|加一个|日程|事件)/g, "")
    .replace(/^(一个|一项)/, "")
    .trim();
}

export function extractTargetKeyword(text: string): string | undefined {
  const beforeChange = text.split(/改到|改成|挪到|推迟到/)[0];
  const cleaned = cleanCommon(beforeChange)
    .replace(/^(请|帮我|把|将|删除|删掉|修改)/g, "")
    .replace(/(所有|重复|整个系列|的|日程|安排|事件)/g, "")
    .trim();
  return cleaned || undefined;
}

export function parseIntent(
  text: string,
  now: DateTime = DateTime.now().setZone("Asia/Shanghai")
): IntentParseResult {
  const intent = detectIntent(text);
  const resolution = resolveDateTime(text, now);
  const missingFields: IntentParseResult["missingFields"] = [];
  let title: string | undefined;
  let recurrenceRule: string | undefined;

  if (intent === "create_event") {
    title = extractCreateTitle(text);
    recurrenceRule = extractRecurrenceRule(text);
    if (!title) missingFields.push("title");
    if (!resolution.hasDate) missingFields.push("date");
    if (!resolution.hasTime) missingFields.push("time");
    if (/重复|每周|每月/.test(text) && !recurrenceRule) {
      missingFields.push("recurrence");
    }
  }

  if (intent === "update_event" || intent === "delete_event") {
    title = extractTargetKeyword(text);
    if (!title && !resolution.hasDate) {
      missingFields.push("target");
    }
  }

  return {
    intent,
    confidence: intent === "unknown" ? 0.2 : 0.9,
    title,
    reminderMinutes: extractReminderMinutes(text),
    recurrenceRule,
    missingFields,
    requiresConfirmation: ["create_event", "update_event", "delete_event"].includes(intent)
  };
}

export function isPendingModification(text: string): boolean {
  return /^(改到|改成|标题改成|提前.+提醒|不要重复)/.test(text.trim());
}
