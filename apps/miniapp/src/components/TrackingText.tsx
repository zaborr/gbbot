import { Cell } from '@telegram-apps/telegram-ui';
import { t } from '../i18n/index.js';
import { CopyableValue } from './CopyableValue.js';

/** A shipment tracking number (or link): selectable, to copy, and to open when it is a link. */
export function TrackingText({ value }: { value: string }): React.JSX.Element {
  return <CopyableValue value={value} href={/^https?:\/\//i.test(value) ? value : null} />;
}

/** Carrier and tracking of a shipped order (nothing when neither is set). */
export function ShipmentCells({
  order,
}: {
  order: { carrier: string | null; trackingNumber: string | null };
}): React.JSX.Element | null {
  if (!order.carrier && !order.trackingNumber) return null;
  return (
    <Cell subtitle={order.carrier ? t('order.carrierTracking', { carrier: order.carrier }) : t('order.tracking')} multiline>
      {order.trackingNumber ? <TrackingText value={order.trackingNumber} /> : '—'}
    </Cell>
  );
}
