import type { CalendarService } from "@/lib/calendar/calendar-service";
import type { Clock } from "@/lib/datetime/clock";
import { getDateInfo } from "@/lib/datetime/lunar";
import type { DailyBriefing } from "@/lib/domain/types";
import type { WeatherService } from "@/lib/weather/weather-service";

export class DailyBriefingService {
  constructor(
    private readonly calendar: CalendarService,
    private readonly weather: WeatherService,
    private readonly clock: Clock
  ) {}

  async getToday(
    city?: string,
    coordinates?: { latitude: number; longitude: number }
  ): Promise<DailyBriefing> {
    const now = this.clock.now();
    const dateInfo = getDateInfo(now);
    const [events, weather] = await Promise.all([
      this.calendar.listDay(now),
      this.weather.getWeather(dateInfo.isoDate, city, coordinates)
    ]);
    const nextEvent =
      events.find((event) => new Date(event.endAt).getTime() > now.toMillis()) ?? null;
    const festivalText = [
      dateInfo.solarTerm,
      ...dateInfo.holidays
    ].filter(Boolean);
    const weatherSuggestions = this.weather.getSuggestions(weather);

    const summary = [
      `今天是${dateInfo.displayDate}，${dateInfo.weekday}，${dateInfo.lunarDate}`,
      festivalText.length ? `今天是${festivalText.join("、")}` : null,
      events.length
        ? `今天有${events.length}项安排${
            nextEvent ? `，最近一项是${nextEvent.title}` : ""
          }`
        : "今天没有安排",
      `${weather.isFallback ? "模拟天气" : "天气"}：${weather.condition}，${weather.temperatureC}℃，湿度${weather.humidityPercent}%`,
      weather.airQualityIndex === null
        ? null
        : `空气质量指数${weather.airQualityIndex}，${weather.airQualityLabel}`,
      weatherSuggestions[0] ?? null
    ]
      .filter(Boolean)
      .join("。");

    return {
      dateInfo,
      weather,
      events,
      nextEvent,
      summary: `${summary}。`
    };
  }
}
