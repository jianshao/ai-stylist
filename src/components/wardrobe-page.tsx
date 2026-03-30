"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { AuthedShell } from "@/components/authed-shell";
import { env } from "@/lib/env";
import { useSessionUser } from "@/lib/hooks/use-session-user";
import {
  analyzeAndImportFromFile,
  type VisionImportProgress,
  type VisionImportStep,
} from "@/lib/services/vision-service";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { WardrobeImportResponse, WardrobeItem } from "@/lib/types";

const MAX_FILES = 9;

type ImportState = {
  loading: boolean;
  error: string | null;
  warnings: string[];
  results: WardrobeImportResponse[];
};

function toImageFiles(fileList: FileList | null): File[] {
  if (!fileList) {
    return [];
  }

  return Array.from(fileList)
    .filter((file) => file.type.startsWith("image/"))
    .slice(0, MAX_FILES);
}

function stepLabel(step: VisionImportStep): string {
  if (step === "source_compressing") return "原图压缩中";
  if (step === "source_compressed") return "原图压缩完成";
  if (step === "source_uploading") return "原图上传中";
  if (step === "source_uploaded") return "原图上传完成";
  if (step === "recognizing") return "物品识别中";
  if (step === "recognized") return "识别完成";
  if (step === "flat_lay_generating") return "生成平铺图中";
  if (step === "flat_lay_generated") return "平铺图生成完成";
  if (step === "item_saving") return "保存物品档案中";
  return "物品档案保存完成";
}

function formatElapsed(ms?: number): string {
  if (typeof ms !== "number") {
    return "";
  }

  if (ms < 1000) {
    return `${String(ms)}ms`;
  }

  return `${(ms / 1000).toFixed(2)}s`;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleTimeString();
}

function toMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
}

async function queryWardrobeItems(userId: string): Promise<WardrobeItem[]> {
  const result = await supabaseBrowser
    .from(env.wardrobeTable)
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(120);

  if (result.error) {
    throw new Error(`读取衣橱失败: ${result.error.message}`);
  }

  return (result.data || []) as WardrobeItem[];
}

