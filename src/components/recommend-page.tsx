"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { AuthedShell } from "@/components/authed-shell";
import { useSessionUser } from "@/lib/hooks/use-session-user";
import { getTodayOutfitsDirect, resolveCityForUser } from "@/lib/services/outfit-service";
import { getTodayWeather } from "@/lib/services/weather-service";
import type { TodayOutfitResponse, WeatherSnapshot } from "@/lib/types";

type OccasionOption = {
  value: string;
  label: string;
  hint: string;
};

const OCCASION_OPTIONS: OccasionOption[] = [
  { value: "work", label: "工作", hint: "职场与商务场景" },
  { value: "dating", label: "约会", hint: "偏精致与氛围感" },
  { value: "outdoor", label: "户外", hint: "舒适、机能与防晒" },
  { value: "shopping", label: "逛街", hint: "轻松耐走与拍照友好" },
];

const CURRENT_GENERATE_COUNT = 1;

export function RecommendPage() {
  const router = useRouter();
  const { sessionUser, loading: sessionLoading } = useSessionUser();

  const [occasion, setOccasion] = useState<string>(OCCASION_OPTIONS[0].value);
  const [city, setCity] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TodayOutfitResponse | null>(null);

  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherPreview, setWeatherPreview] = useState<WeatherSnapshot | null>(null);

  useEffect(() => {
    if (sessionLoading) {
      return;
    }
    if (sessionUser === null) {
      router.replace("/login");
      return;
    }

    if (city.trim().length > 0) {
      return;
    }

    let cancelled = false;

    const fillCity = async () => {
      try {
        const resolved = await resolveCityForUser(sessionUser.id);
        if (!cancelled && resolved && resolved.length > 0) {
          setCity(resolved);
        }
      } catch {
        if (!cancelled) {
          setCity("");
        }
      }
    };

    fillCity();

    return () => {
      cancelled = true;
    };
  }, [sessionLoading, sessionUser, city, router]);

  useEffect(() => {
    const trimmed = city.trim();
    if (trimmed.length === 0) {
      setWeatherPreview(null);
      setWeatherError(null);
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      setWeatherLoading(true);
      setWeatherError(null);

      try {
        const weather = await getTodayWeather(trimmed);
        if (!cancelled) {
          setWeatherPreview(weather);
        }
      } catch (runError) {
        if (!cancelled) {
          const message = runError instanceof Error ? runError.message : "获取天气失败";
          setWeatherError(message);
          setWeatherPreview(null);
        }
      } finally {
        if (!cancelled) {
          setWeatherLoading(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [city]);

  const weatherText = useMemo(() => {
    if (!result) {
      return "";
    }

    return (
      `${result.weather.city} | ${result.weather.condition} | ` +
      `${String(result.weather.temperature_c)}°C`
    );
  }, [result]);

  const previewWeatherText = useMemo(() => {
    if (!weatherPreview) {
      return "";
    }

    return (
      `${weatherPreview.city} | ${weatherPreview.condition} | ` +
      `${String(weatherPreview.temperature_c)}°C`
    );
  }, [weatherPreview]);

  async function generate() {
    if (!sessionUser) {
      setError("请先登录。");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      let cityInput = city.trim();

      if (cityInput.length === 0) {
        try {
          const resolved = await resolveCityForUser(sessionUser.id);
          if (resolved && resolved.length > 0) {
            cityInput = resolved;
            setCity(resolved);
          }
        } catch {
          cityInput = "";
        }
      }

      const outfits = await getTodayOutfitsDirect({
        userId: sessionUser.id,
        occasion,
        city: cityInput.length > 0 ? cityInput : undefined,
        count: CURRENT_GENERATE_COUNT,
      });

      setResult(outfits);
      setLoading(false);
    } catch (runError) {
      const message = runError instanceof Error ? runError.message : "生成推荐失败";
      setError(message);
      setLoading(false);
    }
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
      title="3. 今日穿搭推荐"
      subtitle="先支持每次生成 1 套推荐（后续可提升到 3 套），自动结合城市与天气"
    >
      <section className="panel form-panel">
        <h2>生活场景选择</h2>
        <div className="occasion-grid">
          {OCCASION_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setOccasion(option.value)}
              className={occasion === option.value ? "occasion-chip active" : "occasion-chip"}
            >
              <span>{option.label}</span>
              <small>{option.hint}</small>
            </button>
          ))}
        </div>

        <div className="grid">
          <label>
            城市
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="自动定位失败时可手动输入"
            />
          </label>
        </div>

        <button onClick={generate} disabled={loading}>
          {loading ? "生成中..." : "生成今日穿搭"}
        </button>

        {error && <p className="error">{error}</p>}

        <p className="muted">
          当前版本每次生成 {CURRENT_GENERATE_COUNT} 套。若还没有物品档案，请先去 <Link href="/wardrobe">衣橱管理</Link>。
        </p>
      </section>

      <section className="panel">
        <h2>城市与天气</h2>
        {weatherLoading && <p className="muted">正在获取天气...</p>}
        {weatherError && <p className="error">{weatherError}</p>}
        {!weatherLoading && !weatherError && weatherPreview && (
          <>
            <p>{previewWeatherText}</p>
            <p className="muted">日期: {weatherPreview.date}</p>
          </>
        )}
        {!weatherLoading && !weatherError && !weatherPreview && (
          <p className="muted">等待城市定位或手动输入城市。</p>
        )}
      </section>

      {result && (
        <>
          <section className="panel">
            <h2>用于推荐的天气信息</h2>
            <p>{weatherText}</p>
            <p className="muted">日期: {result.weather.date}</p>
          </section>

          <section className="panel">
            <h2>今日推荐方案</h2>
            <div className="options">
              {result.options.map((option, index) => (
                <article key={option.title + String(index)} className="option-card">
                  <h3>{option.title}</h3>
                  <p className="muted">场景: {occasion}</p>
                  <p className="muted">{option.rationale}</p>

                  {option.item_image_urls.length > 0 && (
                    <div>
                      <strong>对应物品图片</strong>
                      <div className="item-grid">
                        {option.item_image_urls.map((imageUrl, imageIndex) => (
                          <Image
                            key={imageUrl + String(imageIndex)}
                            src={imageUrl}
                            alt={`outfit-item-${String(imageIndex + 1)}`}
                            width={140}
                            height={140}
                            className="thumb"
                            unoptimized
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <strong>搭配清单</strong>
                    <ul>
                      {option.items.map((item, itemIndex) => (
                        <li key={item + String(itemIndex)}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </AuthedShell>
  );
}
