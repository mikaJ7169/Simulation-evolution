import type { ReactNode } from 'react';

export type IconName = 'play' | 'pause' | 'step' | 'reset' | 'save' | 'upload' | 'plus' | 'trash' | 'chevron' | 'users' | 'map' | 'settings' | 'chart' | 'scroll' | 'search' | 'zoomIn' | 'zoomOut' | 'locate' | 'close' | 'building' | 'info' | 'menu' | 'left' | 'right' | 'heart' | 'bolt' | 'edit' | 'check';

export function Icon({ name, size = 18, className = '' }: { name: IconName; size?: number; className?: string }) {
  let content: ReactNode;
  switch (name) {
    case 'play': content = <path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none" />; break;
    case 'pause': content = <><path d="M8 5v14M16 5v14" strokeWidth="3" /></>; break;
    case 'step': content = <><path d="m6 5 10 7L6 19Z" fill="currentColor" stroke="none" /><path d="M18 5v14" /></>; break;
    case 'reset': content = <><path d="M4 9a8 8 0 1 1 1 8" /><path d="M4 4v5h5" /></>; break;
    case 'save': content = <><path d="M5 3h12l3 3v15H4V3Z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></>; break;
    case 'upload': content = <><path d="M12 16V3m-5 5 5-5 5 5" /><path d="M4 14v7h16v-7" /></>; break;
    case 'plus': content = <path d="M12 5v14M5 12h14" />; break;
    case 'trash': content = <><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6" /></>; break;
    case 'chevron': content = <path d="m7 9 5 5 5-5" />; break;
    case 'users': content = <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5v1" /></>; break;
    case 'map': content = <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z" /><path d="M9 3v15M15 6v15" /></>; break;
    case 'settings': content = <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></>; break;
    case 'chart': content = <><path d="M4 3v18h17" /><path d="m7 15 4-5 3 3 5-7" /></>; break;
    case 'scroll': content = <><path d="M6 3h12v18H6a3 3 0 0 1 0-6h12" /><path d="M9 7h6M9 11h6" /></>; break;
    case 'search': content = <><circle cx="10" cy="10" r="6" /><path d="m15 15 6 6" /></>; break;
    case 'zoomIn': content = <><circle cx="10" cy="10" r="6" /><path d="m15 15 6 6M10 7v6M7 10h6" /></>; break;
    case 'zoomOut': content = <><circle cx="10" cy="10" r="6" /><path d="m15 15 6 6M7 10h6" /></>; break;
    case 'locate': content = <><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>; break;
    case 'close': content = <path d="m6 6 12 12M18 6 6 18" />; break;
    case 'building': content = <><path d="M4 21V8l8-5 8 5v13M8 21v-5h8v5M8 9h.01M12 9h.01M16 9h.01" /></>; break;
    case 'info': content = <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>; break;
    case 'menu': content = <path d="M4 6h16M4 12h16M4 18h16" />; break;
    case 'left': content = <path d="m15 5-7 7 7 7" />; break;
    case 'right': content = <path d="m9 5 7 7-7 7" />; break;
    case 'heart': content = <path d="M20 5a5 5 0 0 0-8-1 5 5 0 0 0-8 1c-3 5 8 15 8 15s11-10 8-15Z" />; break;
    case 'bolt': content = <path d="m13 2-9 12h7l-1 8 9-12h-7Z" />; break;
    case 'edit': content = <><path d="m4 16-1 5 5-1L20 8l-4-4Z" /><path d="m14 6 4 4" /></>; break;
    case 'check': content = <path d="m5 12 4 4L19 6" />; break;
  }
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{content}</svg>;
}
