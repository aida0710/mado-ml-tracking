import { MAX_FILE_NAME_LOOKUP_NAMES } from '@mmt/contracts';
import { z } from 'zod';

// ファイルの名前はパスの最後の段なので、データセットのファイルのパスの上限に収まる。
const MAX_FILE_NAME_LENGTH = 1024;

export const datasetFileNameLookupSchema = z.strictObject({
  fileNames: z
    .array(z.string().min(1).max(MAX_FILE_NAME_LENGTH).refine((name) => !name.includes('/'), 'A file name has no `/`'))
    .min(1)
    .max(MAX_FILE_NAME_LOOKUP_NAMES),
});

/** 置き場所での検索。uriはファイルかフォルダの置き場所で、参照のバージョンのuriと同じ上限。 */
export const datasetVersionLocationLookupSchema = z.strictObject({
  uri: z.string().min(1).max(4000),
});
