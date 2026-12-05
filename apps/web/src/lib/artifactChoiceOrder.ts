import type { Artifact } from '@mmt/contracts';

/** Artifactを1つ選ぶ欄で、どれを先に出すか。 */
export interface ArtifactChoicePreference {
  /** 先に並べるArtifact（モデルの重みなど）。同じ側の中では、APIが返した順（新しい順）を保つ。 */
  isPreferred: (artifact: Artifact) => boolean;
  /** 検索していない間は先に並べるものだけを出す。そのときに1つも無ければ、代わりに出す文。 */
  onlyPreferredUntilSearch?: { emptyMessage: string };
}

/** 欄に出すArtifactの並び。検索した（`hasSearch`）ときは、絞らずに並べ替えるだけ。 */
export function arrangeArtifactChoices(
  artifacts: readonly Artifact[],
  preference: ArtifactChoicePreference,
  hasSearch: boolean,
): Artifact[] {
  const preferred = artifacts.filter(preference.isPreferred);
  if (preference.onlyPreferredUntilSearch && !hasSearch) return preferred;
  return [...preferred, ...artifacts.filter((artifact) => !preference.isPreferred(artifact))];
}
