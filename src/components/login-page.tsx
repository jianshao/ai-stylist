"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { getMissingRuntimeEnvKeys } from "@/lib/env";
import { useSessionUser } from "@/lib/hooks/use-session-user";
import { supabaseBrowser } from "@/lib/supabase/browser";

type OAuthProvider = "google" | "twitter" | "facebook";

export function LoginPage() {
  const router = useRouter();
  const { sessionUser, loading: userLoading } = useSessionUser();

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const missingEnvKeys = getMissingRuntimeEnvKeys();

  useEffect(() => {
    if (userLoading) {
      return;
    }
    if (sessionUser) {
      router.replace("/wardrobe");
    }
  }, [sessionUser, userLoading, router]);

  async function signIn() {
    setAuthBusy(true);
    setAuthError(null);
    setAuthMessage(null);

    const response = await supabaseBrowser.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setAuthBusy(false);

    if (response.error) {
      setAuthError(response.error.message);
      return;
    }

    setAuthMessage("登录成功，正在跳转...");
    router.replace("/wardrobe");
  }

  async function signUp() {
    setAuthBusy(true);
    setAuthError(null);
    setAuthMessage(null);

    const response = await supabaseBrowser.auth.signUp({
      email: email.trim(),
      password,
    });

    setAuthBusy(false);

    if (response.error) {
      setAuthError(response.error.message);
      return;
    }

    setAuthMessage("注册完成，如开启邮件验证请先完成验证。");
  }

  async function signInWithOAuth(provider: OAuthProvider, providerLabel: string) {
    setAuthBusy(true);
    setAuthError(null);
    setAuthMessage(null);

    const redirectTo =
      typeof window === "undefined" ? undefined : `${window.location.origin}/wardrobe`;

    const response = await supabaseBrowser.auth.signInWithOAuth({
      provider,
      options: redirectTo ? { redirectTo } : undefined,
    });

    setAuthBusy(false);

    if (response.error) {
      setAuthError(response.error.message);
      return;
    }

    setAuthMessage(`正在跳转到 ${providerLabel} 登录...`);
  }

  return (
    <main className="auth-screen">
      <section className="auth-visual">
        <Image
          src="https://images.unsplash.com/photo-1558769132-cb1aea458c5e?q=80&w=1974&auto=format&fit=crop"
          alt="Wardrobe background"
          fill
          priority
          className="auth-visual-image"
        />
        <div className="auth-visual-overlay" />
        <div className="auth-visual-content">
          <p className="auth-kicker">AI Stylist</p>
          <h1>穿搭，从今天开始更省心</h1>
          <p>上传衣橱，自动识别，按天气与场景生成每日推荐。</p>
        </div>
      </section>

      <section className="auth-side">
        <div className="auth-card">
          <h2>登录账号</h2>
          <p className="muted">登录后进入衣橱管理页面。</p>

          {missingEnvKeys.length > 0 && (
            <div className="auth-error-box">
              <p className="error">缺少环境变量: {missingEnvKeys.join(", ")}</p>
            </div>
          )}

          <div className="auth-form">
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
              />
            </label>
          </div>

          <div className="button-row">
            <button
              onClick={signIn}
              disabled={authBusy || email.trim().length === 0 || password.length === 0}
            >
              {authBusy ? "处理中..." : "登录"}
            </button>
            <button
              className="secondary"
              onClick={signUp}
              disabled={authBusy || email.trim().length === 0 || password.length === 0}
            >
              {authBusy ? "处理中..." : "注册"}
            </button>
          </div>

          <div className="auth-divider">
            <span>或使用第三方账号</span>
          </div>

          <div className="oauth-grid">
            <button
              type="button"
              className="secondary"
              onClick={() => signInWithOAuth("google", "Google")}
              disabled={authBusy}
            >
              Google
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => signInWithOAuth("twitter", "X")}
              disabled={authBusy}
            >
              X
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => signInWithOAuth("facebook", "Facebook")}
              disabled={authBusy}
            >
              Facebook
            </button>
          </div>

          {authError && <p className="error">{authError}</p>}
          {authMessage && <p className="muted">{authMessage}</p>}
        </div>
      </section>
    </main>
  );
}
