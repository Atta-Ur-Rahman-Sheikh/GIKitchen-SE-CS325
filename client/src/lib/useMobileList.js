import { useEffect, useSyncExternalStore } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const phone = window.matchMedia('(max-width: 760px)');
function watchPhone(listener) {
  phone.addEventListener('change', listener);
  return () => phone.removeEventListener('change', listener);
}

export function usePhone() {
  return useSyncExternalStore(watchPhone, () => phone.matches);
}

// Keep the most recent recipe-list position per page. A fresh tab tap starts at the top.
const visits = new Map();

export function useMobileList() {
  const mobile = usePhone();
  const { key, pathname } = useLocation();
  const action = useNavigationType();

  useEffect(() => {
    const last = visits.get(pathname);
    if (!mobile || action !== 'POP' || last?.key !== key) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, last.y);
      visits.delete(pathname);
    });
    return () => cancelAnimationFrame(frame);
  }, [mobile, action, key, pathname]);

  function remember(event) {
    if (mobile && event.target.closest('a') && !event.target.closest('button')) {
      visits.set(pathname, { key, y: window.scrollY });
    }
  }

  return { mobile, remember };
}
