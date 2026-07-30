import { DateTime } from "luxon";
import { config } from "@/lib/config";

export type DateResolution = {
  start: DateTime | null;
  end: DateTime | null;
  hasDate: boolean;
  hasTime: boolean;
  isRange: boolean;
  dateExpression: string | null;
  timeExpression: string | null;
};

const CHINESE_DIGITS: Record<string, number> = {
  零: 0,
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
  十三: 13,
  十四: 14,
  十五: 15,
  十六: 16,
  十七: 17,
  十八: 18,
  十九: 19,
  二十: 20,
  二十一: 21,
  二十二: 22,
  二十三: 23,
  二十四: 24,
  二十五: 25,
  二十六: 26,
  二十七: 27,
  二十八: 28,
  二十九: 29,
  三十: 30,
  三十一: 31
};

const WEEKDAY_MAP: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  日: 7,
  天: 7
};

function toNumber(value: string): number | null {
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  return CHINESE_DIGITS[value] ?? null;
}

function nextIsoWeekday(now: DateTime, weekday: number): DateTime {
  return now.startOf("week").plus({ weeks: 1, days: weekday - 1 });
}

function parseBaseDate(text: string, now: DateTime): {
  date: DateTime | null;
  end: DateTime | null;
  expression: string | null;
  isRange: boolean;
} {
  const relative: Array<[RegExp, number]> = [
    [/前天/, -2],
    [/昨天/, -1],
    [/今天|今日/, 0],
    [/明天|明日/, 1],
    [/后天/, 2]
  ];

  for (const [pattern, days] of relative) {
    const match = text.match(pattern);
    if (match) {
      return {
        date: now.plus({ days }).startOf("day"),
        end: null,
        expression: match[0],
        isRange: false
      };
    }
  }

  const daysLater = text.match(/([一二两三四五六七八九十\d]+)天后/);
  if (daysLater) {
    const days = toNumber(daysLater[1]);
    if (days !== null) {
      return {
        date: now.plus({ days }).startOf("day"),
        end: null,
        expression: daysLater[0],
        isRange: false
      };
    }
  }

  const nextWeekday = text.match(/下周([一二三四五六日天])/);
  if (nextWeekday) {
    const weekday = WEEKDAY_MAP[nextWeekday[1]];
    return {
      date: nextIsoWeekday(now, weekday).startOf("day"),
      end: null,
      expression: nextWeekday[0],
      isRange: false
    };
  }

  const thisWeekday = text.match(/(?:本周|这周|这个星期|星期|周)([一二三四五六日天])/);
  if (thisWeekday) {
    const weekday = WEEKDAY_MAP[thisWeekday[1]];
    let date = now.startOf("week").plus({ days: weekday - 1 });
    if (date.endOf("day") < now) {
      date = date.plus({ weeks: 1 });
    }
    return {
      date: date.startOf("day"),
      end: null,
      expression: thisWeekday[0],
      isRange: false
    };
  }

  if (/本周末|这个周末/.test(text)) {
    const start = now.startOf("week").plus({ days: 5 }).startOf("day");
    return {
      date: start,
      end: start.plus({ days: 1 }).endOf("day"),
      expression: text.match(/本周末|这个周末/)?.[0] ?? "本周末",
      isRange: true
    };
  }

  if (/下周/.test(text)) {
    const start = now.startOf("week").plus({ weeks: 1 });
    return {
      date: start,
      end: start.plus({ days: 6 }).endOf("day"),
      expression: "下周",
      isRange: true
    };
  }

  if (/本周|这周/.test(text)) {
    const start = now.startOf("week");
    return {
      date: start,
      end: start.plus({ days: 6 }).endOf("day"),
      expression: text.match(/本周|这周/)?.[0] ?? "本周",
      isRange: true
    };
  }

  const fullDate = text.match(/(\d{4})年(\d{1,2})月(\d{1,2})[日号]?/);
  if (fullDate) {
    const date = DateTime.fromObject(
      {
        year: Number(fullDate[1]),
        month: Number(fullDate[2]),
        day: Number(fullDate[3])
      },
      { zone: now.zoneName ?? "Asia/Shanghai" }
    );
    return {
      date: date.isValid ? date.startOf("day") : null,
      end: null,
      expression: fullDate[0],
      isRange: false
    };
  }

  const shortDate = text.match(/(\d{1,2})月(\d{1,2})[日号]?/);
  if (shortDate) {
    let date = DateTime.fromObject(
      {
        year: now.year,
        month: Number(shortDate[1]),
        day: Number(shortDate[2])
      },
      { zone: now.zoneName ?? "Asia/Shanghai" }
    );
    if (date.isValid && date.endOf("day") < now) {
      date = date.plus({ years: 1 });
    }
    return {
      date: date.isValid ? date.startOf("day") : null,
      end: null,
      expression: shortDate[0],
      isRange: false
    };
  }

  return { date: null, end: null, expression: null, isRange: false };
}

