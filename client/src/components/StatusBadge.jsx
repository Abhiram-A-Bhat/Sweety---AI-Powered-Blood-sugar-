import { STATUS } from '../lib/slots';

export default function StatusBadge({ status }) {
  const info = STATUS[status];
  if (!info) return null;
  return (
    <span className={`badge badge-${status}`} title={info.hint}>
      {info.label}
    </span>
  );
}
