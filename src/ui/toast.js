/** One small message at a time, above the stage. A new toast replaces the current one. */
export function createToaster(el) {
  let timer = 0;
  return function toast(message, ms = 2400) {
    el.textContent = message;
    el.classList.remove('show');
    void el.offsetWidth; // restart the enter transition when toasts arrive back to back
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), ms);
  };
}
