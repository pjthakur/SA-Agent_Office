/** Owns one asynchronous renderer generation, including late init completion. */
export function createOfficeLifecycle(
  destroy: () => void,
  isCurrent: () => boolean,
) {
  let settled = false;
  let disposed = false;
  let active = false;
  let destroyed = false;

  const destroyOnce = () => {
    if (destroyed) return;
    destroyed = true;
    destroy();
  };

  return {
    activate() {
      settled = true;
      if (disposed || destroyed || !isCurrent()) {
        destroyOnce();
        return false;
      }
      active = true;
      return true;
    },
    isActive() {
      return active && !disposed && isCurrent();
    },
    fail() {
      settled = true;
      active = false;
      destroyOnce();
    },
    dispose() {
      disposed = true;
      active = false;
      // Pixi must finish init before its application plugins can be destroyed.
      if (settled) destroyOnce();
    },
  };
}
