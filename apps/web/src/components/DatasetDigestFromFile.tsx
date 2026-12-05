import { useLayoutEffect, useRef } from 'react';
import { FileDigit } from 'lucide-react';
import type { FormValues } from '../types/form';
import { useDatasetFileSha256 } from '../hooks/useDatasetFileSha256';
import { formatBytes } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

/**
 * バージョンのダイアログのDigestの下に置く。手元のファイルを選ぶと、そのSHA-256をworkerで求めて
 * 「sha256:<64桁>」をDigestに入れる。読む間は進み具合を出し、取り消せる。
 */
export function DatasetDigestFromFile({
  values,
  onChange,
}: {
  values: FormValues;
  onChange: (values: FormValues) => void;
}) {
  useLocale();
  // 計算は後から終わるので、そのときのフォームの値に足す（計算中にほかの欄を書き換えても消さない）。
  const latestForm = useRef({ values, onChange });
  useLayoutEffect(() => {
    latestForm.current = { values, onChange };
  });
  const { state, start, cancel } = useDatasetFileSha256((sha256) =>
    latestForm.current.onChange({ ...latestForm.current.values, digest: `sha256:${sha256}` }),
  );
  return (
    <div className="dataset-digest-from-file">
      <label className="button small">
        <FileDigit size={14} aria-hidden="true" />
        {text.datasetDigestFromFile}
        <input
          type="file"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // 同じファイルをもう一度選んでも知らせるよう、選ぶたびに空にする。
            event.target.value = '';
            if (file) start(file);
          }}
        />
      </label>
      {state.status === 'hashing' && (
        <div className="dataset-digest-progress" role="status">
          <span>{textTemplates.datasetDigestHashing(state.fileName)}</span>
          <progress
            max={Math.max(state.totalBytes, 1)}
            value={state.hashedBytes}
            aria-label={text.datasetDigestProgress}
          />
          <span className="muted">
            {formatBytes(state.hashedBytes)} / {formatBytes(state.totalBytes)}
          </span>
          <button type="button" className="link-button" onClick={cancel}>
            {text.cancel}
          </button>
        </div>
      )}
      {state.status === 'done' && (
        <p className="muted" role="status">
          {textTemplates.datasetDigestFilled(state.fileName)}
        </p>
      )}
      {state.status === 'failed' && (
        <p className="notice error" role="alert">
          {textTemplates.datasetDigestFailed(state.fileName)}
        </p>
      )}
    </div>
  );
}
