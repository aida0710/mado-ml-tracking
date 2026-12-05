import { formatEnglishCount } from '../formatEnglishCount';
export const lineageText = {
  lineageZoomIn: 'Zoom in',
  lineageZoomOut: 'Zoom out',
  lineageZoomFit: 'Fit to view',
  lineageGraphControls: 'Lineage graph controls',
  lineageOverview: 'Graph overview',
  lineageSearch: 'Search graph',
  lineageSearchPlaceholder: 'Search datasets, Runs, models or code',
  lineageSearchResults: 'Graph search results',
  lineageSearchEmpty: 'No matching items',
  lineageDirection: 'Traversal direction from the selected item',
  both: 'Both',
  upstream: 'Upstream',
  downstream: 'Downstream',
  lineageOpenDetails: 'Open details',
  lineageClearSelection: 'Clear selection',
  lineageNodeHelp: 'Press Enter to select an item. Once selected, open its page with Open details above the graph.',
  lineageRelationHelp: 'A relationship between items. It is also available in the relations table.',
  // 1つの項目への絞り込みをやめる。lineageZoomFitと違い、描く項目そのものが変わる。
  lineageShowWhole: 'Show full graph',
  lineageShowUnrelated: 'Show unconnected items too',
  lineageHideUnrelated: 'Show connected items only',
  lineageOpenModel: 'Lineage for this model',
  lineageFocusMissing: 'The specified item is not in Lineage. Showing the full graph.',
  lineageOtherProject: 'A version in another project that shares its datasets with this one',
  lineageEmpty:
    'No lineage yet. Record dataset versions as the inputs or outputs of a Run, or register the model version a Run produced, and the connections appear here.',
} as const;

export const lineageTextTemplates = {
  lineageMoreResults: (count: number) => formatEnglishCount(count, 'more item'),
  lineageModelFocused: (label: string) => `Showing the lineage connected to “${label}”.`,
  lineageUnrelatedHidden: (count: number) =>
    `${formatEnglishCount(count, 'item')} with no connection to other items ${count === 1 ? 'is' : 'are'} left out of the graph and its search.`,
  lineageUnrelatedShown: (count: number) =>
    `The graph and its search include ${formatEnglishCount(count, 'item')} with no connection to other items.`,
  lineageFocused: (label: string, depth: number) =>
    `Showing only items within ${formatEnglishCount(depth, 'level')} of “${label}”.`,
};
