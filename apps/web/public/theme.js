// Runs before first paint so the page never flashes the wrong theme.
(function () {
  var t = null;
  try {
    t = localStorage.getItem('perstiva.theme');
  } catch {
    /* storage is blocked: follow the system */
  }
  if (t !== 'light' && t !== 'dark')
    t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
})();
