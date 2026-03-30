import { env } from "@/lib/env";
import {
  buildFlatLayPrompt,
  buildItemCutoutPrompt,
  buildVisionAnalyzePrompt,
} from "@/lib/prompts";
import {
  doubaoChatCompletions,
  doubaoImageGenerations,
  extractDoubaoImageRef,
} from "@/lib/doubao/client";
import {
  extractMessageContent,
  openrouterChatCompletions,
  safeJsonParse,
  stripMarkdownCodeFence,
} from "@/lib/openrouter/client";
import { blobToDataUri, cutoutByBbox, fileToDataUri } from "@/lib/services/image-cutout";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { WardrobeImportResponse, WardrobeItem } from "@/lib/types";

type VisionItem = {
  id?: number | string;
  name?: string;
  category?: string;
  color?: string;
  season?: string;
  style_tags?: string[];
  occasion_tags?: string[];
  material?: string;
  formality?: string;
  confidence?: number;
  bbox?: Record<string, unknown>;
};

type ParsedVisionItem = {
  source_id: number;
  name: string;
  category: string;
  color: string | null;
  season: string | null;
  style_tags: string[];
  occasion_tags: string[];
  material: string | null;
  formality: string | null;
  confidence: number | null;
  bbox: Record<string, number> | null;
};

const SOURCE_MAX_BYTES = 2 * 1024 * 1024;
const SOURCE_MIN_QUALITY = 0.55;
const SOURCE_MAX_DIMENSION = 1800;

export type VisionImportStep =
  | "source_compressing"
  | "source_compressed"
  | "source_uploading"
  | "source_uploaded"
  | "recognizing"
  | "recognized"
  | "flat_lay_generating"
  | "flat_lay_generated"
  | "item_saving"
  | "item_saved";

export type VisionImportProgress = {
  step: VisionImportStep;
  file_name: string;
  timestamp: string;
  item_id?: number;
  item_name?: string;
  elapsed_ms?: number;
  detail?: string;
};

type AnalyzeAndImportInput = {
  userId: string;
  sourceFile: File;
  onProgress?: (event: VisionImportProgress) => void;
};

function emitProgress(
  onProgress: AnalyzeAndImportInput["onProgress"],
  event: Omit<VisionImportProgress, "timestamp">,
): void {
  if (typeof onProgress !== "function") {
    return;
  }

  onProgress({
    ...event,
    timestamp: new Date().toISOString(),
  });
}

function sanitizeFileName(name: string): string {
  const normalized = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "item";
}

function normalizeList(raw: unknown): string[] {
  if (Array.isArray(raw) === false) {
    return [];
  }

  return raw
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((value) => value.length > 0)
    .slice(0, 12);
}

function normalizeBbox(raw: unknown): Record<string, number> | null {
  if (raw === null || raw === undefined || typeof raw !== "object") {
    return null;
  }

  const obj = raw as Record<string, unknown>;
  const x = Number(obj.x ?? 0);
  const y = Number(obj.y ?? 0);
  const w = Number(obj.w ?? 1);
  const h = Number(obj.h ?? 1);

  if (Number.isFinite(x) === false) return null;
  if (Number.isFinite(y) === false) return null;
  if (Number.isFinite(w) === false) return null;
  if (Number.isFinite(h) === false) return null;

  return { x, y, w, h };
}

function parseDataUri(uri: string): { mime: string; base64: string } | null {
  if (uri.startsWith("data:") === false) {
    return null;
  }

  const comma = uri.indexOf(",");
  if (comma < 0) {
    return null;
  }

  const header = uri.slice(0, comma);
  const base64 = uri.slice(comma + 1);
  const mime = header.replace("data:", "").replace(";base64", "") || "image/png";

  return { mime, base64 };
}

