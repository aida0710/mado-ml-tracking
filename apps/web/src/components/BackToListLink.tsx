import { Link } from 'react-router-dom';
import { useLocale } from '../i18n/useLocale';
import { textTemplates } from '../i18n/catalog';

/** 開こうとした対象が無いときに、その種類の一覧へ戻るリンク。 */
export function BackToListLink({ to, listName }: { to: string; listName: string }) {
  useLocale();
  return <Link to={to}>{textTemplates.backToList(listName)}</Link>;
}
