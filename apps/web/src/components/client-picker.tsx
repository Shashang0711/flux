'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ClientSummaryDto } from '@flux/shared';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { Icon } from './icons';
import { LoadMore } from './load-more';
import styles from './client-picker.module.css';

const labelOf = (c: ClientSummaryDto) => `${c.code} ${c.name}`;
const MAX_HEIGHT = 320;
const GAP = 4;

/**
 * Searchable dropdown of active clients (ARIA combobox). Clients are searched on the server, so
 * every client can be found however many there are. The chosen id is submitted as `name`; text
 * that was typed without choosing a client is dropped.
 */
export function ClientPicker({
  id,
  name,
  required,
  placeholder,
  invalid,
  onSelect,
}: {
  id: string;
  name: string;
  required?: boolean;
  placeholder: string;
  invalid?: boolean;
  onSelect: (clientId: string) => void;
}) {
  const [selected, setSelected] = useState<ClientSummaryDto | null>(null);
  /** What was typed since the list opened; null = show the selected client. */
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const listId = useId();
  const { items, settled, hasMore, loadMore, error, retry } = usePagedSearch<ClientSummaryDto>(
    '/clients',
    'status=ACTIVE',
    typed ?? '',
    open,
  );
  const options = items ?? [];
  // While typing, Enter takes the first match, but never one of an earlier search.
  const current = active >= 0 ? active : typed && settled ? 0 : -1;

  function show() {
    setOpen(true);
    setActive(-1);
  }
  function hide() {
    setOpen(false);
    setTyped(null);
    setActive(-1);
  }
  function choose(client: ClientSummaryDto | null) {
    setSelected(client);
    onSelect(client?.id ?? '');
    hide();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return show();
      if (options.length === 0) return;
      const next = e.key === 'ArrowDown' ? current + 1 : current - 1;
      setActive(Math.max(0, Math.min(options.length - 1, next)));
    } else if (e.key === 'Enter' && open) {
      // Chooses; it must not submit the form.
      e.preventDefault();
      const client = options[current];
      if (client) choose(client);
    } else if (e.key === 'Escape' && open) {
      // Closes the list only, not the drawer around it.
      e.preventDefault();
      hide();
    }
  }

  // The list is a popover (top layer), so the scrolling drawer does not cut it off.
  useLayoutEffect(() => {
    const el = popup.current;
    if (!open || !el) return;
    el.showPopover();
    const place = () => {
      const field = input.current!.getBoundingClientRect();
      const below = window.innerHeight - field.bottom - GAP - 8;
      const above = field.top - GAP - 8;
      const up = below < 200 && above > below;
      el.style.left = `${field.left}px`;
      el.style.width = `${field.width}px`;
      el.style.maxHeight = `${Math.min(MAX_HEIGHT, up ? above : below)}px`;
      el.style.top = up ? 'auto' : `${field.bottom + GAP}px`;
      el.style.bottom = up ? `${window.innerHeight - field.top + GAP}px` : 'auto';
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (active >= 0) {
      popup.current
        ?.querySelector(`[data-index="${active}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    }
  }, [active]);

  return (
    <div className={styles.picker}>
      <input type="hidden" name={name} value={selected?.id ?? ''} />
      <input
        ref={input}
        className={`input ${styles.input}`}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && current >= 0 ? `${listId}-${current}` : undefined}
        aria-invalid={invalid}
        autoComplete="off"
        required={required}
        placeholder={placeholder}
        value={typed ?? (selected ? labelOf(selected) : '')}
        onClick={(e) => {
          if (open) return;
          show();
          // Typing replaces the current client's name.
          e.currentTarget.select();
        }}
        onChange={(e) => {
          if (!open) setOpen(true);
          setActive(-1);
          setTyped(e.target.value);
          if (e.target.value === '' && selected) {
            setSelected(null);
            onSelect('');
          }
        }}
        onKeyDown={onKeyDown}
        onBlur={hide}
      />
      {selected ? (
        <button
          type="button"
          className={styles.clear}
          aria-label={`Clear ${selected.name}`}
          onClick={() => {
            choose(null);
            input.current?.focus();
          }}
        >
          <Icon name="close" size={16} />
        </button>
      ) : (
        <Icon name="chevron" size={16} className={styles.chevron} />
      )}
      {open && (
        <div
          ref={popup}
          popover="manual"
          className={styles.popup}
          // Keep the focus (and so the list) while clicking or scrolling in it.
          onMouseDown={(e) => e.preventDefault()}
        >
          <div id={listId} role="listbox" aria-label="Clients">
            {options.map((c, i) => (
              <div
                key={c.id}
                id={`${listId}-${i}`}
                data-index={i}
                data-active={i === current ? '' : undefined}
                role="option"
                aria-selected={c.id === selected?.id}
                className={styles.option}
                onClick={() => choose(c)}
              >
                <span className={styles.name}>{c.name}</span>
                <span className={styles.code}>
                  {c.code}
                  {c.tradingName && ` · ${c.tradingName}`}
                </span>
              </div>
            ))}
          </div>
          {items === null && !error && <p className={styles.note}>Loading clients…</p>}
          {settled && options.length === 0 && (
            <p className={styles.note}>
              {typed?.trim() ? 'No active client matches this search.' : 'No active clients yet.'}
            </p>
          )}
          <LoadMore hasMore={hasMore} loadMore={loadMore} error={error} retry={retry} />
        </div>
      )}
    </div>
  );
}
