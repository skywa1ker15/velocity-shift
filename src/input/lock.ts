/** Ask for the mouse, from a click or a key. A browser may refuse: then it simply stays free. */
export async function lockPointer(el: HTMLElement) {
  if (document.pointerLockElement === el) return;
  try {
    // raw input: bypasses OS mouse acceleration
    await (el.requestPointerLock as any)({ unadjustedMovement: true });
  } catch {
    try {
      await el.requestPointerLock();
    } catch {
      /* user gesture missing or lock denied: stay unlocked, the game shows "click to resume" */
    }
  }
}
