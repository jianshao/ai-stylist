import { ImageResponse } from "next/og";

export const alt = "AI Stylist";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "64px",
          background:
            "linear-gradient(130deg, #1f1208 0%, #7a4522 45%, #d9915b 100%)",
          color: "#fff3e8",
          fontFamily: "Segoe UI, sans-serif",
        }}
      >
        <div
          style={{
            fontSize: 28,
            letterSpacing: 2,
            textTransform: "uppercase",
            opacity: 0.85,
          }}
        >
          AI Stylist
        </div>
        <div
          style={{
            fontSize: 68,
            fontWeight: 700,
            lineHeight: 1.1,
            marginTop: 24,
            maxWidth: "88%",
          }}
        >
          AI衣橱管理与每日穿搭推荐
        </div>
        <div
          style={{
            marginTop: 24,
            fontSize: 30,
            opacity: 0.95,
            maxWidth: "84%",
          }}
        >
          上传衣物图片，自动识别单品，按天气与场景给出今日搭配。
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
