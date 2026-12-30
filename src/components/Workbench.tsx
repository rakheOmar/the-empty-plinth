import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { CaretDown, CaretLeft, CaretRight, CaretUp } from '@phosphor-icons/react';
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
  workbenchRef: RefObject<HTMLElement | null>;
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
  const navRef = useRef<HTMLElement | null>(null);
  const navFrameRef = useRef<HTMLDivElement | null>(null);
  const reopenRef = useRef<HTMLButtonElement | null>(null);
  const collapsed = layout === 'collapsed';
  const expanded = layout === 'sheet_expanded';
  const dockToast = !collapsed && toast?.type === 'info';
  const sectionKey = NAV_ITEMS.find((item) => item.id === route)?.key ?? '0';

  const alignTab = (nav: HTMLElement, tab: HTMLElement) => {
    if (nav.scrollWidth <= nav.clientWidth) return;
    const viewport = nav.getBoundingClientRect();
    const bounds = tab.getBoundingClientRect();
    const inset = 16;
    // Keep keyboard and route changes immediate, without a distracting scroll animation.
    if (bounds.left < viewport.left + inset) nav.scrollLeft += bounds.left - viewport.left - inset;
    else if (bounds.right > viewport.right - inset) nav.scrollLeft += bounds.right - viewport.right + inset;
  };

  useEffect(() => {
    const nav = navRef.current;
    const frame = navFrameRef.current;
    if (!nav || !frame || collapsed) return;
    const updateOverflow = () => {
      const max = nav.scrollWidth - nav.clientWidth;
      frame.toggleAttribute('data-more-before', nav.scrollLeft > 1);
      frame.toggleAttribute('data-more-after', max - nav.scrollLeft > 1);
      if (max > 1) nav.setAttribute('aria-describedby', 'views-overflow-hint');
      else nav.removeAttribute('aria-describedby');
    };
    const keepActiveVisible = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (active) alignTab(nav, active);
      updateOverflow();
    };
    keepActiveVisible();
    nav.addEventListener('scroll', updateOverflow, { passive: true });
    window.addEventListener('resize', keepActiveVisible);
    return () => {
      nav.removeEventListener('scroll', updateOverflow);
      window.removeEventListener('resize', keepActiveVisible);
    };
  }, [route, collapsed]);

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

      <aside
        ref={workbenchRef}
        className="workbench"
        id="workbench"
        aria-label="Case notebook"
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
            <img className="brand-mark" src="/assets/icon.svg" width={42} height={42} alt="" />
            <span className="brand-copy">
              <span className="brand-kicker">Alderbrook Civic Hall</span>
              <span className="brand-title">The Empty Plinth</span>
            </span>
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

        <div ref={navFrameRef} className="wb-nav-frame">
          <nav ref={navRef} className="wb-nav" aria-label="Views"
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
                  aria-label={label}
                  aria-current={active ? 'page' : undefined}
                  aria-keyshortcuts={key === '0' ? '0 Escape' : key}
                  title={`${label} · ${key === '0' ? '0 or Esc' : key}`}
                  onClick={() => onNavigate(id, true)}
                >
                  <NavIcon route={id} active={active} />
                  <span className="nav-label">{label}</span>
                  <span className="nav-key" aria-hidden="true">{key}</span>
                </Button>
              );
            })}
          </nav>
          <span className="wb-nav-more wb-nav-more-before" aria-hidden="true"><CaretLeft size={12} weight="bold" /></span>
          <span className="wb-nav-more wb-nav-more-after" aria-hidden="true"><CaretRight size={12} weight="bold" /></span>
          <span className="sr-only" id="views-overflow-hint">More views are available by scrolling horizontally or moving focus through the view controls.</span>
        </div>

        <main ref={panelRef} className="wb-body" id="panel" tabIndex={-1}>
          <div className="view-header">
            <span className="view-kicker" aria-hidden="true">TC-1976 / FILE {sectionKey.padStart(2, '0')}</span>
            {meta && <span className="archival-meta-badge">{meta}</span>}
            <h1 className="view-title">{VIEW_TITLES[route]}</h1>
          </div>
          {toast?.type !== 'info' && <ToastBanner toast={toast} onDismiss={onDismissToast} />}
          {children}
        </main>

        {(operationControl || composer || dockToast) && <div className="wb-composer-wrap">
          {dockToast && <ToastBanner toast={toast} onDismiss={onDismissToast} />}
          {operationControl}{composer}
        </div>}
      </aside>
    </>
  );
}
