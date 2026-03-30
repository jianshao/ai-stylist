import { Annotation, StateGraph } from "@langchain/langgraph/web";

import { getTodayOutfitsDirect } from "@/lib/services/outfit-service";
import { renderOutfitDirect } from "@/lib/services/render-service";
import { analyzeAndImportFromFile } from "@/lib/services/vision-service";
import type {
  GraphTraceNode,
  RenderPreviewResponse,
  StylistRunInput,
  StylistRunResult,
  TodayOutfitResponse,
  WardrobeImportResponse,
} from "@/lib/types";

const TRACE_ORDER: GraphTraceNode["name"][] = ["import", "recommend", "render"];

function initTrace(): GraphTraceNode[] {
  return TRACE_ORDER.map((name) => ({ name, status: "idle" }));
}

function updateTrace(
  trace: GraphTraceNode[],
  name: GraphTraceNode["name"],
  patch: Partial<GraphTraceNode>,
): GraphTraceNode[] {
  return trace.map((node) => (node.name === name ? { ...node, ...patch } : node));
}

function nowIso(): string {
  return new Date().toISOString();
}

const StylistState = Annotation.Root({
  input: Annotation<StylistRunInput>,
  importResult: Annotation<WardrobeImportResponse | null>,
  todayOutfits: Annotation<TodayOutfitResponse | null>,
  renderResult: Annotation<RenderPreviewResponse | null>,
  trace: Annotation<GraphTraceNode[]>,
  warnings: Annotation<string[]>,
  error: Annotation<string | null>,
});

const importNode = async (
  state: typeof StylistState.State,
): Promise<Partial<typeof StylistState.State>> => {
  const startTrace = updateTrace(state.trace, "import", {
    status: "running",
    startedAt: nowIso(),
    endedAt: undefined,
    message: "Analyzing upload and importing wardrobe items",
  });

  if (!state.input.sourceFile) {
    return {
      importResult: null,
      trace: updateTrace(startTrace, "import", {
        status: "success",
        endedAt: nowIso(),
        message: "Skipped (no source image)",
      }),
    };
  }

  try {
    const importResult = await analyzeAndImportFromFile({
      userId: state.input.userId,
      sourceFile: state.input.sourceFile,
    });

    return {
      importResult,
      trace: updateTrace(startTrace, "import", {
        status: "success",
        endedAt: nowIso(),
        message: "Saved " + String(importResult.saved_count) + " items",
      }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import failed";
    return {
      importResult: null,
      warnings: [...state.warnings, "Import failed: " + message],
      trace: updateTrace(startTrace, "import", {
        status: "error",
        endedAt: nowIso(),
        message,
      }),
    };
  }
};

const recommendNode = async (
  state: typeof StylistState.State,
): Promise<Partial<typeof StylistState.State>> => {
  const startTrace = updateTrace(state.trace, "recommend", {
    status: "running",
    startedAt: nowIso(),
    endedAt: undefined,
    message: "Generating outfit recommendations",
  });

  try {
    const todayOutfits = await getTodayOutfitsDirect({
      userId: state.input.userId,
      occasion: state.input.occasion,
      city: state.input.city,
      count: state.input.count,
    });

    return {
      todayOutfits,
      error: null,
      trace: updateTrace(startTrace, "recommend", {
        status: "success",
        endedAt: nowIso(),
        message: "Generated " + String(todayOutfits.options.length) + " options",
      }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Recommendation failed";
    return {
      todayOutfits: null,
      error: message,
      warnings: [...state.warnings, "Recommend failed: " + message],
      trace: updateTrace(startTrace, "recommend", {
        status: "error",
        endedAt: nowIso(),
        message,
      }),
    };
  }
};

const renderNode = async (
  state: typeof StylistState.State,
): Promise<Partial<typeof StylistState.State>> => {
  const startTrace = updateTrace(state.trace, "render", {
    status: "running",
    startedAt: nowIso(),
    endedAt: undefined,
    message: "Rendering first outfit preview",
  });

  if (!state.input.autoRenderFirst) {
    return {
      renderResult: null,
      trace: updateTrace(startTrace, "render", {
        status: "success",
        endedAt: nowIso(),
        message: "Skipped (auto render disabled)",
      }),
    };
  }

  if (!state.todayOutfits || state.todayOutfits.options.length === 0) {
    return {
      renderResult: null,
      trace: updateTrace(startTrace, "render", {
        status: "success",
        endedAt: nowIso(),
        message: "Skipped (no recommendation result)",
      }),
    };
  }

  try {
    const first = state.todayOutfits.options[0];
    const renderResult = await renderOutfitDirect({
      title: first.title,
      rationale: first.rationale,
      items: first.items,
      item_image_urls: first.item_image_urls,
    });

    return {
      renderResult,
      trace: updateTrace(startTrace, "render", {
        status: "success",
        endedAt: nowIso(),
        message: renderResult.data_url ? "Rendered image generated" : "Rendered text only",
      }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Render failed";
    return {
      renderResult: null,
      warnings: [...state.warnings, "Render failed: " + message],
      trace: updateTrace(startTrace, "render", {
        status: "error",
        endedAt: nowIso(),
        message,
      }),
    };
  }
};

const graph = new StateGraph(StylistState)
  .addNode("import", importNode)
  .addNode("recommend", recommendNode)
  .addNode("render", renderNode)
  .addEdge("__start__", "import")
  .addEdge("import", "recommend")
  .addEdge("recommend", "render")
  .addEdge("render", "__end__")
  .compile();

export async function runStylistGraph(input: StylistRunInput): Promise<StylistRunResult> {
  const state = await graph.invoke({
    input,
    importResult: null,
    todayOutfits: null,
    renderResult: null,
    trace: initTrace(),
    warnings: [],
    error: null,
  });

  return {
    importResult: state.importResult,
    todayOutfits: state.todayOutfits,
    renderResult: state.renderResult,
    trace: state.trace,
    warnings: state.warnings,
    error: state.error || undefined,
  };
}
