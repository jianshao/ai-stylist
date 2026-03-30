function readEnv(value: string | undefined, fallback: string): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return fallback;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

const placeholderSupabaseUrl = "http://127.0.0.1:54321";
const placeholderSupabaseAnonKey = "placeholder-anon-key";

export const env = {
  supabaseUrl: readEnv(process.env.NEXT_PUBLIC_SUPABASE_URL, placeholderSupabaseUrl),
  supabaseAnonKey: readEnv(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    placeholderSupabaseAnonKey,
  ),
  wardrobeTable: readEnv(process.env.NEXT_PUBLIC_WARDROBE_TABLE, "wardrobe_items"),
  userProfileTable: readEnv(process.env.NEXT_PUBLIC_USER_PROFILE_TABLE, "user_profiles"),
  wardrobeBucket: readEnv(process.env.NEXT_PUBLIC_WARDROBE_BUCKET, "wardrobe-items"),
  avatarBucket: readEnv(process.env.NEXT_PUBLIC_AVATAR_BUCKET, "avatars"),

  openrouterApiKey: readEnv(process.env.NEXT_PUBLIC_OPENROUTER_API_KEY, ""),
  openrouterBaseUrl: trimTrailingSlash(
    readEnv(process.env.NEXT_PUBLIC_OPENROUTER_BASE_URL, "https://openrouter.ai/api/v1"),
  ),
  outfitModel: readEnv(
    process.env.NEXT_PUBLIC_OUTFIT_LLM_MODEL || process.env.NEXT_PUBLIC_OPENROUTER_MODEL,
    "google/gemini-2.5-flash",
  ),
  visionModel: readEnv(
    process.env.NEXT_PUBLIC_VISION_MODEL || process.env.NEXT_PUBLIC_OPENROUTER_MODEL,
    "google/gemini-2.5-flash",
  ),
  imageModel: readEnv(
    process.env.NEXT_PUBLIC_IMAGE_GEN_MODEL,
    "google/gemini-2.5-flash-image-preview",
  ),
  openrouterAppName: readEnv(
    process.env.NEXT_PUBLIC_OPENROUTER_APP_NAME,
    "ai-stylist-agent-frontend",
  ),
  openrouterAppUrl: readEnv(process.env.NEXT_PUBLIC_OPENROUTER_APP_URL, ""),

  doubaoApiKey: readEnv(process.env.NEXT_PUBLIC_DOUBAO_API_KEY, ""),
  doubaoBaseUrl: trimTrailingSlash(
    readEnv(process.env.NEXT_PUBLIC_DOUBAO_BASE_URL, "https://ark.cn-beijing.volces.com/api/v3"),
  ),
  doubaoVisionModel: readEnv(process.env.NEXT_PUBLIC_DOUBAO_VISION_MODEL, ""),
  doubaoImageModel: readEnv(process.env.NEXT_PUBLIC_DOUBAO_IMAGE_MODEL, ""),
};

export function getMissingRuntimeEnvKeys(): string[] {
  const missing: string[] = [];

  if (env.supabaseUrl === placeholderSupabaseUrl) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (env.supabaseAnonKey === placeholderSupabaseAnonKey) {
    missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  if (env.openrouterApiKey.length === 0) {
    missing.push("NEXT_PUBLIC_OPENROUTER_API_KEY");
  }
  if (env.doubaoApiKey.length === 0) {
    missing.push("NEXT_PUBLIC_DOUBAO_API_KEY");
  }
  if (env.doubaoVisionModel.length === 0) {
    missing.push("NEXT_PUBLIC_DOUBAO_VISION_MODEL");
  }
  if (env.doubaoImageModel.length === 0) {
    missing.push("NEXT_PUBLIC_DOUBAO_IMAGE_MODEL");
  }

  return missing;
}
