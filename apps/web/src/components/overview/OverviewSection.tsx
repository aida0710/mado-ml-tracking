import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { QueryState } from '../../hooks/useQuery';
import { Resource } from '../Feedback';

/** 概要の画面の一覧1つ。見出しの横に、同じものを全部並べる画面へのリンクを置く。 */
export function OverviewSection<T>({
  title,
  listLink,
  query,
  testId,
  children,
}: {
  title: string;
  listLink: { to: string; label: string };
  query: QueryState<T[]>;
  testId: string;
  children: (items: T[]) => ReactNode;
}) {
  return (
    <section className="overview-section" data-testid={testId}>
      <div className="section-heading">
        <h2>{title}</h2>
        <Link to={listLink.to}>{listLink.label}</Link>
      </div>
      <Resource query={query}>{children}</Resource>
    </section>
  );
}
