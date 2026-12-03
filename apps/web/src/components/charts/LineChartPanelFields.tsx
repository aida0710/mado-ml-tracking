import { useState } from 'react';
import { ChartControls } from './ChartControls';
import type { ChartDisplaySettings } from './chartProps';
import type { ChartPanelViewSettings } from './ChartPanelEditor';
import { MAX_PANEL_METRIC_KEYS, type NewLineChartPanel } from '../../lib/chartPanelLayout';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';

/** 線のパネルのメトリクス（MAX_PANEL_METRIC_KEYSまで）と、その軸、平滑化。 */
export function LineChartPanelFields({
  panel,
  view,
  metricKeys,
  onChange,
}: {
  panel: NewLineChartPanel;
  view: ChartPanelViewSettings;
  metricKeys: readonly string[];
  onChange: (change: { panel: NewLineChartPanel; view: ChartPanelViewSettings }) => void;
}) {
  useLocale();
  const [query, setQuery] = useState('');
  const selected = panel.metricKeys;
  const isFull = selected.length >= MAX_PANEL_METRIC_KEYS;
  const normalizedQuery = query.trim().toLowerCase();
  // 選んだキーは、検索で隠れても選択を外せるよう一覧に残す。
  const listed = metricKeys.filter(
    (key) => selected.includes(key) || key.toLowerCase().includes(normalizedQuery),
  );

  function toggleKey(key: string, checked: boolean) {
    const metricKeysNext = checked ? [...selected, key] : selected.filter((item) => item !== key);
    onChange({ panel: { ...panel, metricKeys: metricKeysNext }, view });
  }
  function changeDisplay(settings: ChartDisplaySettings) {
    onChange({
      panel: {
        ...panel,
        xAxis: settings.xAxis,
        yScale: settings.yScale,
        smoothing: settings.smoothing,
        showRange: settings.showRange,
      },
      view: { xScale: settings.xScale, showRaw: settings.showRaw },
    });
  }

  return (
    <>
      <fieldset className="chart-metric-picker">
        <legend>
          {text.chartMetricKeys}{' '}
          <small>{textTemplates.chartMetricKeysSelected(selected.length, MAX_PANEL_METRIC_KEYS)}</small>
        </legend>
        <input
          type="search"
          aria-label={text.chartMetricKeySearch}
          placeholder={text.chartMetricKeySearch}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="chart-metric-options">
          {listed.map((key) => {
            const checked = selected.includes(key);
            return (
              <label className="checkbox-field" key={key}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && isFull}
                  onChange={(event) => toggleKey(key, event.target.checked)}
                />
                <span className="mono">{key}</span>
              </label>
            );
          })}
          {!listed.length && <p className="muted">{text.chartMetricKeyNoMatch}</p>}
        </div>
        {!selected.length && <p className="chart-picker-error">{text.chartMetricKeysRequired}</p>}
      </fieldset>
      <ChartControls
        settings={{
          xAxis: panel.xAxis,
          xScale: view.xScale,
          yScale: panel.yScale,
          smoothing: panel.smoothing,
          showRange: panel.showRange,
          showRaw: view.showRaw,
        }}
        metricKeys={metricKeys}
        onChange={changeDisplay}
      />
    </>
  );
}