function parseClockTime(text: string): {
  hour: number | null;
  minute: number;
  expression: string | null;
  relativeHours: number | null;
} {
  const hoursLater = text.match(/([一二两三四五六七八九十\d]+)个?小时(?:以)?后/);
  if (hoursLater) {
    return {
      hour: null,
      minute: 0,
      expression: hoursLater[0],
      relativeHours: toNumber(hoursLater[1])
    };
  }

  const colon = text.match(/(?:上午|早上|中午|下午|晚上|傍晚)?\s*(\d{1,2}):(\d{2})/);
  if (colon) {
    let hour = Number(colon[1]);
    const minute = Number(colon[2]);
    const prefix = colon[0];
    if (/下午|晚上|傍晚/.test(prefix) && hour < 12) {
      hour += 12;
    }
    if (/中午/.test(prefix) && hour < 11) {
      hour += 12;
    }
    return {
      hour: hour <= 23 && minute <= 59 ? hour : null,
      minute,
      expression: colon[0],
      relativeHours: null
    };
  }

  const clock = text.match(
    /(早上|上午|中午|下午|傍晚|晚上)?\s*([零一二两三四五六七八九十\d]{1,3})点(?:(半)|([零一二两三四五六七八九十\d]{1,3})分?)?/
  );
  if (clock) {
    let hour = toNumber(clock[2]);
    const minute = clock[3] ? 30 : clock[4] ? (toNumber(clock[4]) ?? 0) : 0;
    const nearbyPeriod =
      clock[1] ?? text.match(/(早上|上午|中午|下午|傍晚|晚上)/)?.[1] ?? "";
    if (hour !== null && /下午|傍晚|晚上/.test(nearbyPeriod) && hour < 12) {
      hour += 12;
    }
    if (hour !== null && /中午/.test(nearbyPeriod) && hour < 11) {
      hour += 12;
    }
    return {
      hour: hour !== null && hour <= 23 && minute <= 59 ? hour : null,
      minute,
      expression: clock[0],
      relativeHours: null
    };
  }

  return { hour: null, minute: 0, expression: null, relativeHours: null };
}

export function resolveDateTime(
  text: string,
  now: DateTime = DateTime.now().setZone(config.DEFAULT_TIMEZONE)
): DateResolution {
  const localNow = now.setZone(config.DEFAULT_TIMEZONE);
  const time = parseClockTime(text);

  if (time.relativeHours !== null) {
    const start = localNow.plus({ hours: time.relativeHours });
    return {
      start,
      end: start.plus({ minutes: 15 }),
      hasDate: true,
      hasTime: true,
      isRange: false,
      dateExpression: time.expression,
      timeExpression: time.expression
    };
  }

  const base = parseBaseDate(text, localNow);
  let start = base.date;
  let end = base.end;

  if (start && time.hour !== null) {
    start = start.set({
      hour: time.hour,
      minute: time.minute,
      second: 0,
      millisecond: 0
    });
    end = start.plus({ minutes: /提醒我|提醒/.test(text) ? 15 : 60 });
  }

  return {
    start,
    end,
    hasDate: Boolean(base.date),
    hasTime: time.hour !== null,
    isRange: base.isRange,
    dateExpression: base.expression,
    timeExpression: time.expression
  };
}

export function getPeriodRange(text: string, baseDate: DateTime): {
  start: DateTime;
  end: DateTime;
} {
  if (/早上/.test(text)) {
    return {
      start: baseDate.set({ hour: 6 }),
      end: baseDate.set({ hour: 9 })
    };
  }
  if (/上午/.test(text)) {
    return {
      start: baseDate.set({ hour: 9 }),
      end: baseDate.set({ hour: 12 })
    };
  }
  if (/中午/.test(text)) {
    return {
      start: baseDate.set({ hour: 12 }),
      end: baseDate.set({ hour: 14 })
    };
  }
  if (/下午/.test(text)) {
    return {
      start: baseDate.set({ hour: 14 }),
      end: baseDate.set({ hour: 18 })
    };
  }
  if (/晚上|傍晚/.test(text)) {
    return {
      start: baseDate.set({ hour: 18 }),
      end: baseDate.set({ hour: 23 })
    };
  }
  return { start: baseDate.startOf("day"), end: baseDate.endOf("day") };
}

export function formatChineseDateTime(value: string | Date, timezone = config.DEFAULT_TIMEZONE) {
  const date = value instanceof Date ? DateTime.fromJSDate(value) : DateTime.fromISO(value);
  return date
    .setZone(timezone)
    .setLocale("zh-CN")
    .toFormat("M月d日（ccc）HH:mm");
}
