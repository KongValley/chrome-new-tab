import { useLayoutEffect, useRef, useState } from 'react';

export function usePanelTransition(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!ref.current) return;

    // Wait only for the panel root, since children can animate indefinitely.
    let cancelled = false;
    const transitions = ref.current.getAnimations();
    Promise.allSettled(transitions.map((transition) => transition.finished)).then(() => {
      if (!cancelled) setMounted(false);
    });
    return () => { cancelled = true; };
  }, [open]);

  return { mounted, panelProps: { ref, inert: !open } };
}
