import { describe, expect, it } from "vitest";
import { MockWeatherProvider } from "@/lib/weather/mock-weather-provider";
import { WeatherService } from "@/lib/weather/weather-service";

describe("Mock Weather Provider 和生活建议", () => {
  const service = new WeatherService(new MockWeatherProvider());

  it("返回统一天气结构", async () => {
    const weather = await service.getWeather("2026-07-29", "上海");
    expect(weather.locationName).toBe("上海");
    expect(weather.date).toBe("2026-07-29");
    expect(weather.condition).toBeTruthy();
  });

  it("高温时提示防晒补水", () => {
    const suggestions = service.getSuggestions({
      precipitationProbability: 10,
      maxTemperatureC: 32,
      minTemperatureC: 24,
      humidityPercent: 60,
      windSpeedKph: 5
    });
    expect(suggestions.join("")).toContain("防晒");
  });

  it("降雨概率高时提示带伞", () => {
    const suggestions = service.getSuggestions({
      precipitationProbability: 60,
      maxTemperatureC: 25,
      minTemperatureC: 18,
      humidityPercent: 60,
      windSpeedKph: 5
    });
    expect(suggestions.join("")).toContain("带伞");
  });

  it("低温时提示增加衣物", () => {
    const suggestions = service.getSuggestions({
      precipitationProbability: 10,
      maxTemperatureC: 10,
      minTemperatureC: 5,
      humidityPercent: 60,
      windSpeedKph: 5
    });
    expect(suggestions.join("")).toContain("增加衣物");
  });

  it("Provider 失败时拒绝编造天气", async () => {
    const failed = new WeatherService(new MockWeatherProvider(true));
    await expect(failed.getWeather("2026-07-29")).rejects.toThrow(
      "天气服务暂时不可用"
    );
  });

  it("AQI 较高时提示敏感人群减少户外活动", () => {
    const suggestions = service.getSuggestions({
      precipitationProbability: 10,
      maxTemperatureC: 25,
      minTemperatureC: 18,
      humidityPercent: 60,
      windSpeedKph: 5,
      airQualityIndex: 130,
      uvIndex: 2
    });
    expect(suggestions.join("")).toContain("敏感人群");
  });

  it("紫外线较强时提示防晒", () => {
    const suggestions = service.getSuggestions({
      precipitationProbability: 10,
      maxTemperatureC: 25,
      minTemperatureC: 18,
      humidityPercent: 60,
      windSpeedKph: 5,
      airQualityIndex: 30,
      uvIndex: 7
    });
    expect(suggestions.join("")).toContain("紫外线");
  });
});
