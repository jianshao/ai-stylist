export type WardrobeItem = {
  id: string | number;
  user_id: string;
  name: string;
  category: string;
  color?: string | null;
  season?: string | null;
  style_tags?: string[];
  occasion_tags?: string[];
  material?: string | null;
  formality?: string | null;
  confidence?: number | null;
  source_image_url?: string | null;
  item_image_url?: string | null;
  source_bbox?: Record<string, number> | null;
  created_at?: string | null;
};

export type WardrobeImportResponse = {
  user_id: string;
  summary: string;
  saved_count: number;
  items: WardrobeItem[];
  raw_text: string;
  model: string;
};

export type WeatherSnapshot = {
  date: string;
  city: string;
  condition: string;
  temperature_c: number;
  temperature_max_c?: number | null;
  temperature_min_c?: number | null;
  precipitation_probability?: number | null;
};

export type OutfitOption = {
  title: string;
  rationale: string;
  items: string[];
  item_ids: Array<string | number>;
  item_image_urls: string[];
};

export type TodayOutfitResponse = {
  user_id: string;
  occasion: string;
  city: string;
  weather: WeatherSnapshot;
  options: OutfitOption[];
};

export type RenderPreviewRequest = {
  title: string;
  rationale: string;
  items: string[];
  item_image_urls: string[];
};

export type RenderPreviewResponse = {
  model: string;
  prompt: string;
  image_base64?: string | null;
  mime_type?: string | null;
  data_url?: string | null;
  text?: string | null;
};

export type GraphNodeStatus = "idle" | "running" | "success" | "error";

export type GraphTraceNode = {
  name: "import" | "recommend" | "render";
  status: GraphNodeStatus;
  startedAt?: string;
  endedAt?: string;
  message?: string;
};

export type StylistRunInput = {
  userId: string;
  occasion: string;
  city?: string;
  count: number;
  sourceFile?: File | null;
  autoRenderFirst?: boolean;
};

export type StylistRunResult = {
  importResult: WardrobeImportResponse | null;
  todayOutfits: TodayOutfitResponse | null;
  renderResult: RenderPreviewResponse | null;
  trace: GraphTraceNode[];
  warnings: string[];
  error?: string;
};

export type SessionUser = {
  id: string;
  email?: string;
  avatar_url?: string;
  avatar_path?: string;
};
