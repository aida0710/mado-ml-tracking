import { useId, useRef } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAnchoredPopover, usePopover } from '@mado/design-system/react';
import type { DatasetVersionSource } from '../dialogs/DatasetVersionDialog';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

// 作り方の1行の説明（日本語で約25字）が折り返さずに収まる幅。狭い画面では画面の幅まで縮む。
const MENU_WIDTH = 380;
// 2項目ぶん。項目を足しても、これを超えればメニューの中でスクロールする。
const MENU_MAX_HEIGHT = 320;

/**
 * データセットのバージョンを作る入口。作り方（フォルダのファイルをアップロードする、URIを登録する）を
 * 選ぶと、その作り方のダイアログを開く。
 */
export function DatasetVersionCreateMenu({ onChoose }: { onChoose: (source: DatasetVersionSource) => void }) {
  useLocale();
  const menuId = useId();
  const { pathname } = useLocation();
  const { container: popoverContainer, isOpen, toggle, close } = usePopover({ closeKey: pathname });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  // ボタンは広い画面では見出しの右端、狭い画面では左端に来るので、画面からはみ出さない位置を毎回求める。
  const popoverStyle = useAnchoredPopover({
    isOpen,
    anchorRef: triggerRef,
    popoverRef,
    minWidth: MENU_WIDTH,
    maxHeight: MENU_MAX_HEIGHT,
    alignment: 'end',
  });
  function choose(source: DatasetVersionSource) {
    close();
    onChoose(source);
  }
  return (
    <div className="dataset-version-create" ref={popoverContainer}>
      <button
        ref={triggerRef}
        type="button"
        className="button small primary"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={toggle}
      >
        <Plus size={14} aria-hidden="true" />
        {text.newVersion}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {isOpen && (
        <div
          ref={popoverRef}
          popover="manual"
          className="popover anchored-popover menu dataset-version-create-popover"
          style={popoverStyle}
          id={menuId}
          role="menu"
        >
          <CreateMenuItem
            label={text.datasetVersionFromFolder}
            hint={text.datasetVersionFromFolderHint}
            onClick={() => choose('folder')}
          />
          <CreateMenuItem
            label={text.datasetVersionFromUri}
            hint={text.datasetVersionFromUriHint}
            onClick={() => choose('reference')}
          />
        </div>
      )}
    </div>
  );
}

/** 名前と、その下の1行の説明。読み上げでは説明を名前に含めず、補足として読む。 */
function CreateMenuItem({ label, hint, onClick }: { label: string; hint: string; onClick: () => void }) {
  const labelId = useId();
  const hintId = useId();
  return (
    <button
      type="button"
      role="menuitem"
      className="menu-item"
      aria-labelledby={labelId}
      aria-describedby={hintId}
      onClick={onClick}
    >
      <span id={labelId}>{label}</span>
      <span id={hintId} className="dataset-version-create-hint">
        {hint}
      </span>
    </button>
  );
}
