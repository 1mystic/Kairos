import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { CheckIcon, ChevronDownIcon, PlusIcon, SettingsIcon, TargetIcon } from '../components/icons';
import { planDate } from '../onboarding/profileModel';
import { examLabel } from '../plan/syllabus';
import { canAddProfile, daysWords, sortProfiles } from './model';
import { useActiveExam } from './useActiveExam';
import './exams.css';

const MENU_W = 344;
const EDGE = 16;

/** The rail is narrower than the menu, so pin the menu to the viewport under the trigger and keep it on screen. */
function menuPos(trigger: HTMLElement): CSSProperties {
  const r = trigger.getBoundingClientRect();
  const top = r.bottom + 8;
  const width = Math.min(MENU_W, window.innerWidth - 2 * EDGE);
  const left = Math.max(EDGE, Math.min(r.left, window.innerWidth - width - EDGE));
  return { position: 'fixed', top, left, width, maxHeight: `calc(100dvh - ${top + EDGE}px)` };
}

/**
 * "Preparing for: <exam>" in the app shell. No profile yet: nothing. One profile: a chip that links to /exams (no dropdown).
 * Several: a menu of profiles (with days to go or "no date"), then "Manage exams" and "Add an exam".
 * `sidebar` matches the nav items' width; `topbar` is the compact chip beside the theme toggle on phones.
 */
export function ExamSwitcher({ variant = 'sidebar' }: { variant?: 'sidebar' | 'topbar' }) {
  const { loading, profiles, state, active, setActive } = useActiveExam();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<CSSProperties>();
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const today = planDate(new Date());

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    // the menu is pinned to where the trigger was: close it when the trigger moves
    const moved = () => setOpen(false);
    document.addEventListener('mousedown', away);
    window.addEventListener('resize', moved);
    return () => {
      document.removeEventListener('mousedown', away);
      window.removeEventListener('resize', moved);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const items = box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]');
    const on = box.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? items?.[0];
    on?.focus({ preventScroll: true });
  }, [open]);

  if (loading || profiles.length === 0 || !active) return null;
  const label = examLabel(active.exam);
  const sidebar = variant === 'sidebar';

  if (profiles.length === 1) {
    return (
      <Link to="/exams" className={sidebar ? 'nav-item exam-trigger' : 'btn btn-quiet max-w-40'} aria-label={`Preparing for ${label}. Manage exams`} data-testid="exam-switcher">
        <TargetIcon width={20} height={20} className="shrink-0" />
        <span className={sidebar ? 'nav-label min-w-0' : 'truncate'}><span className="block text-caption text-slate">Preparing for</span><span className="block truncate">{label}</span></span>
      </Link>
    );
  }

  const show = () => { if (trigger.current) setPos(menuPos(trigger.current)); setOpen(true); };
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus(); };
  const pick = async (exam: string) => {
    setBusy(true);
    try { await setActive(exam); } finally { setBusy(false); close(); }
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
  };

  return (
    <div className="relative min-w-0" ref={box} onKeyDown={onKey} data-testid="exam-switcher">
      <button
        ref={trigger}
        type="button"
        className={sidebar ? 'nav-item exam-trigger w-full' : 'btn btn-quiet max-w-40'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Preparing for ${label}. Switch exam`}
        disabled={busy}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); show(); } }}
      >
        <TargetIcon width={20} height={20} className="shrink-0" />
        <span className={sidebar ? 'nav-label min-w-0 flex-1 text-left' : 'min-w-0 flex-1 truncate text-left'}>
          <span className="block text-caption text-slate">Preparing for</span>
          <span className="block truncate">{label}</span>
        </span>
        <ChevronDownIcon width={16} height={16} className={sidebar ? 'shrink-0 side-only-wide' : 'shrink-0'} aria-hidden />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Your exams" className="menu exam-menu" style={pos}>
          {sortProfiles(state, today).map((p) => {
            const on = p.exam === state.active;
            return (
              <button key={p.exam} type="button" role="menuitemradio" aria-checked={on} className="menu-item exam-item" onClick={() => void pick(p.exam)}>
                <span className="min-w-0 flex-1 truncate">{examLabel(p.exam)}</span>
                <span className="exam-item-days tabular">{daysWords(p, today)}</span>
                <span className="exam-item-check">{on && <CheckIcon width={20} height={20} />}</span>
              </button>
            );
          })}
          <div role="separator" className="exam-menu-rule" />
          {canAddProfile(state) && <Link role="menuitem" to="/exams/add" className="menu-item" onClick={() => close(false)}><PlusIcon width={20} height={20} className="text-slate" />Add an exam</Link>}
          <Link role="menuitem" to="/exams" className="menu-item" onClick={() => close(false)}><SettingsIcon width={20} height={20} className="text-slate" />Manage exams</Link>
        </div>
      )}
    </div>
  );
}
