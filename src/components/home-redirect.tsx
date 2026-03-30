"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useSessionUser } from "@/lib/hooks/use-session-user";

export function HomeRedirect() {
  const router = useRouter();
  const { sessionUser, loading } = useSessionUser();

  useEffect(() => {
    if (loading) {
      return;
    }

    if (sessionUser) {
      router.replace("/wardrobe");
      return;
    }

    router.replace("/login");
  }, [loading, sessionUser, router]);

  return (
    <main className="container single-col">
      <section className="panel">
        <p className="muted">正在跳转...</p>
      </section>
    </main>
  );
}
