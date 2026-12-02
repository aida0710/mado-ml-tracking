-- 署名つきのwebhookの実行の、検証した署名（HMAC-SHA256の16進）。配信IDは署名に入らないので、
-- 配信IDだけを変えた（または付けない）再送も、同じ署名なら同じ実行に寄せる。ほかの起動ではNULL。
ALTER TABLE hook_executions ADD COLUMN webhook_signature text CHECK (webhook_signature ~ '^[0-9a-f]{64}$');
CREATE UNIQUE INDEX hook_executions_webhook_signature ON hook_executions (hook_id, webhook_signature)
  WHERE webhook_signature IS NOT NULL;
