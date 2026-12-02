import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  HOOK_WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
  type HookWebhookSignature,
} from '@mmt/contracts';

// 署名の方式ごとに送られるヘッダー（GitHubが文書化している名前と、このAPI独自のもの）。
export const WEBHOOK_HEADERS = {
  github: { signature: 'x-hub-signature-256', delivery: 'x-github-delivery' },
  mmt: { signature: 'x-mmt-signature', delivery: 'x-mmt-delivery' },
} as const;

function hmacHex(secret: string, message: Buffer): string {
  return createHmac('sha256', secret).update(message).digest('hex');
}

function sameHex(expected: string, received: string): boolean {
  const left = Buffer.from(expected, 'hex');
  const right = Buffer.from(received, 'hex');
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

/**
 * 署名が合えば、その署名（16進の小文字）を返す。合わなければnull。
 *
 * github: `X-Hub-Signature-256: sha256=<hex HMAC-SHA256(secret, body)>`。
 * mmt: `X-MMT-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<body>")>`。
 * 時刻は許容範囲内でなければならないので、傍受したリクエストを後から再送できない。許容範囲内の
 * 再送と、時刻の無いgithubの再送は、呼び出し元が返した署名で見分ける。
 */
export function verifiedWebhookSignature(request: {
  style: HookWebhookSignature;
  secret: string;
  header: string | undefined;
  body: Buffer;
  nowSeconds: number;
}): string | null {
  const { header } = request;
  if (!header) return null;
  if (request.style === 'github') {
    const received = /^sha256=([0-9a-f]{64})$/i.exec(header.trim())?.[1];
    const expected = hmacHex(request.secret, request.body);
    return received && sameHex(expected, received.toLowerCase()) ? expected : null;
  }
  const parts = new Map(
    header.split(',').map((part) => {
      const [key, ...value] = part.trim().split('=');
      return [key, value.join('=')] as const;
    }),
  );
  const timestamp = Number(parts.get('t'));
  const received = parts.get('v1');
  if (!Number.isInteger(timestamp) || !received || !/^[0-9a-f]{64}$/i.test(received)) return null;
  if (Math.abs(request.nowSeconds - timestamp) > HOOK_WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS)
    return null;
  const signed = Buffer.concat([Buffer.from(`${timestamp}.`), request.body]);
  const expected = hmacHex(request.secret, signed);
  return sameHex(expected, received.toLowerCase()) ? expected : null;
}
