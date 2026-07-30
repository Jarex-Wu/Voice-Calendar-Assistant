import { describe, expect, it, vi } from "vitest";
import type { ResolvedLocation } from "@/lib/domain/types";
import type {
  Coordinates,
  LocationProvider
} from "@/lib/location/location-provider";
import { LocationService } from "@/lib/location/location-service";
import { MockLocationProvider } from "@/lib/location/mock-location-provider";
import { NominatimLocationProvider } from "@/lib/location/nominatim-location-provider";

class RecordingLocationProvider implements LocationProvider {
  calls: Coordinates[] = [];

  async reverseGeocode(input: Coordinates): Promise<ResolvedLocation> {
    this.calls.push(input);
    return {
      city: "杭州市",
      province: "浙江省",
      country: "中国",
      countryCode: "CN",
      source: "mock",
      latitude: input.latitude,
      longitude: input.longitude,
      resolvedAt: "2026-07-29T10:00:00.000Z"
    };
  }

  async searchCity(city: string): Promise<ResolvedLocation> {
    return {
      city,
      province: "浙江省",
      country: "中国",
      countryCode: "CN",
      source: "mock",
      latitude: 30.274,
      longitude: 120.155,
      resolvedAt: "2026-07-29T10:00:00.000Z"
    };
  }
}

describe("位置 Provider 与隐私处理", () => {
  it("解析前把坐标降低到三位小数精度", async () => {
    const provider = new RecordingLocationProvider();
    const service = new LocationService(provider);
    const result = await service.resolveCity({
      latitude: 30.274085,
      longitude: 120.15507
    });
    expect(result.city).toBe("杭州市");
    expect(provider.calls).toEqual([
      { latitude: 30.274, longitude: 120.155 }
    ]);
  });

  it("相同降精度坐标会使用缓存", async () => {
    const provider = new RecordingLocationProvider();
    const service = new LocationService(provider);
    await service.resolveCity({ latitude: 30.27401, longitude: 120.15501 });
    await service.resolveCity({ latitude: 30.27402, longitude: 120.15502 });
    expect(provider.calls).toHaveLength(1);
  });

  it("拒绝超出经纬度范围的输入", async () => {
    const service = new LocationService(new MockLocationProvider());
    await expect(
      service.resolveCity({ latitude: 91, longitude: 120 })
    ).rejects.toThrow();
  });

  it("Nominatim 返回城市和省份统一结构", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          display_name: "天水街道, 拱墅区, 杭州市, 浙江省, 中国",
          address: {
            city: "拱墅区",
            state: "浙江省",
            country: "中国",
            country_code: "cn"
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as unknown as typeof fetch;
    const provider = new NominatimLocationProvider({
      baseUrl: "https://nominatim.openstreetmap.org",
      userAgent: "RLiVoiceCalendar/0.1 (test)",
      minIntervalMs: 0,
      fetchImpl: fetchMock
    });
    const result = await provider.reverseGeocode({
      latitude: 30.274,
      longitude: 120.155
    });
    expect(result).toMatchObject({
      city: "杭州市",
      province: "浙江省",
      countryCode: "CN",
      source: "nominatim"
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("Nominatim 无城市字段时明确失败", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ address: { country: "中国" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    ) as unknown as typeof fetch;
    const provider = new NominatimLocationProvider({
      baseUrl: "https://nominatim.openstreetmap.org",
      userAgent: "RLiVoiceCalendar/0.1 (test)",
      minIntervalMs: 0,
      fetchImpl: fetchMock
    });
    await expect(
      provider.reverseGeocode({ latitude: 30.274, longitude: 120.155 })
    ).rejects.toThrow("无法从当前位置识别城市");
  });

  it("Nominatim 可以将手动城市解析为坐标", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify([
          {
            lat: "23.0183568",
            lon: "113.7452332",
            display_name: "东莞市, 广东省, 中国",
            name: "东莞市",
            address: {
              city: "东莞市",
              state: "广东省",
              country: "中国",
              country_code: "cn"
            }
          }
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as unknown as typeof fetch;
    const provider = new NominatimLocationProvider({
      baseUrl: "https://nominatim.openstreetmap.org",
      userAgent: "RLiVoiceCalendar/0.1 (test)",
      minIntervalMs: 0,
      fetchImpl: fetchMock
    });
    const result = await provider.searchCity("东莞");
    expect(result).toMatchObject({
      city: "东莞市",
      latitude: 23.018,
      longitude: 113.745
    });
  });
});
