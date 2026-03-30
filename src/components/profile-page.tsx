"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { AuthedShell } from "@/components/authed-shell";
import { env } from "@/lib/env";
import { useSessionUser } from "@/lib/hooks/use-session-user";
import { supabaseBrowser } from "@/lib/supabase/browser";

const MAX_AVATAR_BYTES = 4 * 1024 * 1024;

function inferAvatarExt(file: File): string {
  const byType = file.type.split("/")[1]?.toLowerCase();
  if (byType === "jpeg") return "jpg";
  if (byType === "jpg" || byType === "png" || byType === "webp") return byType;

  const byName = file.name.split(".").pop()?.toLowerCase();
  if (byName === "jpeg") return "jpg";
  if (byName === "jpg" || byName === "png" || byName === "webp") return byName;

  return "jpg";
}

function formatFileSize(size: number): string {
  if (size < 1024) return `${size}B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`;
  return `${(size / (1024 * 1024)).toFixed(2)}MB`;
}

async function uploadAvatar(userId: string, file: File): Promise<{ path: string; url: string }> {
  const ext = inferAvatarExt(file);
  const path = `${userId}/profile/avatar-${Date.now()}.${ext}`;

  const upload = await supabaseBrowser.storage.from(env.avatarBucket).upload(path, file, {
    upsert: true,
    contentType: file.type || "image/jpeg",
  });

  if (upload.error) {
    throw new Error(`头像上传失败: ${upload.error.message}`);
  }

  const publicUrl = supabaseBrowser.storage.from(env.avatarBucket).getPublicUrl(path).data.publicUrl;
  if (!publicUrl) {
    throw new Error("头像上传成功但未获取到访问地址");
  }

  return { path, url: publicUrl };
}

export function ProfilePage() {
  const router = useRouter();
  const { sessionUser, loading: sessionLoading } = useSessionUser();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (sessionLoading) {
      return;
    }

    if (sessionUser === null) {
      router.replace("/login");
    }
  }, [sessionLoading, sessionUser, router]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const displayAvatar = useMemo(() => {
    if (previewUrl) {
      return previewUrl;
    }

    const current = (sessionUser?.avatar_url || "").trim();
    return current.length > 0 ? current : null;
  }, [previewUrl, sessionUser?.avatar_url]);

  function onSelectFile(file: File | null) {
    setError(null);
    setMessage(null);

    if (!file) {
      setSelectedFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError("请选择图片文件（jpg/png/webp）。");
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setError(`图片过大，当前 ${formatFileSize(file.size)}，请控制在 4MB 内。`);
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function onUploadAvatar() {
    if (!sessionUser) {
      setError("请先登录。");
      return;
    }

    if (!selectedFile) {
      setError("请先选择头像图片。");
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const uploaded = await uploadAvatar(sessionUser.id, selectedFile);

      console.log("Supabase avatar upload result:", uploaded);
      const update = await supabaseBrowser.auth.updateUser({
        data: {
          avatar_url: uploaded.url,
          avatar_path: uploaded.path,
        },
      });

      if (update.error) {
        throw new Error(`更新头像失败: ${update.error.message}`);
      }

      setMessage("头像已更新。顶部个人按钮会自动显示新头像。");
      setSelectedFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(null);
    } catch (uploadError) {
      const text = uploadError instanceof Error ? uploadError.message : "头像更新失败";
      setError(text);
    } finally {
      setBusy(false);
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
      title="4. 个人主页"
      subtitle="上传并更新个人头像"
    >
      <section className="panel profile-panel">
        <h2>头像设置</h2>
        <p className="muted">支持 jpg/png/webp，最大 4MB。</p>

        <div className="profile-avatar-row">
          <div className="profile-avatar-preview">
            {displayAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={displayAvatar} alt="头像预览" className="profile-avatar-image" />
            ) : (
              <span>{(sessionUser.email || sessionUser.id || "U").charAt(0).toUpperCase()}</span>
            )}
          </div>

          <div className="profile-avatar-actions">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/*"
              onChange={(event) => onSelectFile(event.target.files?.[0] || null)}
            />

            <button onClick={onUploadAvatar} disabled={busy || !selectedFile}>
              {busy ? "上传中..." : "上传并更新头像"}
            </button>
          </div>
        </div>

        {error && <p className="error">{error}</p>}
        {message && <p className="muted">{message}</p>}
      </section>
    </AuthedShell>
  );
}
