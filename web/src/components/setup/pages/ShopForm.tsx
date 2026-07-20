import { useSetupAction, type SetupNav } from '../../SetupTool';
import GlassForm from './GlassForm';
import { fieldsWithGizmo } from './PlaceForm';
import { PLACE_ACTIONS } from '../actionSpecs';
import type { SetupPayload } from '../../../types';

interface Props {
  payload: SetupPayload;
  mode: 'create' | 'edit';
  nav: SetupNav;
}

export default function ShopForm({ payload, mode, nav }: Props) {
  const action = useSetupAction();
  const spec = PLACE_ACTIONS.find((s) => s.type === 'addOfflineShop');
  if (!spec) return null;

  const shopPoint = mode === 'edit'
    ? payload.points.find((p) => p.point_type === 'offlineshop')
    : null;

  const fields = fieldsWithGizmo(spec, payload);
  // Only the edit path auto-saves — `create` mode still needs an explicit
  // submit because the offline shop point doesn't exist server-side yet.
  const isEdit = mode === 'edit' && !!shopPoint;

  return (
    <GlassForm
      fields={fields}
      initialValues={shopPoint?.data}
      autoSave={isEdit}
      submitLabel="Place here"
      intro={<p>{spec.description}</p>}
      onCancel={() => nav.pop()}
      onSubmit={(values) => {
        const { useGizmo, ...rest } = values;
        if (mode === 'create' || !shopPoint) {
          action({ type: 'addOfflineShop', payload: { ...rest, useGizmo: !!useGizmo } });
          nav.pop();
          return;
        }
        action({
          type: 'editPoint',
          payload: {
            type: 'offlineshop',
            id: shopPoint.id,
            data: { ...shopPoint.data, ...rest },
            moveHere: !!useGizmo,
            useGizmo: !!useGizmo,
          },
        });
        // autoSave fires this on every change in edit mode — stay on page.
      }}
    />
  );
}
