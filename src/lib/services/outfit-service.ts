import { env } from "@/lib/env";
import { buildOutfitRecommendationPrompt } from "@/lib/prompts";
import {
  extractMessageContent,
  openrouterChatCompletions,
  safeJsonParse,
  stripMarkdownCodeFence,
} from "@/lib/openrouter/client";
import { getTodayWeather } from "@/lib/services/weather-service";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type {
  OutfitOption,
  TodayOutfitResponse,
  WardrobeItem,
  WeatherSnapshot,
} from "@/lib/types";

type GeoPositionLike = {
  latitude: number;
  longitude: number;
};

function normalizeItems(raw: unknown): string[] {
  if (Array.isArray(raw) === false) return [];
  return raw
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter((v) => v.length > 0)
    .slice(0, 8);
}

function mapByName(items: WardrobeItem[]): Map<string, WardrobeItem> {
  return new Map(items.map((item) => [item.name.trim().toLowerCase(), item]));
}

function fallbackOptions(
  items: WardrobeItem[],
  count: number,
  occasion: string,
): OutfitOption[] {
  const names = items.map((i) => i.name).slice(0, Math.max(4, count * 3));
  const chunkSize = Math.max(3, Math.ceil(names.length / count));
  const out: OutfitOption[] = [];

  for (let i = 0; i < count; i += 1) {
    const chunk = names.slice(i * chunkSize, (i + 1) * chunkSize);
    out.push({
      title: `Option ${i + 1}`,
      rationale: `Fallback recommendation for ${occasion}.`,
      items: chunk,
      item_ids: [],
      item_image_urls: [],
    });
  }

  return out;
}

function getBrowserGeoPosition(): Promise<GeoPositionLike | null> {
  return new Promise((resolve) => {
    const nav = typeof navigator === "object" ? navigator : null;
    if (nav === null || typeof nav.geolocation !== "object") {
      resolve(null);
      return;
    }

    nav.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 300000 },
    );
  });
}

async function reverseGeocodeCity(input: GeoPositionLike): Promise<string | undefined> {
  const reverseUrl = new URL("https://nominatim.openstreetmap.org/reverse");
  reverseUrl.searchParams.set("format", "jsonv2");
  reverseUrl.searchParams.set("lat", String(input.latitude));
  reverseUrl.searchParams.set("lon", String(input.longitude));
  reverseUrl.searchParams.set("zoom", "10");
  reverseUrl.searchParams.set("addressdetails", "1");
  reverseUrl.searchParams.set("accept-language", "zh-CN,en");

  let res: Response;
  try {
    res = await fetch(reverseUrl.toString(), {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    });
  } catch {
    return undefined;
  }

  if (res.ok === false) {
    return undefined;
  }

  const json = (await res.json()) as {
    name?: string;
    display_name?: string;
    address?: {
      city?: string;
      town?: string;
      village?: string;
      county?: string;
      state?: string;
    };
  };

  const candidates = [
    json.address?.city,
    json.address?.town,
    json.address?.village,
    json.address?.county,
    json.address?.state,
    json.name,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }

  if (typeof json.display_name === "string" && json.display_name.trim().length > 0) {
    const firstToken = json.display_name.split(",")[0]?.trim();
    if (firstToken && firstToken.length > 0) {
      return firstToken;
    }
  }

  return undefined;
}

async function listWardrobeItems(userId: string): Promise<WardrobeItem[]> {
  const result = await supabaseBrowser
    .from(env.wardrobeTable)
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (result.error) {
    throw new Error(`Fetch wardrobe failed: ${result.error.message}`);
  }

  return (result.data || []) as WardrobeItem[];
}

async function readProfileCity(userId: string): Promise<string | undefined> {
  const result = await supabaseBrowser
    .from(env.userProfileTable)
    .select("city")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  if (result.error) {
    return undefined;
  }

  const city = result.data?.city;
  if (typeof city === "string" && city.trim().length > 0) {
    return city.trim();
  }

  return undefined;
}

async function writeProfileCity(userId: string, city: string): Promise<void> {
  const payload = {
    user_id: userId,
    city,
    updated_at: new Date().toISOString(),
  };

  await supabaseBrowser.from(env.userProfileTable).upsert(payload, {
    onConflict: "user_id",
  });
}

export async function resolveCityForUser(userId: string): Promise<string | undefined> {
  const fromProfile = await readProfileCity(userId);
  if (fromProfile) {
    return fromProfile;
  }

  const position = await getBrowserGeoPosition();
  if (position === null) {
    return undefined;
  }

  const city = await reverseGeocodeCity(position);
  if (city && city.length > 0) {
    await writeProfileCity(userId, city);
    return city;
  }

  return undefined;
}

export async function getTodayOutfitsDirect(input: {
  userId: string;
  occasion: string;
  city?: string;
  count: number;
}): Promise<TodayOutfitResponse> {
  const city = input.city?.trim() || (await resolveCityForUser(input.userId));
  if (city === undefined || city.length === 0) {
    throw new Error("City is required. Please input city or enable browser location.");
  }

  const weather = await getTodayWeather(city);
  const wardrobeItems = await listWardrobeItems(input.userId);

  const compact = wardrobeItems.map((item) => ({
    name: item.name,
    category: item.category,
    color: item.color,
    season: item.season,
    style_tags: item.style_tags || [],
    occasion_tags: item.occasion_tags || [],
    formality: item.formality,
  }));

  const prompt = buildOutfitRecommendationPrompt({
    count: input.count,
    occasion: input.occasion,
    weather,
    wardrobe: compact,
  });

  const llmResult = await openrouterChatCompletions({
    model: env.outfitModel,
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
    temperature: 0.3,
    stream: false,
  });

  const raw = stripMarkdownCodeFence(extractMessageContent(llmResult));
  const parsed = safeJsonParse(raw);
  const optionsRaw = Array.isArray(parsed.options) ? parsed.options : [];

  const byName = mapByName(wardrobeItems);

  const options: OutfitOption[] =
    optionsRaw.length > 0
      ? optionsRaw.slice(0, input.count).map((opt, index) => {
          const asObj = opt && typeof opt === "object" ? (opt as Record<string, unknown>) : {};
          const title = typeof asObj.title === "string" ? asObj.title : `Option ${index + 1}`;
          const rationale =
            typeof asObj.rationale === "string"
              ? asObj.rationale
              : `Suitable for ${input.occasion}`;

          const items = normalizeItems(asObj.items);
          const mapped = items
            .map((name) => byName.get(name.toLowerCase()))
            .filter((x): x is WardrobeItem => x !== undefined);

          return {
            title,
            rationale,
            items,
            item_ids: mapped.map((m) => m.id),
            item_image_urls: mapped
              .map((m) => m.item_image_url)
              .filter((u): u is string => typeof u === "string" && u.length > 0),
          };
        })
      : fallbackOptions(wardrobeItems, input.count, input.occasion);

  return {
    user_id: input.userId,
    occasion: input.occasion,
    city: weather.city,
    weather: weather as WeatherSnapshot,
    options,
  };
}
