"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { supabaseBrowser } from "@/lib/supabase/browser";
import type { SessionUser } from "@/lib/types";

type AuthedShellProps = {
  sessionUser: SessionUser;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
};

const NAV_ITEMS = [
  { href: "/wardrobe", label: "2. 衣橱管理" },
  { href: "/recommend", label: "3. 今日穿搭推荐" },
  { href: "/profile", label: "4. 个人主页" },
];

function getUserInitial(sessionUser: SessionUser): string {
  const source = (sessionUser.email || sessionUser.id || "U").trim();
  return source.charAt(0).toUpperCase();
}

export function AuthedShell({ sessionUser, title, subtitle, children }: AuthedShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const userInitial = useMemo(() => getUserInitial(sessionUser), [sessionUser]);
  const avatarUrl = (sessionUser.avatar_url || "").trim();
  const showAvatar = avatarUrl.length > 0 && failedAvatarUrl !== avatarUrl;

  async function signOut() {
    setBusy(true);
    setError(null);

    const response = await supabaseBrowser.auth.signOut();

    setBusy(false);

    if (response.error) {
      setError(response.error.message);
      return;
    }

    router.replace("/login");
  }

  return (
    <main className="container">
      <section className="panel header-panel">
        <div className="header-top-row">
          <div>
            <h1>{title}</h1>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>

          <div className="header-actions">
            <Link
              href="/profile"
              className={pathname === "/profile" ? "avatar-button active" : "avatar-button"}
              aria-label="个人主页"
              title="个人主页"
            >
              {showAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt="用户头像"
                  className="avatar-image"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarUrl(avatarUrl)}
                />
              ) : (
                userInitial
              )}
            </Link>

            <button className="signout-pill" onClick={signOut} disabled={busy}>
              {busy ? "处理中..." : "退出登录"}
            </button>
          </div>
        </div>

        <nav className="nav-row">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              className={pathname === item.href ? "nav-link active" : "nav-link"}
              href={item.href}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {error && <p className="error">{error}</p>}
      </section>

      {children}
    </main>
  );
}
