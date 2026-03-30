import { format } from "date-fns";

import type { WeatherSnapshot } from "@/lib/types";

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

async function geocodeCity(city: string) {
  const res = await fetch(`${GEO_URL}?name=${encodeURIComponent(city)}&count=1`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Geocode failed: ${res.status}`);
  }
  const data = (await res.json()) as {
    results?: Array<{ name: string; latitude: number; longitude: number }>;
  };
  if (!data.results || data.results.length === 0) {
    throw new Error(`Cannot geocode city: ${city}`);
  }
  return data.results[0];
}

function weatherCodeToText(code: number): string {
  const mapping: Record<number, string> = {
    0: "clear",
    1: "mainly clear",
    2: "partly cloudy",
    3: "overcast",
    45: "fog",
    48: "rime fog",
    51: "light drizzle",
    53: "moderate drizzle",
    55: "dense drizzle",
    61: "slight rain",
    63: "moderate rain",
    65: "heavy rain",
    71: "slight snow",
    73: "moderate snow",
    75: "heavy snow",
    80: "rain showers",
    95: "thunderstorm",
  };
  return mapping[code] || `weather_code_${code}`;
}

export async function getTodayWeather(city: string): Promise<WeatherSnapshot> {
  const geo = await geocodeCity(city);
  const params = new URLSearchParams({
    latitude: String(geo.latitude),
    longitude: String(geo.longitude),
    current: "temperature_2m,weather_code",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "1",
  });

  const res = await fetch(`${FORECAST_URL}?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Weather failed: ${res.status}`);
  }

  const data = (await res.json()) as {
    current?: { temperature_2m?: number; weather_code?: number };
    daily?: {
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
    };
  };

  const current = data.current || {};
  const daily = data.daily || {};

  return {
    date: format(new Date(), "yyyy-MM-dd"),
    city: geo.name,
    condition: weatherCodeToText(Number(current.weather_code ?? -1)),
    temperature_c: Number(current.temperature_2m ?? 0),
    temperature_max_c: daily.temperature_2m_max?.[0] ?? null,
    temperature_min_c: daily.temperature_2m_min?.[0] ?? null,
    precipitation_probability:
      daily.precipitation_probability_max?.[0] != null
        ? Number(daily.precipitation_probability_max[0]) / 100
        : null,
  };
}
