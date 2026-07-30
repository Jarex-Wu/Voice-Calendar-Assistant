export type WeatherPresentation = {
  condition: string;
  icon: string;
};

export function weatherPresentation(
  code: number,
  isDay = true
): WeatherPresentation {
  if (code === 0) return { condition: "晴朗", icon: isDay ? "☀️" : "🌙" };
  if (code === 1) return { condition: "大致晴朗", icon: isDay ? "🌤️" : "🌙" };
  if (code === 2) return { condition: "多云", icon: "⛅" };
  if (code === 3) return { condition: "阴天", icon: "☁️" };
  if (code === 45 || code === 48) return { condition: "有雾", icon: "🌫️" };
  if (code >= 51 && code <= 57) {
    return { condition: "毛毛雨", icon: "🌦️" };
  }
  if (code >= 61 && code <= 67) return { condition: "有雨", icon: "🌧️" };
  if (code >= 71 && code <= 77) return { condition: "有雪", icon: "🌨️" };
  if (code >= 80 && code <= 82) return { condition: "阵雨", icon: "🌦️" };
  if (code === 85 || code === 86) return { condition: "阵雪", icon: "🌨️" };
  if (code >= 95) return { condition: "雷暴", icon: "⛈️" };
  return { condition: "天气变化", icon: "🌥️" };
}

export function airQualityLabel(aqi: number | null): string {
  if (aqi === null) return "暂无数据";
  if (aqi <= 50) return "优";
  if (aqi <= 100) return "良";
  if (aqi <= 150) return "敏感人群注意";
  if (aqi <= 200) return "不健康";
  if (aqi <= 300) return "很不健康";
  return "危险";
}
