import { DateTime } from "luxon";
import type {
  WeatherForecastDay,
  WeatherResult
} from "@/lib/domain/types";
import type { LocationInput, WeatherProvider } from "@/lib/weather/weather-provider";

export class MockWeatherProvider implements WeatherProvider {
  constructor(private readonly shouldFail = false) {}

  private result(input: LocationInput): WeatherResult {
    if (this.shouldFail) {
      throw new Error("天气服务暂时不可用");
    }
    const conditions = [
      { condition: "多云", weatherCode: 2, icon: "⛅", low: 24, high: 31, rain: 35 },
      { condition: "阵雨", weatherCode: 80, icon: "🌦️", low: 25, high: 30, rain: 62 },
      { condition: "雷阵雨", weatherCode: 95, icon: "⛈️", low: 24, high: 29, rain: 74 },
      { condition: "阴", weatherCode: 3, icon: "☁️", low: 24, high: 30, rain: 38 },
      { condition: "晴", weatherCode: 0, icon: "☀️", low: 25, high: 33, rain: 12 },
      { condition: "晴间多云", weatherCode: 1, icon: "🌤️", low: 26, high: 34, rain: 18 },
      { condition: "小雨", weatherCode: 61, icon: "🌧️", low: 25, high: 31, rain: 55 }
    ];
    const baseDate = DateTime.fromISO(input.date);
    const forecast: WeatherForecastDay[] = conditions.map((day, index) => ({
      date: baseDate.plus({ days: index }).toISODate() ?? input.date,
      condition: day.condition,
      weatherCode: day.weatherCode,
      icon: day.icon,
      minTemperatureC: day.low,
      maxTemperatureC: day.high,
      precipitationProbability: day.rain
    }));
    return {
      locationName: input.city ?? "上海",
      date: input.date,
      condition: "多云",
      weatherCode: 2,
      icon: "⛅",
      isDay: true,
      temperatureC: 27,
      apparentTemperatureC: 29,
      minTemperatureC: 24,
      maxTemperatureC: 31,
      precipitationProbability: 35,
      precipitationMm: 0,
      humidityPercent: 68,
      windSpeedKph: 12,
      airQualityIndex: 42,
      airQualityLabel: "优",
      pm25: 12,
      pm10: 24,
      uvIndex: 5,
      provider: "mock",
      isFallback: false,
      dataUpdatedAt: DateTime.now().toISO() ?? "",
      forecast
    };
  }

  async getCurrentWeather(input: LocationInput): Promise<WeatherResult> {
    return this.result(input);
  }

  async getDailyForecast(input: LocationInput): Promise<WeatherResult> {
    return this.result(input);
  }
}
