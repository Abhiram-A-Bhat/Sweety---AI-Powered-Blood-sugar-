import { STATUS } from '../lib/slots';

/** A pill with a small lit LED in the status colour. */
export default function StatusBadge({ status }) {
  const info = STATUS[status];
  if (!info) return null;
  return (
    <span className={`badge badge-${status}`} title={info.hint}>
      <span className="led" aria-hidden="true" />
      {info.label}
    </span>
  );
}
