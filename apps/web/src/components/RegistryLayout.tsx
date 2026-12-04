import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

/**
 * 一覧と、そこから選んだ項目の詳細を、同じ画面の中で切り替えて出す。何も開いていなければ一覧だけを
 * 全幅で出し、項目を開いたら（`isDetailOpen`）詳細だけを全幅で出して、上に一覧へ戻るボタンを置く。
 * 一覧は隠すだけで消さないので、戻ったときに検索や並べた件数が残る。一覧を下まで送ってから開いても
 * 詳細が先頭から読めるよう、開いたときに画面を上へ戻す。
 */
export function RegistryLayout({
  list,
  children,
  isDetailOpen,
  backLabel,
  onBack,
}: {
  list: ReactNode;
  /** 開いた項目の詳細。 */
  children: ReactNode;
  isDetailOpen: boolean;
  /** 一覧へ戻るボタンの名前（「Datasetsの一覧へ戻る」など）。 */
  backLabel: string;
  onBack: () => void;
}) {
  const wasDetailOpen = useRef(isDetailOpen);
  useEffect(() => {
    if (isDetailOpen && !wasDetailOpen.current) window.scrollTo({ top: 0 });
    wasDetailOpen.current = isDetailOpen;
  }, [isDetailOpen]);
  return (
    <div className="registry-layout">
      <section className="registry-list" hidden={isDetailOpen}>
        {list}
      </section>
      {isDetailOpen && (
        <section className="registry-detail">
          <button type="button" className="link-button registry-back" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden />
            {backLabel}
          </button>
          {children}
        </section>
      )}
    </div>
  );
}
