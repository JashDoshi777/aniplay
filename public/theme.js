// Runs before the app so the page never flashes the wrong theme.
(function () {
  var t
  try { t = JSON.parse(localStorage.getItem('aniplay:theme')) } catch (e) {}
  document.documentElement.dataset.theme = t === 'light' || t === 'dark' ? t : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
})()
