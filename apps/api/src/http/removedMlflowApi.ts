import { Hono } from 'hono';
import type { ApiEnvironment } from './request.js';

/**
 * MLflow互換のAPIは消した。古い接続先（MLFLOW_TRACKING_URI）を使い続けるクライアントに、
 * 404の「見つからない」ではなく、消えたことと移る先を知らせる。本文はMLflowのクライアントが
 * 例外の文に出す形（error_codeとmessage）にする。ENDPOINT_NOT_FOUNDはMLflowが知っているコードで、
 * 知らないコードだとクライアントがINTERNAL_ERRORに読み替えてしまう。
 */
const REMOVED_MLFLOW_API_BODY = {
  error_code: 'ENDPOINT_NOT_FOUND',
  message:
    'the MLflow-compatible API was removed from mado ML Tracking; ' +
    'record with the mado_tracking SDK or the API under /api/projects/<project>/',
} as const;

export function removedMlflowApiRoutes(): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();
  routes.all('/*', (context) => context.json(REMOVED_MLFLOW_API_BODY, 410));
  routes.all('/', (context) => context.json(REMOVED_MLFLOW_API_BODY, 410));
  return routes;
}
