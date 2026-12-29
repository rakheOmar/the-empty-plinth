import type { ReactNode, RefObject } from 'react';
import type { NavRoute, ToastState } from '@/types/game';
import { NAV_LABELS, NAV_ROUTES, VIEW_TITLES } from '@/lib/constants';
import { NavIcon, SidebarCollapseIcon } from '@/components/Icons';
import { ToastBanner } from '@/components/ToastBanner';

export interface WorkbenchProps {
  route: NavRoute;
  meta: string;
  toast: ToastState | null;
  panelRef: RefObject<HTMLElement | null>;
  workbenchRef: RefObject<HTMLElement | null>;
  onNavigate: (route: NavRoute, focusPanel?: boolean) => void;
  onCollapse: () => void;
  onReopen: () => void;
  onToggleSheet: () => void;
  onDismissToast: () => void;
  composer?: ReactNode;
  children: ReactNode;
}

export function Workbench({
  route,
  meta,
  toast,
  panelRef,
  workbenchRef,
  onNavigate,
  onCollapse,
  onReopen,
  onToggleSheet,
  onDismissToast,
  composer,
  children,
}: WorkbenchProps) {
  return (
    <>
      <button
        type="button"
        className="reopen-btn"
        id="reopen-panel"
        aria-label="Open notebook"
        onClick={onReopen}
      >
        <SidebarCollapseIcon size={16} />
        <span>Notebook</span>
      </button>

      <aside
        ref={workbenchRef}
        className={route === 'witness' ? 'workbench dock-full' : 'workbench'}
        id="workbench"
        aria-label="Case notebook"
      >
        <button
          type="button"
          className="sheet-handle"
          id="sheet-toggle"
          aria-label="Expand or shrink notebook"
          onClick={onToggleSheet}
        >
          <span className="sheet-grab" />
        </button>

        <header className="wb-head">
          <a
            className="brand"
            href="#desk"
            id="home-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('establishing', true);
            }}
          >
            <img className="brand-mark" src="/assets/icon.svg" alt="" />
            <span className="brand-title">The Empty Plinth</span>
          </a>
          <button
            type="button"
            className="icon-btn"
            id="collapse-panel"
            title="Collapse notebook"
            aria-label="Collapse notebook"
            onClick={onCollapse}
          >
            <SidebarCollapseIcon size={16} />
          </button>
        </header>

        <nav className="wb-nav" aria-label="Views">
          {NAV_ROUTES.map((id) => {
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                className="nav-tab"
                data-nav={id}
                title={NAV_LABELS[id]}
                aria-label={NAV_LABELS[id]}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(id, true)}
              >
                <NavIcon route={id} active={active} />
                <span>{NAV_LABELS[id]}</span>
              </button>
            );
          })}
        </nav>

        <main ref={panelRef} className="wb-body" id="panel" tabIndex={-1}>
          <div className="view-header">
            <h1 className="view-title">{VIEW_TITLES[route]}</h1>
            {meta && <span className="view-meta">{meta}</span>}
          </div>
          <ToastBanner toast={toast} onDismiss={onDismissToast} />
          {children}
        </main>

        {composer && <div className="wb-composer-wrap">{composer}</div>}
      </aside>
    </>
  );
}