function bytesToText(bytes: number): string {
  if (bytes < 1024) {
    return `${String(bytes)}B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)}KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

function toJpegFileName(name: string): string {
  const index = name.lastIndexOf(".");
  const base = index > 0 ? name.slice(0, index) : name;
  return `${base || "image"}.jpg`;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);

  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Load source image failed"));
    };
    image.src = url;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        reject(new Error("Compress source image failed"));
      },
      "image/jpeg",
      quality,
    );
  });
}

async function compressSourceImageIfNeeded(file: File): Promise<File> {
  if (file.size <= SOURCE_MAX_BYTES) {
    return file;
  }

  if (file.type.startsWith("image/") === false) {
    return file;
  }

  const image = await loadImageFromFile(file);
  const maxSide = Math.max(image.naturalWidth, image.naturalHeight);
  const baseScale = maxSide > SOURCE_MAX_DIMENSION ? SOURCE_MAX_DIMENSION / maxSide : 1;

  let targetWidth = Math.max(1, Math.round(image.naturalWidth * baseScale));
  let targetHeight = Math.max(1, Math.round(image.naturalHeight * baseScale));

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    return file;
  }

  let bestBlob: Blob | null = null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

    for (let quality = 0.9; quality >= SOURCE_MIN_QUALITY; quality -= 0.1) {
      const blob = await canvasToJpegBlob(canvas, Number(quality.toFixed(2)));

      if (bestBlob === null || blob.size < bestBlob.size) {
        bestBlob = blob;
      }

      if (blob.size <= SOURCE_MAX_BYTES) {
        return new File([blob], toJpegFileName(file.name), {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
      }
    }

    if (targetWidth <= 720 || targetHeight <= 720) {
      break;
    }

    targetWidth = Math.max(720, Math.round(targetWidth * 0.85));
    targetHeight = Math.max(720, Math.round(targetHeight * 0.85));
  }

  if (bestBlob === null) {
    return file;
  }

  return new File([bestBlob], toJpegFileName(file.name), {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}

async function dataUriToBlob(dataUri: string): Promise<Blob> {
  const parsed = parseDataUri(dataUri);
  if (parsed) {
    const bytes = atob(parsed.base64);
    const buffer = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) {
      buffer[i] = bytes.charCodeAt(i);
    }
    return new Blob([buffer], { type: parsed.mime });
  }

  const res = await fetch(dataUri, { cache: "no-store" });
  if (res.ok === false) {
    throw new Error(`Download generated image failed: ${res.status}`);
  }

  return res.blob();
}

function toSafeSourceId(raw: number | string | undefined, fallback: number): number {
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return fallback;
}

function toParsedVisionItem(raw: VisionItem, index: number): ParsedVisionItem {
  const sourceId = toSafeSourceId(raw.id, index + 1);
  const name = typeof raw.name === "string" && raw.name.trim().length > 0
    ? raw.name.trim()
    : `item-${sourceId}`;
  const category = typeof raw.category === "string" && raw.category.trim().length > 0
    ? raw.category.trim()
    : "unknown";

  const confidenceRaw = Number(raw.confidence ?? 0);
  const confidence = Number.isFinite(confidenceRaw)
    ? Math.max(0, Math.min(1, confidenceRaw))
    : null;

  return {
    source_id: sourceId,
    name,
    category,
    color: typeof raw.color === "string" ? raw.color : null,
    season: typeof raw.season === "string" ? raw.season : null,
    style_tags: normalizeList(raw.style_tags),
    occasion_tags: normalizeList(raw.occasion_tags),
    material: typeof raw.material === "string" ? raw.material : null,
    formality: typeof raw.formality === "string" ? raw.formality : null,
    confidence,
    bbox: normalizeBbox(raw.bbox),
  };
}

async function getStoragePublicUrl(path: string): Promise<string> {
  const res = supabaseBrowser.storage.from(env.wardrobeBucket).getPublicUrl(path);
  return res.data.publicUrl;
}

async function uploadSourceImage(userId: string, sourceFile: File): Promise<{ path: string; url: string }> {
  const fileName = `${Date.now()}-${sanitizeFileName(sourceFile.name)}`;
  const sourcePath = `${userId}/sources/${fileName}`;

  const uploaded = await supabaseBrowser.storage
    .from(env.wardrobeBucket)
    .upload(sourcePath, sourceFile, {
      upsert: false,
      contentType: sourceFile.type || "image/jpeg",
    });

  if (uploaded.error) {
    throw new Error(`Upload source image failed: ${uploaded.error.message}`);
  }

  const sourceUrl = await getStoragePublicUrl(sourcePath);
  return { path: sourcePath, url: sourceUrl };
}

async function uploadItemImage(input: {
  userId: string;
  sourceId: number;
  itemName: string;
  imageBlob: Blob;
}): Promise<{ path: string; url: string }> {
  const itemPath =
    `${input.userId}/cutouts/` +
    `${Date.now()}-${input.sourceId}-${sanitizeFileName(input.itemName)}.png`;

  const uploaded = await supabaseBrowser.storage
    .from(env.wardrobeBucket)
    .upload(itemPath, input.imageBlob, {
      upsert: false,
      contentType: "image/png",
    });

  if (uploaded.error) {
    throw new Error(`Upload cutout failed: ${uploaded.error.message}`);
  }

  const itemUrl = await getStoragePublicUrl(itemPath);
  return { path: itemPath, url: itemUrl };
}

async function analyzeItemsWithDoubao(sourceDataUri: string): Promise<{ summary: string; items: ParsedVisionItem[]; rawText: string }> {
  const prompt = buildVisionAnalyzePrompt();

  const result = await doubaoChatCompletions({
    model: env.doubaoVisionModel,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: sourceDataUri } },
        ],
      },
    ],
    response_format: { type: "json_object" },
    temperature: 0.1,
    stream: false,
  });

  console.log("Doubao vision analyze raw result:", result);
  const rawText = stripMarkdownCodeFence(extractMessageContent(result));
  const parsed = safeJsonParse(rawText);
  const summary = typeof parsed.summary === "string" ? parsed.summary : "";
  const rawItems = Array.isArray(parsed.items) ? (parsed.items as VisionItem[]) : [];
  const items = rawItems.map((item, index) => toParsedVisionItem(item, index));

  return { summary, items, rawText };
}

async function analyzeItemsWithOpenRouterFallback(sourceDataUri: string): Promise<{ summary: string; items: ParsedVisionItem[]; rawText: string }> {
  const prompt = buildVisionAnalyzePrompt();

  const llm = await openrouterChatCompletions({
    model: env.visionModel,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: sourceDataUri } },
        ],
      },
    ],
    response_format: { type: "json_object" },
    temperature: 0.2,
    stream: false,
  });

  const rawText = stripMarkdownCodeFence(extractMessageContent(llm));
  const parsed = safeJsonParse(rawText);
  const summary = typeof parsed.summary === "string" ? parsed.summary : "";
  const rawItems = Array.isArray(parsed.items) ? (parsed.items as VisionItem[]) : [];
  const items = rawItems.map((item, index) => toParsedVisionItem(item, index));

  return { summary, items, rawText };
}

async function cutoutAndFlatLayWithDoubao(input: {
  sourceDataUri: string;
  item: ParsedVisionItem;
}): Promise<Blob> {
  const cutoutPrompt = buildItemCutoutPrompt({
    rawItemsJson: JSON.stringify({
      target_id: input.item.source_id,
      items: [
        {
          id: input.item.source_id,
          name: input.item.name,
          category: input.item.category,
          color: input.item.color,
          season: input.item.season,
          style_tags: input.item.style_tags,
          occasion_tags: input.item.occasion_tags,
          material: input.item.material,
          formality: input.item.formality,
          confidence: input.item.confidence,
          bbox: input.item.bbox,
        },
      ],
    }),
  });

  const cutoutResult = await doubaoImageGenerations({
    model: env.doubaoImageModel,
    prompt: cutoutPrompt,
    image: input.sourceDataUri,
    size: "1024x1024",
    response_format: "b64_json",
    steps: 25,
  });

  const cutoutImageRef = extractDoubaoImageRef(cutoutResult);
  if (!cutoutImageRef) {
    throw new Error("Doubao cutout returned no image");
  }

  const flatLayPrompt = buildFlatLayPrompt({
    itemName: input.item.name,
    category: input.item.category,
  });

  const flatLayResult = await doubaoImageGenerations({
    model: env.doubaoImageModel,
    prompt: flatLayPrompt,
    image: cutoutImageRef,
    size: "1024x1024",
    response_format: "b64_json",
  });

  const flatLayRef = extractDoubaoImageRef(flatLayResult) || cutoutImageRef;
  return dataUriToBlob(flatLayRef);
}

async function cutoutWithLocalFallback(input: {
  sourceFile: File;
  item: ParsedVisionItem;
}): Promise<Blob> {
  const localCutout = await cutoutByBbox({
    imageFile: input.sourceFile,
    bbox: input.item.bbox,
  });

  try {
    const localCutoutDataUri = await blobToDataUri(localCutout);
    const flatLayPrompt = buildFlatLayPrompt({
      itemName: input.item.name,
      category: input.item.category,
    });

    const flatLayResult = await doubaoImageGenerations({
      model: env.doubaoImageModel,
      prompt: flatLayPrompt,
      image: localCutoutDataUri,
      size: "1024x1024",
      response_format: "b64_json",
    });

    const flatLayRef = extractDoubaoImageRef(flatLayResult);
    if (!flatLayRef) {
      return localCutout;
    }

    return dataUriToBlob(flatLayRef);
  } catch {
    return localCutout;
  }
}

export async function analyzeAndImportFromFile(input: AnalyzeAndImportInput): Promise<WardrobeImportResponse> {
  const fileName = input.sourceFile.name;

  emitProgress(input.onProgress, {
    step: "source_compressing",
    file_name: fileName,
  });

  const compressStartedAt = Date.now();

  let sourceFileForPipeline = input.sourceFile;
  try {
    sourceFileForPipeline = await compressSourceImageIfNeeded(input.sourceFile);

    emitProgress(input.onProgress, {
      step: "source_compressed",
      file_name: fileName,
      elapsed_ms: Date.now() - compressStartedAt,
      detail:
        `${bytesToText(input.sourceFile.size)} -> ` +
        `${bytesToText(sourceFileForPipeline.size)}`,
    });
  } catch {
    sourceFileForPipeline = input.sourceFile;

    emitProgress(input.onProgress, {
      step: "source_compressed",
      file_name: fileName,
      elapsed_ms: Date.now() - compressStartedAt,
      detail: "压缩失败，使用原图",
    });
  }

  emitProgress(input.onProgress, {
    step: "source_uploading",
    file_name: fileName,
  });

  const uploadStartedAt = Date.now();
  const uploadedSource = await uploadSourceImage(input.userId, sourceFileForPipeline);

  emitProgress(input.onProgress, {
    step: "source_uploaded",
    file_name: fileName,
    elapsed_ms: Date.now() - uploadStartedAt,
  });

  const sourceDataUri = await fileToDataUri(sourceFileForPipeline);

  let summary = "";
  let rawText = "";
  let parsedItems: ParsedVisionItem[] = [];
  let modelUsed = env.doubaoVisionModel;

  emitProgress(input.onProgress, {
    step: "recognizing",
    file_name: fileName,
  });

  const recognizingStartedAt = Date.now();

  try {
    const analyzed = await analyzeItemsWithDoubao(sourceDataUri);
    summary = analyzed.summary;
    rawText = analyzed.rawText;
    parsedItems = analyzed.items;

    emitProgress(input.onProgress, {
      step: "recognized",
      file_name: fileName,
      elapsed_ms: Date.now() - recognizingStartedAt,
      detail: `识别数量: ${String(parsedItems.length)}`,
    });
  } catch {
    const fallback = await analyzeItemsWithOpenRouterFallback(sourceDataUri);
    summary = fallback.summary;
    rawText = fallback.rawText;
    parsedItems = fallback.items;
    modelUsed = env.visionModel;

    emitProgress(input.onProgress, {
      step: "recognized",
      file_name: fileName,
      elapsed_ms: Date.now() - recognizingStartedAt,
      detail: `识别数量: ${String(parsedItems.length)} (已回退模型)`,
    });
  }

  const insertedItems: WardrobeItem[] = [];
  const idImageMap: Array<{ id: number; name: string; item_image_url: string }> = [];

  for (const item of parsedItems) {
    emitProgress(input.onProgress, {
      step: "flat_lay_generating",
      file_name: fileName,
      item_id: item.source_id,
      item_name: item.name,
    });

    const flatLayStartedAt = Date.now();

    let finalItemBlob: Blob;
    try {
      finalItemBlob = await cutoutAndFlatLayWithDoubao({
        sourceDataUri,
        item,
      });

      emitProgress(input.onProgress, {
        step: "flat_lay_generated",
        file_name: fileName,
        item_id: item.source_id,
        item_name: item.name,
        elapsed_ms: Date.now() - flatLayStartedAt,
      });
    } catch {
      finalItemBlob = await cutoutWithLocalFallback({
        sourceFile: sourceFileForPipeline,
        item,
      });

      emitProgress(input.onProgress, {
        step: "flat_lay_generated",
        file_name: fileName,
        item_id: item.source_id,
        item_name: item.name,
        elapsed_ms: Date.now() - flatLayStartedAt,
        detail: "已使用本地裁剪兜底",
      });
    }

    emitProgress(input.onProgress, {
      step: "item_saving",
      file_name: fileName,
      item_id: item.source_id,
      item_name: item.name,
    });

    const savingStartedAt = Date.now();

    const imageUploaded = await uploadItemImage({
      userId: input.userId,
      sourceId: item.source_id,
      itemName: item.name,
      imageBlob: finalItemBlob,
    });

    idImageMap.push({
      id: item.source_id,
      name: item.name,
      item_image_url: imageUploaded.url,
    });

    const insertPayload = {
      user_id: input.userId,
      name: item.name,
      category: item.category,
      color: item.color,
      season: item.season,
      style_tags: item.style_tags,
      occasion_tags: item.occasion_tags,
      material: item.material,
      formality: item.formality,
      confidence: item.confidence,
      source_image_url: uploadedSource.url,
      item_image_url: imageUploaded.url,
      source_bbox: item.bbox,
    };

    const inserted = await supabaseBrowser
      .from(env.wardrobeTable)
      .insert(insertPayload)
      .select("*")
      .single();

    if (inserted.error) {
      throw new Error(`Insert wardrobe item failed: ${inserted.error.message}`);
    }

    if (inserted.data) {
      insertedItems.push(inserted.data as WardrobeItem);
    }

    emitProgress(input.onProgress, {
      step: "item_saved",
      file_name: fileName,
      item_id: item.source_id,
      item_name: item.name,
      elapsed_ms: Date.now() - savingStartedAt,
    });
  }

  const outputTrace = {
    recognized_json: safeJsonParse(rawText),
    id_matched_flat_images: idImageMap,
  };

  return {
    user_id: input.userId,
    summary,
    saved_count: insertedItems.length,
    items: insertedItems,
    raw_text: JSON.stringify(outputTrace),
    model: modelUsed,
  };
}
