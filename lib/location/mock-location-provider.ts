import type { ResolvedLocation } from "@/lib/domain/types";
import type {
  Coordinates,
  LocationProvider
} from "@/lib/location/location-provider";

export class MockLocationProvider implements LocationProvider {
  constructor(
    private readonly city = "上海市",
    private readonly shouldFail = false
  ) {}

  async reverseGeocode(input: Coordinates): Promise<ResolvedLocation> {
    if (this.shouldFail) {
      throw new Error("模拟城市解析失败");
    }
    return {
      city: this.city,
      province: "上海市",
      country: "中国",
      countryCode: "CN",
      source: "mock",
      latitude: input.latitude,
      longitude: input.longitude,
      resolvedAt: new Date().toISOString()
    };
  }

  async searchCity(city: string): Promise<ResolvedLocation> {
    if (this.shouldFail) {
      throw new Error("模拟城市解析失败");
    }
    return {
      city,
      province: null,
      country: "中国",
      countryCode: "CN",
      source: "mock",
      latitude: 31.23,
      longitude: 121.47,
      resolvedAt: new Date().toISOString()
    };
  }
}
