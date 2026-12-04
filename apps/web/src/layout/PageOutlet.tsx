import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Loading } from '../components/Feedback';

/**
 * 枠（上部バーとサイドバー）の中に、選んだ画面を出す。画面のコードは初めて開くときに読み込むので、
 * そのあいだも枠を残して、中だけを読み込み中にする。
 */
export function PageOutlet() {
  return (
    <Suspense fallback={<Loading />}>
      <Outlet />
    </Suspense>
  );
}
