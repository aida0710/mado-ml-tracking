import { Link } from 'react-router-dom';
import { useFamilyCodeVersions } from '../hooks/useFamilyCodeVersions';
import { ErrorNotice } from './Feedback';
import { useLocale } from '../i18n/useLocale';
import { modelsText, modelsTextTemplates } from '../i18n/models';
import { text } from '../i18n/catalog';

/**
 * Modelsの画面で、モデルのモデル系列を挙げているコードバージョンを並べる。どのコードでモデルを
 * 動かせるかが、Taskやルールの候補に出るより前に分かるようにする。
 */
export function FamilyCodeVersions({ projectId, family }: { projectId: string; family: string }) {
  useLocale();
  const { items, error, reload } = useFamilyCodeVersions(projectId, family);
  const codes = `/projects/${projectId}/codes`;
  return (
    <section aria-label={modelsText.familyCodeVersions}>
      <h3>{modelsText.familyCodeVersions}</h3>
      <ErrorNotice message={error} retry={reload} />
      {!items ? (
        !error && <p className="muted">{text.loading}</p>
      ) : items.length ? (
        // 1件ずつ枠で囲み、コードの名前とバージョンを区切りの記号なしで並べる。「/」でつなぐと、
        // 名前とバージョンの間と件と件の間の区別が付かない。
        <ul className="family-code-versions">
          {items.map(({ code, version }) => (
            <li key={version.id}>
              <Link to={`${codes}?${new URLSearchParams({ id: code.id, version: version.id })}`}>
                {code.name}
                <span className="family-code-version">{version.version}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          {modelsTextTemplates.familyCodeVersionsNone(family)}{' '}
          <Link to={codes}>{text.openCodes}</Link>
        </p>
      )}
    </section>
  );
}
