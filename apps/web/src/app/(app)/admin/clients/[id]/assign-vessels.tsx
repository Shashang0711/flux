'use client';

import { useState, type FormEvent } from 'react';
import {
  MAX_VESSELS_PER_ASSIGNMENT,
  type ClientDto,
  type ReferenceItemDto,
  type VesselSummaryDto,
} from '@flux/shared';
import { useClientFleets } from '@/components/client-link-fields';
import { Drawer } from '@/components/drawer';
import { Field, FormStatus } from '@/components/field';
import { LoadMore } from '@/components/load-more';
import { useMutation } from '@/hooks/use-mutation';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { apiFetch } from '@/lib/api';
import styles from './assign-vessels.module.css';

/** Client's Vessels tab: picks vessels that have no client yet and assigns them to this one. */
export function AssignVessels({
  client,
  relationshipTypes,
}: {
  client: ClientDto;
  relationshipTypes: ReferenceItemDto[];
}) {
  return (
    <Drawer
      title={`Assign vessels to ${client.name}`}
      description="Only active vessels without a client are listed. This becomes their primary client."
      label="Assign vessels"
      buttonClassName="btn btn-primary"
      icon="plus"
      size="lg"
    >
      <AssignVesselsForm client={client} relationshipTypes={relationshipTypes} />
    </Drawer>
  );
}

function AssignVesselsForm({
  client,
  relationshipTypes,
}: {
  client: ClientDto;
  relationshipTypes: ReferenceItemDto[];
}) {
  const [search, setSearch] = useState('');
  const list = usePagedSearch<VesselSummaryDto>(
    '/vessels',
    'assignment=unassigned&status=ACTIVE',
    search,
  );
  const vessels = list.items;
  // Kept across searches, so vessels found one by one can be assigned together.
  const [selected, setSelected] = useState<VesselSummaryDto[]>([]);
  const fleets = useClientFleets(client.id);
  const { pending, error, fields, run } = useMutation();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(
      () =>
        apiFetch(`/clients/${client.id}/vessels`, {
          method: 'POST',
          body: JSON.stringify({
            vesselIds: selected.map((v) => v.id),
            relationshipTypeId: data.get('relationshipTypeId'),
            fleetId: data.get('fleetId') ?? '',
            startDate: data.get('startDate'),
          }),
        }),
      {
        success:
          selected.length === 1 ? '1 vessel assigned' : `${selected.length} vessels assigned`,
      },
    );
  }

  const isSelected = (v: VesselSummaryDto) => selected.some((s) => s.id === v.id);
  const full = selected.length >= MAX_VESSELS_PER_ASSIGNMENT;
  // Selected vessels stay visible when the search no longer matches them.
  const shown = [
    ...selected.filter((s) => !vessels?.some((v) => v.id === s.id)),
    ...(vessels ?? []),
  ];

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div className={styles.picker} role="group" aria-label="Vessels without a client">
        <input
          className={styles.search}
          type="search"
          aria-label="Find a vessel"
          placeholder="Search name, previous name, IMO or vessel code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          // Enter searches (as you type); it must not submit the assignment.
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        />
        <div className={styles.list}>
          {shown.map((v) => (
            <label key={v.id} className={styles.row}>
              <input
                type="checkbox"
                checked={isSelected(v)}
                disabled={full && !isSelected(v)}
                onChange={(e) =>
                  setSelected((all) =>
                    e.target.checked ? [...all, v] : all.filter((s) => s.id !== v.id),
                  )
                }
              />
              <span className={styles.vessel}>
                <span className={styles.name}>{v.name}</span>
                <span className={styles.ids}>
                  {v.code}
                  {v.imoNumber && ` · IMO ${v.imoNumber}`}
                </span>
              </span>
              {v.vesselType && <span className={styles.type}>{v.vesselType.name}</span>}
            </label>
          ))}
          {vessels === null && !list.error && <p className={styles.empty}>Loading vessels…</p>}
          {list.settled && vessels?.length === 0 && (
            <p className={styles.empty}>
              {search.trim()
                ? 'No vessel without a client matches this search.'
                : 'Every active vessel already has a client.'}
            </p>
          )}
          <LoadMore
            hasMore={list.hasMore}
            loadMore={list.loadMore}
            error={list.error}
            retry={list.retry}
          />
        </div>
        <div className={styles.foot}>
          <span>
            {list.total.toLocaleString('en-GB')} {search.trim() ? 'found' : 'without a client'}
          </span>
          <span className={selected.length > 0 ? styles.count : undefined} aria-live="polite">
            {selected.length} selected{full && ' (the most at a time)'}
          </span>
        </div>
      </div>
      <div className="grid-2">
        <Field label="Relationship" htmlFor="assign-relationship" error={fields.relationshipTypeId}>
          <select className="select" id="assign-relationship" name="relationshipTypeId">
            <option value="">Choose a relationship</option>
            {relationshipTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Since" htmlFor="assign-start" error={fields.startDate}>
          <input className="input" type="date" id="assign-start" name="startDate" />
        </Field>
      </div>
      <Field
        label="Fleet"
        htmlFor="assign-fleet"
        hint={fleets.length === 0 ? 'This client has no fleets yet' : undefined}
        error={fields.fleetId}
      >
        <select className="select" id="assign-fleet" name="fleetId" disabled={fleets.length === 0}>
          <option value="">— (no fleet)</option>
          {fleets.map((f) => (
            <option key={f.id} value={f.id}>
              {f.code} {f.name}
            </option>
          ))}
        </select>
      </Field>
      <FormStatus error={error} fields={fields} />
      <div className="form-actions">
        <button
          className="btn btn-primary"
          type="submit"
          disabled={pending || selected.length === 0}
        >
          {pending
            ? 'Assigning…'
            : selected.length === 0
              ? 'Assign vessels'
              : `Assign ${selected.length} vessel${selected.length === 1 ? '' : 's'}`}
        </button>
      </div>
    </form>
  );
}
