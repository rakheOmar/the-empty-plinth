import type { ReactNode, RefObject } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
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
      <Button
        type="button"
        variant="ghost"
        className="reopen-btn"
        id="reopen-panel"
        aria-label="Open notebook"
        onClick={onReopen}
      >
        <SidebarCollapseIcon size={16} />
        <span>Notebook</span>
      </Button>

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
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                id="collapse-panel"
                aria-label="Collapse notebook"
                onClick={onCollapse}
              >
                <SidebarCollapseIcon size={16} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              Collapse notebook
            </TooltipContent>
          </Tooltip>
        </header>

        <nav className="wb-nav" aria-label="Views">
          {NAV_ROUTES.map((id) => {
            const active = route === id;
            const navButton = (
              <Button
                key={id}
                type="button"
                variant="ghost"
                size="sm"
                className="nav-tab"
                data-nav={id}
                aria-label={NAV_LABELS[id]}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(id, true)}
              >
                <NavIcon route={id} active={active} />
                <span>{NAV_LABELS[id]}</span>
              </Button>
            );

            if (active) return navButton;
            return (
              <Tooltip key={id}>
                <TooltipTrigger asChild>{navButton}</TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {NAV_LABELS[id]}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        <main ref={panelRef} className="wb-body" id="panel" tabIndex={-1}>
          <div className="view-header">
            <h1 className="view-title">{VIEW_TITLES[route]}</h1>
            {meta && (
              <Badge variant="secondary" className="archival-meta-badge">
                {meta}
              </Badge>
            )}
          </div>
          <ToastBanner toast={toast} onDismiss={onDismissToast} />
          {children}
        </main>

        {composer && <div className="wb-composer-wrap">{composer}</div>}
      </aside>
    </>
  );
}
