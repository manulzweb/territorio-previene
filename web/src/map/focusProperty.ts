interface PropertyCamera {
  getContainer(): HTMLElement;
  getZoom(): number;
  flyTo(options: {
    center: [number, number];
    zoom: number;
    offset: [number, number];
    duration: number;
  }): unknown;
}

export function focusProperty(map: PropertyCamera, center: [number, number], animate: boolean) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = !window.matchMedia('(min-width: 768px)').matches;
  const { left, top, width, height } = map.getContainer().getBoundingClientRect();
  const panelEdge = narrow
    ? window.innerHeight - Math.min(window.innerHeight * 0.58, 512)
    : window.innerWidth - Math.min(window.innerWidth * 0.42, 400);
  const visibleWidth = Math.max(0, Math.min(width, panelEdge - left));
  const visibleHeight = Math.max(0, Math.min(height, panelEdge - top));
  const offset: [number, number] = narrow
    ? [0, (visibleHeight - height) / 2]
    : [(visibleWidth - width) / 2, 0];
  map.flyTo({
    center,
    zoom: Math.max(map.getZoom(), 16.5),
    offset,
    duration: animate && !reducedMotion ? 850 : 0,
  });
}
