import { useEffect, useRef, useState } from "react";

/** Width of a container, kept up to date (charts redraw at the exact pixel width, so text stays crisp). */
export function useWidth<T extends HTMLElement>(initial = 360) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || initial);
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width) || initial));
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, w] as const;
}
