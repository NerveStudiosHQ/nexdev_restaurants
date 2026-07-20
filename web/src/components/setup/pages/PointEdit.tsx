import { useSetupAction, type SetupNav } from '../../SetupTool';
import GlassForm from './GlassForm';
import { fieldsWithGizmo } from './PlaceForm';
import type { ActionSpec } from '../actionSpecs';
import type { SetupPayload, SetupPoint } from '../../../types';

interface Props {
  point: SetupPoint;
  spec: ActionSpec;
  payload: SetupPayload;
  nav: SetupNav;
}

export default function PointEdit({ point, spec, payload, nav }: Props) {
  const action = useSetupAction();
  const fields = fieldsWithGizmo(spec, payload);
  return (
    <GlassForm
      fields={fields}
      initialValues={point.data}
      autoSave
      intro={<p>{spec.description}</p>}
      onCancel={() => nav.pop()}
      onSubmit={(values) => {
        // useGizmo is a synthetic field — keep it out of the persisted data
        // table, just pass it as a sibling so the Lua handler can read it.
        const { useGizmo, ...rest } = values;
        action({
          type: 'editPoint',
          payload: {
            type: point.point_type,
            id: point.id,
            data: { ...point.data, ...rest },
            // moveHere triggers when the player wants the point at their feet
            // — gizmo overrides that with its own coords on the Lua side.
            moveHere: !!useGizmo,
            useGizmo: !!useGizmo,
          },
        });
        // Stay on the page — autoSave fires this on every change. The user
        // navigates back via the "Done" button when they're finished.
      }}
    />
  );
}
