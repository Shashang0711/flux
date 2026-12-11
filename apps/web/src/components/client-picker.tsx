'use client';

import type { ClientSummaryDto } from '@flux/shared';
import { SearchPicker } from './search-picker';

/** Searchable dropdown of active clients; the chosen id is submitted as `name`. */
export function ClientPicker({
  onSelect,
  ...props
}: {
  id: string;
  name: string;
  required?: boolean;
  placeholder: string;
  invalid?: boolean;
  onSelect: (clientId: string) => void;
}) {
  return (
    <SearchPicker<ClientSummaryDto>
      {...props}
      onSelect={(client) => onSelect(client?.id ?? '')}
      path="/clients"
      filters="status=ACTIVE"
      labelOf={(c) => `${c.code} ${c.name}`}
      primary={(c) => c.name}
      secondary={(c) => (c.tradingName ? `${c.code} · ${c.tradingName}` : c.code)}
      listLabel="Clients"
      loadingText="Loading clients…"
      emptyText={(searched) =>
        searched ? 'No active client matches this search.' : 'No active clients yet.'
      }
    />
  );
}
