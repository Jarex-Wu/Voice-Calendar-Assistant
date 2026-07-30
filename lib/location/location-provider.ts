import type { ResolvedLocation } from "@/lib/domain/types";

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export interface LocationProvider {
  reverseGeocode(input: Coordinates): Promise<ResolvedLocation>;
  searchCity(city: string): Promise<ResolvedLocation>;
}
