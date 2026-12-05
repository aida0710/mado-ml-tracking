import { useState } from 'react';
import type { TokenScope } from '@mmt/contracts';
import { TokenDialog } from '../dialogs/TokenDialog';
import { useProject } from '../hooks/useProject';

/**
 * このProjectで使う自分のtokenを発行するダイアログを開く。案内のボタンは、案内に要るscopeを
 * 選んだ状態で開く（`scopes`）。Viewerはその書き込みのscopeを持てず、tokenが断られるので、
 * `scopes`を渡したボタンは出さない。`scopes`が無ければ、ダイアログが自分のRoleで持てる用途を出す。
 */
export function ProjectTokenButton({
  label,
  scopes,
  onCreated,
}: {
  label: string;
  scopes?: readonly TokenScope[];
  onCreated?: () => void;
}) {
  const { project, canEdit } = useProject();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  if (scopes && !canEdit) return null;
  return (
    <>
      <button type="button" className="button small" onClick={() => setIsDialogOpen(true)}>
        {label}
      </button>
      {isDialogOpen && (
        <TokenDialog
          project={project}
          initialScopes={scopes}
          onClose={() => setIsDialogOpen(false)}
          onCreated={() => onCreated?.()}
        />
      )}
    </>
  );
}
