import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CaretDown, CaretLeft, CaretRight, CaretUp, SquaresFour } from '@phosphor-icons/react';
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
  const navRef = useRef<HTMLDivElement | null>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: true });
  const scrollViews = (direction: -1 | 1) => {
    const nav = navRef.current;
    if (nav) nav.scrollBy({ left: direction * nav.clientWidth });
  };
  const reopenRef = useRef<HTMLButtonElement | null>(null);
  const collapsed = layout === 'collapsed';
  const expanded = layout === 'sheet_expanded';
  const dockToast = !collapsed && toast?.type === 'info';
  const [showAll, setShowAll] = useState(false);
  const viewsRef = useRef<HTMLButtonElement>(null);

  const alignTab = (nav: HTMLElement, tab: HTMLElement) => {
    if (nav.scrollWidth <= nav.clientWidth) return;
    const viewport = nav.getBoundingClientRect();
    const bounds = tab.getBoundingClientRect();
    // Keep keyboard and route changes immediate, without a distracting scroll animation.
    if (bounds.left < viewport.left) nav.scrollLeft += bounds.left - viewport.left;
    else if (bounds.right > viewport.right) nav.scrollLeft += bounds.right - viewport.right;
  };

  useLayoutEffect(() => {
    setShowAll(false);
  }, [route, collapsed]);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav || collapsed) return;
    const updateOverflow = () => {
      const max = nav.scrollWidth - nav.clientWidth;
      const left = nav.scrollLeft > 1;
      const right = max - nav.scrollLeft > 1;
      setCanScroll(prev => prev.left === left && prev.right === right ? prev : { left, right });
    };
    const keepActiveVisible = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (active && !showAll) alignTab(nav, active);
      updateOverflow();
    };
    keepActiveVisible();
    nav.addEventListener('scroll', updateOverflow, { passive: true });
    window.addEventListener('resize', keepActiveVisible);
    return () => {
      nav.removeEventListener('scroll', updateOverflow);
      window.removeEventListener('resize', keepActiveVisible);
    };
  }, [route, collapsed, showAll]);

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
        onKeyDown={(event) => {
          if (showAll && event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            setShowAll(false);
            viewsRef.current?.focus();
          }
        }}
        ref={workbenchRef}
        className="workbench"
        id="workbench"
        aria-hidden={collapsed || undefined}
        inert={collapsed}
      >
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
            <img className="brand-mark" src="/assets/icon.svg" width={28} height={28} alt="" />
            <span className="brand-title">The Empty Plinth</span>
          </a>
          <div className="wb-window-controls">
            <Button
              ref={viewsRef}
              type="button"
              variant="ghost"
              className="views-toggle"
              aria-controls="notebook-views"
              aria-expanded={showAll}
              aria-label={showAll ? 'Show compact views' : 'Show all views'}
              onClick={() => setShowAll(!showAll)}
            >
              <SquaresFour size={18} aria-hidden="true" />
              <span>Views</span>
            </Button>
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
              {expanded ? <CaretDown size={17} weight="regular" aria-hidden="true" /> : <CaretUp size={17} weight="regular" aria-hidden="true" />}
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

        <nav
          aria-label="Views"
          aria-describedby={showAll ? undefined : 'views-overflow-hint'}
          className="wb-nav-frame"
          data-expanded={showAll || undefined}
        >
          {!showAll && (
            <Button type="button" variant="ghost" className="nav-scroll" aria-label="Scroll views left"
              aria-controls="notebook-views" disabled={!canScroll.left} onClick={() => scrollViews(-1)}>
              <CaretLeft size={15} aria-hidden="true" />
            </Button>
          )}
          <div id="notebook-views" ref={navRef} className="wb-nav"
            onFocusCapture={(event) => {
              const tab = (event.target as HTMLElement).closest<HTMLElement>('.nav-tab');
              if (tab) alignTab(event.currentTarget, tab);
            }}
          >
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
                  aria-label={showAll ? undefined : label}
                  aria-current={active ? 'page' : undefined}
                  aria-keyshortcuts={key === '0' ? '0 Escape' : key}
                  title={`${label} · ${key === '0' ? '0 or Esc' : key}`}
                  onClick={() => {
                    setShowAll(false);
                    onNavigate(id, true);
                  }}
                >
                  {showAll && <NavIcon route={id} active={active} />}
                  <span className="nav-label">{label}</span>
                  {showAll && <kbd> {key}</kbd>}
                </Button>
              );
            })}
          </div>
          {!showAll && (
            <Button type="button" variant="ghost" className="nav-scroll" aria-label="Scroll views right"
              aria-controls="notebook-views" disabled={!canScroll.right} onClick={() => scrollViews(1)}>
              <CaretRight size={15} aria-hidden="true" />
            </Button>
          )}
          {!showAll && (
            <span className="sr-only" id="views-overflow-hint">
              Scroll horizontally or select Show all views to see every section.
            </span>
          )}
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
