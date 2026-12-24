import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type PageHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
};

export default function PageHeader({ title, subtitle, leading, actions }: PageHeaderProps) {
  const [targets, setTargets] = useState<{ left: HTMLElement; actions: HTMLElement } | null>(null);

  useLayoutEffect(() => {
    const left = document.getElementById('app-topbar-left');
    const actionSlot = document.getElementById('app-topbar-actions');
    if (left && actionSlot) setTargets({ left, actions: actionSlot });
  }, []);

  if (!targets) return null;

  return (
    <>
      {createPortal(
        <div className="app-topbar-heading">
          {leading ? <div className="app-topbar-leading">{leading}</div> : null}
          <div className="app-topbar-copy">
            <h1 className="page-title">{title}</h1>
            {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
          </div>
        </div>,
        targets.left,
      )}
      {actions
        ? createPortal(<div className="page-header-actions">{actions}</div>, targets.actions)
        : null}
    </>
  );
}
