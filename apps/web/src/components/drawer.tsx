'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './icons';

interface DrawerControls {
  close: () => void;
}

/** Open drawers, the top one last. */
const openDrawers: DrawerControls[] = [];

/**
 * The drawer the user is working in, if any. The page behind an open drawer is inert, so whatever
 * they submit comes from the top drawer (forms close it after saving: see useMutation).
 */
export function currentDrawer(): DrawerControls | null {
  return openDrawers.at(-1) ?? null;
}

function unregister(controls: DrawerControls) {
  const index = openDrawers.indexOf(controls);
  if (index !== -1) openDrawers.splice(index, 1);
}

/** Whether this component is inside a drawer. */
const InsideDrawer = createContext(false);

/**
 * A button that opens its content (a create or edit form) in a panel sliding in from the
 * right; a full-screen sheet on phones. Native <dialog>: focus is trapped, Esc closes, the page
 * behind is inert. The content mounts on open, so a form starts fresh each time. A drawer may open
 * another one on top, also from inside a form (e.g. "Add field" on the client form).
 */
export function Drawer({
  title,
  description,
  label,
  buttonClassName = 'btn',
  icon,
  size = 'md',
  defaultOpen = false,
  clearParamOnClose,
  onClosed,
  children,
}: {
  title: string;
  description?: ReactNode;
  /** The opening button's text. */
  label: ReactNode;
  buttonClassName?: string;
  icon?: IconName;
  /** md ≈ 520px (short forms), lg ≈ 720px, xl ≈ 960px (forms with tables). */
  size?: 'md' | 'lg' | 'xl';
  /** Open on first render (e.g. a "New …" link landing on ?new=1). */
  defaultOpen?: boolean;
  /** Query parameter that opened it (defaultOpen), dropped from the URL when closed by hand. */
  clearParamOnClose?: string;
  onClosed?: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const nested = useContext(InsideDrawer);

  const close = useCallback(() => dialog.current?.close(), []);
  // Closed by a successful save (which may be navigating away) rather than by the user.
  const saved = useRef(false);
  const controls = useMemo<DrawerControls>(
    () => ({
      close: () => {
        saved.current = true;
        dialog.current?.close();
      },
    }),
    [],
  );

  const show = useCallback(() => {
    saved.current = false;
    setOpen(true);
    dialog.current?.showModal();
    if (!openDrawers.includes(controls)) openDrawers.push(controls);
  }, [controls]);
  useEffect(() => () => unregister(controls), [controls]);

  useEffect(() => {
    if (defaultOpen) show();
  }, [defaultOpen, show]);

  // Once the content has mounted, start in its first field rather than on the close button.
  useEffect(() => {
    if (!open) return;
    dialog.current
      ?.querySelector<HTMLElement>(
        '.drawer-body :is(input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]))',
      )
      ?.focus();
  }, [open]);

  const panel = (
    <dialog
      ref={dialog}
      className={`drawer drawer-${size}`}
      aria-labelledby={titleId}
      onClose={(e) => {
        // React also passes on the close of a drawer opened from this one.
        if (e.target !== e.currentTarget) return;
        unregister(controls);
        setOpen(false);
        if (clearParamOnClose && !saved.current) {
          const url = new URL(window.location.href);
          if (url.searchParams.has(clearParamOnClose)) {
            url.searchParams.delete(clearParamOnClose);
            window.history.replaceState(null, '', url);
          }
        }
        saved.current = false;
        onClosed?.();
      }}
      // A click on the dimmed area (the dialog itself, outside its panel) closes it.
      onClick={(e) => e.target === e.currentTarget && close()}
      // React events bubble through portals: keep a nested form's submit from the outer form.
      onSubmit={(e) => nested && e.stopPropagation()}
    >
      <div className="drawer-panel">
        <header className="drawer-head">
          <div className="drawer-heading">
            <h2 id={titleId} className="drawer-title">
              {title}
            </h2>
            {description && <p className="drawer-description">{description}</p>}
          </div>
          <button type="button" className="dialog-close" aria-label="Close" onClick={close}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="drawer-body">
          {open && <InsideDrawer.Provider value={true}>{children}</InsideDrawer.Provider>}
        </div>
      </div>
    </dialog>
  );

  return (
    <>
      <button type="button" className={buttonClassName} onClick={show}>
        {icon && <Icon name={icon} size={16} />}
        {label}
      </button>
      {/* Forms cannot contain forms, so a nested drawer lives outside the one that opens it.
          (Drawer content only mounts in the browser, so document exists here.) */}
      {nested ? createPortal(panel, document.body) : panel}
    </>
  );
}
