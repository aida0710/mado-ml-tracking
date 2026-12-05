import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { OperationsAlertBadge } from './OperationsAlertBadge';
import { text } from '../i18n/catalog';

describe('上部バーの運用アラート', () => {
  it('通知のベルではなく警告のアイコンで出し、ツールチップと読み上げを「運用アラート」にする', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <OperationsAlertBadge />
      </MemoryRouter>,
    );
    expect(markup).toContain('lucide-triangle-alert');
    expect(markup).not.toContain('lucide-bell');
    expect(markup).toContain(`aria-label="${text.operationsAlerts}"`);
    expect(markup).toContain(`title="${text.operationsAlerts}"`);
  });
});
