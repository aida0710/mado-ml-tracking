import { z } from 'zod';

// 概要のような短い一覧に使う。件数を指定しない呼び出しは、1画面に収まる数だけ受け取る。
const DEFAULT_RECENT_MODEL_VERSION_LIMIT = 20;
const MAX_RECENT_MODEL_VERSION_LIMIT = 100;

export const recentModelVersionQuerySchema = z.strictObject({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_RECENT_MODEL_VERSION_LIMIT)
    .default(DEFAULT_RECENT_MODEL_VERSION_LIMIT),
});
export type RecentModelVersionQuery = z.infer<typeof recentModelVersionQuerySchema>;
