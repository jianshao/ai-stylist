"use client";

import { useEffect, useState } from "react";

import { env } from "@/lib/env";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { SessionUser } from "@/lib/types";

type SessionUserRaw = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
};

function readAvatarPath(metadata: Record<string, unknown> | null | undefined): string | undefined {
  if (!metadata) {
    return undefined;
  }

  const raw = metadata.avatar_path;
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim();
  }

  return undefined;
}

function readAvatarUrl(metadata: Record<string, unknown> | null | undefined): string | undefined {
  if (!metadata) {
    return undefined;
  }

  const candidates = [metadata.avatar_url, metadata.picture, metadata.avatar, metadata.photoURL];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }

  return undefined;
}

async function resolveAvatarUrl(
  metadata: Record<string, unknown> | null | undefined,
): Promise<{ avatarUrl?: string; avatarPath?: string }> {
  const metadataAvatarUrl = readAvatarUrl(metadata);
  const avatarPath = readAvatarPath(metadata);

  // If user metadata already provides a usable URL (e.g. public bucket URL),
  // use it directly to avoid unnecessary /object/sign requests.
  if (metadataAvatarUrl) {
    return {
      avatarUrl: metadataAvatarUrl,
      avatarPath,
    };
  }

  if (avatarPath) {
    const signed = await supabaseBrowser.storage
      .from(env.avatarBucket)
      .createSignedUrl(avatarPath, 60 * 60 * 24 * 7);

    if (!signed.error && signed.data?.signedUrl) {
      return {
        avatarUrl: signed.data.signedUrl,
        avatarPath,
      };
    }
  }

  return {
    avatarUrl: metadataAvatarUrl,
    avatarPath,
  };
}

async function toSessionUser(raw: SessionUserRaw): Promise<SessionUser> {
  const resolved = await resolveAvatarUrl(raw.user_metadata);

  return {
    id: raw.id,
    email: raw.email || undefined,
    avatar_url: resolved.avatarUrl,
    avatar_path: resolved.avatarPath,
  };
}

export function useSessionUser(): {
  sessionUser: SessionUser | null;
  loading: boolean;
} {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const syncUser = async (raw: SessionUserRaw | null | undefined) => {
      if (!mounted) {
        return;
      }

      if (!raw) {
        setSessionUser(null);
        setLoading(false);
        return;
      }

      const mapped = await toSessionUser(raw);
      if (!mounted) {
        return;
      }

      setSessionUser(mapped);
      setLoading(false);
    };

    const loadUser = async () => {
      const userResp = await supabaseBrowser.auth.getUser();
      await syncUser((userResp.data.user || null) as SessionUserRaw | null);
    };

    void loadUser();

    const listener = supabaseBrowser.auth.onAuthStateChange((_event, session) => {
      void syncUser((session?.user || null) as SessionUserRaw | null);
    });

    return () => {
      mounted = false;
      listener.data.subscription.unsubscribe();
    };
  }, []);

  return { sessionUser, loading };
}
