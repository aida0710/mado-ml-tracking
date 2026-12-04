import { useId } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { usePopover } from '@mado/design-system/react';
import type { DatasetVersionSource } from '../dialogs/DatasetVersionDialog';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * データセットのバージョンを作る入口。作り方（フォルダのファイルをアップロードする、URIを登録する）を
 * 選ぶと、その作り方のダイアログを開く。
 */
export function DatasetVersionCreateMenu({ onChoose }: { onChoose: (source: DatasetVersionSource) => void }) {
  useLocale();
  const menuId = useId();
  const { pathname } = useLocation();
  const { container: popoverContainer, isOpen, toggle, close } = usePopover({ closeKey: pathname });
  function choose(source: DatasetVersionSource) {
    close();
    onChoose(source);
  }
  return (
    <div className="dataset-version-create" ref={popoverContainer}>
      <button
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
        <div className="popover menu dataset-version-create-popover" id={menuId} role="menu">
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
