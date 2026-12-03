import { Icon } from './icons';

/** What a role or organisation has (ticked) and has not (dimmed), read-only. */
export function GrantList({
  items,
}: {
  items: { key: string; name: string; description?: string | null; granted: boolean }[];
}) {
  return (
    <ul className="grant-list">
      {items.map((item) => (
        <li key={item.key} data-granted={item.granted ? '' : undefined}>
          <span className="grant-mark" aria-hidden="true">
            {item.granted && <Icon name="check" size={14} />}
          </span>
          <span>
            {item.name}
            <span className="sr-only">{item.granted ? ' (granted)' : ' (not granted)'}</span>
            {item.description && <span className="cell-sub">{item.description}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
