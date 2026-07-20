// One-action form page. Submits a new equipment placement at the player's
// current position (or via object_gizmo, when available + opted in).

import { useSetupAction, type SetupNav } from '../../SetupTool';
import GlassForm from './GlassForm';
import { type ActionSpec, type FormField } from '../actionSpecs';
import type { SetupPayload } from '../../../types';

interface Props {
  spec: ActionSpec;
  payload: SetupPayload;
  nav: SetupNav;
}

// Append the "Fine-tune position" toggle to the form if both the spec opted
// in and the optional gizmo resource is actually running. Keeps the toggle
// invisible (and unaccidentally-fireable) when object_gizmo isn't installed.
export function fieldsWithGizmo(spec: ActionSpec, payload: SetupPayload): FormField[] {
  if (!spec.gizmoEligible || !payload.gizmoAvailable) return spec.fields;
  return [
    ...spec.fields,
    {
      key: 'useGizmo',
      label: 'Fine-tune position with gizmo',
      type: 'checkbox',
      defaultValue: false,
      hint: 'Spawn a marker prop you can drag with the W/R/S handles. Press Enter to confirm placement; Esc to cancel.',
    },
  ];
}

export default function PlaceForm({ spec, payload, nav }: Props) {
  const action = useSetupAction();
  const fields = fieldsWithGizmo(spec, payload);
  return (
    <GlassForm
      fields={fields}
      submitLabel={spec.submitLabel ?? 'Place at my position'}
      intro={<p>{spec.description}</p>}
      onCancel={() => nav.pop()}
      onSubmit={(values) => {
        action({ type: spec.type, payload: values });
        nav.pop();
      }}
    />
  );
}
