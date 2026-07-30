import type { WeatherResult } from "@/lib/domain/types";
import type { WeatherProvider } from "@/lib/weather/weather-provider";

type Coordinates = {
  latitude: number;
  longitude: number;
};

type CacheEntry = {
  value: WeatherResult;
  expiresAt: number;
};

const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;

export class WeatherService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly provider: WeatherProvider,
    private readonly fallbackProvider?: WeatherProvider
  ) {}

  async getWeather(
    date: string,
    city?: string,
    coordinates?: Coordinates
  ): Promise<WeatherResult> {
    const input = {
      date,
      city,
      latitude: coordinates?.latitude,
      longitude: coordinates?.longitude
    };
    const key = [
      date,
      city ?? "",
      coordinates?.latitude?.toFixed(2) ?? "",
      coordinates?.longitude?.toFixed(2) ?? ""
    ].join("|");
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    let result: WeatherResult;
    try {
      result = await this.provider.getDailyForecast(input);
    } catch (error) {
      if (!this.fallbackProvider) throw error;
      result = {
        ...(await this.fallbackProvider.getDailyForecast(input)),
        isFallback: true
      };
    }
    this.cache.set(key, {
      value: result,
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS
    });
    return result;
  }

  getSuggestions(result: {
    precipitationProbability: number;
    maxTemperatureC: number;
    minTemperatureC: number;
    humidityPercent: number;
    windSpeedKph: number;
    airQualityIndex?: number | null;
    uvIndex?: number | null;
  }): string[] {
    const suggestions: string[] = [];
    if (result.precipitationProbability >= 40) {
      suggestions.push("可能有雨，建议带伞");
    }
    if (result.maxTemperatureC >= 30) {
      suggestions.push("天气偏热，注意防晒和补水");
    }
    if (result.minTemperatureC <= 8) {
      suggestions.push("气温较低，建议增加衣物");
    }
    if (result.humidityPercent <= 35) {
      suggestions.push("空气偏干，注意补水");
    }
    if (result.windSpeedKph >= 30) {
      suggestions.push("风力较强，户外活动请注意安全");
    }
    if ((result.airQualityIndex ?? 0) >= 101) {
      suggestions.push("空气质量欠佳，敏感人群建议减少长时间户外活动");
    }
    if ((result.uvIndex ?? 0) >= 6) {
      suggestions.push("紫外线较强，外出建议做好防晒");
    }
    return suggestions;
  }
}
