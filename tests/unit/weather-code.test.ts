import { describe, expect, it } from "vitest";
import {
  airQualityLabel,
  weatherPresentation
} from "@/lib/weather/weather-code";

describe("天气图标与空气质量标签", () => {
  it.each([
    [0, true, "晴朗", "☀️"],
    [0, false, "晴朗", "🌙"],
    [2, true, "多云", "⛅"],
    [61, true, "有雨", "🌧️"],
    [95, true, "雷暴", "⛈️"]
  ])("天气代码 %s 映射为中文和图标", (code, isDay, condition, icon) => {
    expect(weatherPresentation(code, isDay)).toEqual({ condition, icon });
  });

  it.each([
    [null, "暂无数据"],
    [40, "优"],
    [80, "良"],
    [120, "敏感人群注意"],
    [180, "不健康"],
    [250, "很不健康"],
    [350, "危险"]
  ])("AQI %s 映射为 %s", (aqi, label) => {
    expect(airQualityLabel(aqi)).toBe(label);
  });
});
