import type { Experiment } from '@mmt/contracts';
import { TAG_LABEL_MAX_CHARS, experimentTagLabels } from '../../lib/experimentTags';

/** Experimentのタグを`キー:値`のバッジで並べる。タグが無ければ何も出さない。 */
export function ExperimentTagBadges({ tags }: { tags: Experiment['tags'] }) {
  const labels = experimentTagLabels(tags);
  if (labels.length === 0) return null;
  return (
    <span className="badge-group experiment-tags">
      {labels.map((label) => (
        <span key={label} className="status-badge status-neutral" title={label}>
          {label.length > TAG_LABEL_MAX_CHARS ? `${label.slice(0, TAG_LABEL_MAX_CHARS)}…` : label}
        </span>
      ))}
    </span>
  );
}
