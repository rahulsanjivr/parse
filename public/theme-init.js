(function () {
  try {
    var stored = window.localStorage.getItem('parse.theme');
    var dark =
      stored === 'dark' ||
      (stored !== 'light' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', dark ? '#131312' : '#F9F8F6');
    }
  } catch (_err) {
    // Ignore storage access errors in restricted private contexts.
  }
})();
