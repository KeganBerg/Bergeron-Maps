import { useEffect, useRef } from 'react';

export function useFocusOnEdit() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const h = () => {
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener('bm:edit-label', h);
    return () => window.removeEventListener('bm:edit-label', h);
  }, []);
  return ref;
}
