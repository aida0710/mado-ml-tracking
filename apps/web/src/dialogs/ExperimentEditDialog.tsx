import type { Experiment } from '@mmt/contracts';
import { trackingApi } from '../api/tracking';
import { FormDialog } from '../components/FormDialog';
import { tagChangesBetween } from '../lib/experimentTags';
import { getFieldValue, parseStringMap } from '../lib/formValues';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/** タグのJSONを、読める形に字下げして入力欄に出すときの幅。 */
const TAGS_JSON_INDENT = 2;

/** Experimentの名前・説明・タグを変える。タグは欄から消したキーを消す。 */
export function ExperimentEditDialog({
  experiment,
  onClose,
  onSaved,
}: {
  experiment: Experiment;
  onClose: () => void;
  onSaved: (experiment: Experiment) => void;
}) {
  useLocale();
  return (
    <FormDialog
      title={text.editExperiment}
      fields={[
        { name: 'name', label: text.name, required: true, defaultValue: experiment.name },
        {
          name: 'description',
          label: text.description,
          type: 'textarea',
          defaultValue: experiment.description,
        },
        {
          name: 'tags',
          label: `${text.tags} (JSON)`,
          type: 'textarea',
          defaultValue: JSON.stringify(experiment.tags, null, TAGS_JSON_INDENT),
          hint: text.experimentTagsHint,
        },
      ]}
      onClose={onClose}
      onSubmit={(values) =>
        trackingApi.updateExperiment(experiment.projectId, experiment.id, {
          name: getFieldValue(values, 'name'),
          description: getFieldValue(values, 'description'),
          tags: tagChangesBetween(experiment.tags, parseStringMap(getFieldValue(values, 'tags'))),
        })
      }
      onSaved={onSaved}
    />
  );
}