export function WardrobePage() {
  const router = useRouter();
  const { sessionUser, loading: sessionLoading } = useSessionUser();

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [state, setState] = useState<ImportState>({
    loading: false,
    error: null,
    warnings: [],
    results: [],
  });
  const [progressEvents, setProgressEvents] = useState<VisionImportProgress[]>([]);

  const [wardrobeItems, setWardrobeItems] = useState<WardrobeItem[]>([]);
  const [wardrobeLoading, setWardrobeLoading] = useState(true);
  const [wardrobeError, setWardrobeError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionLoading) {
      return;
    }
    if (sessionUser === null) {
      router.replace("/login");
    }
  }, [sessionLoading, sessionUser, router]);

  async function refreshWardrobeItems(userId: string) {
    setWardrobeLoading(true);
    setWardrobeError(null);

    try {
      const items = await queryWardrobeItems(userId);
      setWardrobeItems(items);
    } catch (error) {
      setWardrobeError(toMessage(error, "读取衣橱失败"));
    } finally {
      setWardrobeLoading(false);
    }
  }

  useEffect(() => {
    if (!sessionUser) {
      return;
    }

    let cancelled = false;

    const loadInitial = async () => {
      try {
        const items = await queryWardrobeItems(sessionUser.id);
        if (!cancelled) {
          setWardrobeItems(items);
          setWardrobeError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setWardrobeError(toMessage(error, "读取衣橱失败"));
        }
      } finally {
        if (!cancelled) {
          setWardrobeLoading(false);
        }
      }
    };

    void loadInitial();

    return () => {
      cancelled = true;
    };
  }, [sessionUser]);

  const importedItems = useMemo(() => {
    return state.results.flatMap((result) => result.items);
  }, [state.results]);

  const savedCount = useMemo(() => {
    return state.results.reduce((sum, result) => sum + result.saved_count, 0);
  }, [state.results]);

  const progressByFile = useMemo(() => {
    const grouped = new Map<string, VisionImportProgress[]>();

    for (const event of progressEvents) {
      const current = grouped.get(event.file_name) || [];
      current.push(event);
      grouped.set(event.file_name, current);
    }

    return Array.from(grouped.entries()).map(([fileName, events]) => ({
      fileName,
      events,
    }));
  }, [progressEvents]);

  async function runImport() {
    if (!sessionUser) {
      setState({
        loading: false,
        error: "请先登录。",
        warnings: [],
        results: [],
      });
      return;
    }

    if (selectedFiles.length === 0) {
      setState((prev) => ({
        ...prev,
        error: "请至少上传 1 张图片（最多 9 张）。",
      }));
      return;
    }

    setState({
      loading: true,
      error: null,
      warnings: [],
      results: [],
    });
    setProgressEvents([]);

    const warnings: string[] = [];
    const results: WardrobeImportResponse[] = [];

    for (let index = 0; index < selectedFiles.length; index += 1) {
      const file = selectedFiles[index];
      try {
        const result = await analyzeAndImportFromFile({
          userId: sessionUser.id,
          sourceFile: file,
          onProgress: (event) => {
            setProgressEvents((prev) => [...prev, event]);
          },
        });
        results.push(result);
      } catch (error) {
        const message = toMessage(error, "导入失败");
        warnings.push(`第 ${index + 1} 张（${file.name}）失败: ${message}`);
      }
    }

    const finalError =
      results.length === 0 ? "所有图片导入失败，请检查网络、Supabase 配置和模型配置。" : null;

    setState({
      loading: false,
      error: finalError,
      warnings,
      results,
    });

    await refreshWardrobeItems(sessionUser.id);
  }

  if (sessionLoading || sessionUser === null) {
    return (
      <main className="container single-col">
        <section className="panel">
          <p className="muted">加载中...</p>
        </section>
      </main>
    );
  }

  return (
    <AuthedShell
      sessionUser={sessionUser}
      title="衣橱管理"
      subtitle="左侧上传识别并展示单物品信息，右侧查看当前衣橱物品列表"
    >
      <section className="wardrobe-layout">
        <div className="panel form-panel">
          <h2>上传物品</h2>
          <label>
            选择图片（最多 9 张）
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const files = toImageFiles(e.target.files);
                setSelectedFiles(files);
              }}
            />
          </label>

          <p className="muted">
            已选择: {selectedFiles.length} 张
            {selectedFiles.length > MAX_FILES ? `（仅会处理前 ${MAX_FILES} 张）` : ""}
          </p>

          {selectedFiles.length > 0 && (
            <div className="file-list">
              {selectedFiles.map((file, index) => (
                <p key={file.name + String(index)} className="muted">
                  {index + 1}. {file.name}
                </p>
              ))}
            </div>
          )}

          <button onClick={runImport} disabled={state.loading}>
            {state.loading ? "识别并入库中..." : "开始识别并入库"}
          </button>

          {state.error && <p className="error">{state.error}</p>}

          {state.warnings.length > 0 && (
            <div className="warnings">
              {state.warnings.map((warning, index) => (
                <p key={String(index)} className="error">
                  {warning}
                </p>
              ))}
            </div>
          )}

          {progressByFile.length > 0 && (
            <div className="progress-board">
              {progressByFile.map(({ fileName, events }) => (
                <article key={fileName} className="progress-file-card">
                  <h3>{fileName}</h3>
                  <div className="progress-events">
                    {events.map((event, index) => {
                      const elapsed = formatElapsed(event.elapsed_ms);
                      const itemText =
                        typeof event.item_id === "number"
                          ? `#${String(event.item_id)} ${event.item_name || ""}`.trim()
                          : "";

                      return (
                        <div
                          key={fileName + event.step + event.timestamp + String(index)}
                          className="progress-event"
                        >
                          <p>
                            <strong>{stepLabel(event.step)}</strong>
                            {itemText ? ` | ${itemText}` : ""}
                            {elapsed ? ` | 耗时 ${elapsed}` : ""}
                          </p>
                          <p className="muted">
                            {formatTimestamp(event.timestamp)}
                            {event.detail ? ` | ${event.detail}` : ""}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          )}

          {state.results.length > 0 && (
            <div className="item-grid">
              {importedItems.map((item: WardrobeItem) => (
                <article key={String(item.id)} className="option-card">
                  <h3>{item.name}</h3>
                  <p className="muted">分类: {item.category}</p>
                  <p className="muted">颜色: {item.color || "-"}</p>
                  <p className="muted">材质: {item.material || "-"}</p>
                  <p className="muted">正式度: {item.formality || "-"}</p>
                  {item.item_image_url && (
                    <Image
                      src={item.item_image_url}
                      alt={item.name}
                      className="thumb-large"
                      width={260}
                      height={260}
                      unoptimized
                    />
                  )}
                </article>
              ))}
            </div>
          )}

          <p className="muted">
            本次保存: {savedCount} 件 | 识别完成后可前往 <Link href="/recommend">今日穿搭推荐</Link>。
          </p>
        </div>

        <div className="panel">
          <h2>衣橱物品列表</h2>
          {wardrobeLoading && <p className="muted">读取衣橱中...</p>}
          {wardrobeError && <p className="error">{wardrobeError}</p>}
          {!wardrobeLoading && !wardrobeError && wardrobeItems.length === 0 && (
            <p className="muted">当前还没有物品，请先在左侧上传并识别。</p>
          )}

          {wardrobeItems.length > 0 && (
            <div className="item-grid">
              {wardrobeItems.map((item) => (
                <article key={String(item.id)} className="option-card compact-card">
                  {item.item_image_url ? (
                    <Image
                      src={item.item_image_url}
                      alt={item.name}
                      width={140}
                      height={140}
                      className="thumb"
                      unoptimized
                    />
                  ) : (
                    <div className="thumb thumb-placeholder">无图</div>
                  )}
                  <div>
                    <h3>{item.name}</h3>
                    <p className="muted">分类: {item.category || "-"}</p>
                    <p className="muted">颜色: {item.color || "-"}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </AuthedShell>
  );
}
