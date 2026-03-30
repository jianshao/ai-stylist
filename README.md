# AI Stylist Frontend

基于 `Next.js + TypeScript + LangGraph` 的前端实现，运行在 `frontend/` 目录。

## 架构
- 无后端依赖（运行期）
- 前端直接调用 Supabase（Auth / Storage / Database）
- 前端直接调用 OpenRouter（Gemini 视觉识别、穿搭推荐、效果图生成）
- LangGraph 负责前端工作流编排

## 已实现功能
1. 用户上传本地衣物图片，识别衣物/饰品并生成属性。
2. 识别后根据 bbox 从原图扣图，上传到 Supabase Storage，并把 `item_image_url` + `source_bbox` 入库。
3. 用户登录后自动绑定 `user_id`；优先读取档案城市，若缺失则尝试浏览器定位反查城市。
4. 基于天气 + 场景 + 用户衣橱生成多套穿搭。
5. 将推荐穿搭的物品图片一并提供给图像模型，提高效果图一致性。
6. LangGraph 三节点（`import`/`recommend`/`render`）可视化状态跟踪。

## 目录
- `src/components/stylist-dashboard.tsx`：主界面（登录、上传、推荐、节点状态）
- `src/lib/langgraph/stylist-graph.ts`：前端 LangGraph
- `src/lib/services/vision-service.ts`：识别 + 扣图 + 入库
- `src/lib/services/outfit-service.ts`：天气 + 城市 + 推荐
- `src/lib/services/render-service.ts`：效果图生成
- `src/lib/supabase/browser.ts`：前端 Supabase client
- `src/lib/openrouter/client.ts`：OpenRouter client

## 环境变量
复制 `.env.example` 为 `.env.local`：

```bash
cp .env.example .env.local
```

重点变量：
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_OPENROUTER_API_KEY`

可选覆盖：
- `NEXT_PUBLIC_OPENROUTER_MODEL`
- `NEXT_PUBLIC_OUTFIT_LLM_MODEL`
- `NEXT_PUBLIC_VISION_MODEL`
- `NEXT_PUBLIC_IMAGE_GEN_MODEL`

## 启动
```bash
cd frontend
npm install
npm run dev
```

访问：`http://localhost:3000`

## 注意事项
- 当前为“纯前端直连”模式，`NEXT_PUBLIC_OPENROUTER_API_KEY` 会暴露在浏览器端，请仅用于开发/内测环境。
- 生产环境建议把模型调用迁移到受控服务端，再由前端调用业务接口。
