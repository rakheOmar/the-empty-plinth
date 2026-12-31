import { useRef, type ReactNode, type RefObject } from 'react';
import { CaretDown, CaretUp } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { NavRoute, PanelLayout, ToastState } from '@/types/game';
import { NAV_ITEMS, VIEW_TITLES } from '@/lib/constants';
import { NavIcon, SidebarCollapseIcon } from '@/components/Icons';
import { ToastBanner } from '@/components/ToastBanner';

export interface WorkbenchProps {
  route: NavRoute;
  layout: PanelLayout;
  meta: string;
  toast: ToastState | null;
  panelRef: RefObject<HTMLElement | null>;
  workbenchRef: RefObject<HTMLDivElement | null>;
  onNavigate: (route: NavRoute, focusPanel?: boolean) => void;
  onCollapse: () => void;
  onReopen: () => void;
  onToggleSheet: () => void;
  onDismissToast: () => void;
  operationControl?: ReactNode;
  composer?: ReactNode;
  children: ReactNode;
}

export function Workbench({
  route,
  layout,
  meta,
  toast,
  panelRef,
  workbenchRef,
  onNavigate,
  onCollapse,
  onReopen,
  onToggleSheet,
  onDismissToast,
  operationControl,
  composer,
  children,
}: WorkbenchProps) {
  const reopenRef = useRef<HTMLButtonElement | null>(null);
  const collapsed = layout === 'collapsed';
  const expanded = layout === 'sheet_expanded';
  const dockToast = !collapsed && toast?.type === 'info';

  return (
    <>
      <Button
        ref={reopenRef}
        type="button"
        variant="ghost"
        className="reopen-btn"
        id="reopen-panel"
        aria-label="Open notebook"
        aria-controls="workbench"
        aria-expanded={!collapsed}
        onClick={() => {
          onReopen();
          requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
        }}
      >
        <SidebarCollapseIcon size={18} />
        <span>Case file</span>
      </Button>

      <div
        ref={workbenchRef}
        className="workbench"
        id="workbench"
        aria-hidden={collapsed || undefined}
        inert={collapsed}
      >
        <header className="wb-head">
          <a
            className="brand"
            href="#panel"
            id="home-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('establishing', true);
            }}
          >
            <img className="brand-mark" src="/assets/icon.svg" width={28} height={28} alt="" />
            <span className="brand-title">The Empty Plinth</span>
          </a>
          <div className="wb-window-controls">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="sheet-handle"
              id="sheet-toggle"
              aria-controls="workbench"
              aria-label={expanded ? 'Shrink notebook' : 'Expand notebook'}
              aria-expanded={expanded}
              title={expanded ? 'Shrink notebook' : 'Expand notebook'}
              onClick={onToggleSheet}
            >
              {expanded ? <CaretDown size={17} weight="fill" aria-hidden="true" /> : <CaretUp size={17} weight="fill" aria-hidden="true" />}
              <span className="sheet-label">{expanded ? 'Shrink' : 'Expand'}</span>
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="wb-collapse-btn"
                  id="collapse-panel"
                  aria-label="Collapse notebook"
                  aria-controls="workbench"
                  onClick={() => {
                    onCollapse();
                    requestAnimationFrame(() => reopenRef.current?.focus({ preventScroll: true }));
                  }}
                >
                  <SidebarCollapseIcon size={18} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Collapse notebook
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

        <nav aria-label="Views" className="wb-nav-frame">
          <div id="notebook-views" className="wb-nav">
            {NAV_ITEMS.map(({ id, label, key }) => {
              const active = route === id;
              return (
                <Button
                  key={id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="nav-tab"
                  data-nav={id}
                  aria-current={active ? 'page' : undefined}
                  aria-keyshortcuts={key === '0' ? '0 Escape' : key}
                  title={`${label} · ${key === '0' ? '0 or Esc' : key}`}
                  onClick={() => onNavigate(id, true)}
                >
                  <NavIcon route={id} active={active} />
                  <span className="nav-label">{label}</span>
                  <kbd aria-hidden="true">{key}</kbd>
                </Button>
              );
            })}
          </div>
        </nav>

        <main aria-label="Case notebook" ref={panelRef} className="wb-body" id="panel" tabIndex={-1}>
          <div className="view-header">
            <h1 className="view-title">{VIEW_TITLES[route]}</h1>
            {meta && <span className="archival-meta-badge">{meta}</span>}
          </div>
          {toast?.type !== 'info' && <ToastBanner toast={toast} onDismiss={onDismissToast} />}
          {children}
        </main>

        {(operationControl || composer || dockToast) && <div className="wb-composer-wrap">
          {dockToast && <ToastBanner toast={toast} onDismiss={onDismissToast} />}
          {operationControl}{composer}
        </div>}
      </div>
    </>
  );
}
