const steamPanel = document.querySelector('.steam-panel');
const widgetTemplate = steamPanel?.querySelector('template');
const steamFrame = widgetTemplate?.content.querySelector('iframe');

if (steamFrame) {
  const englishTitle = steamFrame.title;
  function updateSteamWidget() {
    if (!steamPanel.open) return;

    const portuguese = document.documentElement.lang === 'pt-BR';
    const url = new URL(steamFrame.dataset.src);
    url.searchParams.set('l', portuguese ? 'brazilian' : 'english');
    steamFrame.title = portuguese ? steamFrame.dataset.ptTitle : englishTitle;
    if (steamFrame.src !== url.href) steamFrame.src = url.href;
    if (widgetTemplate.isConnected) widgetTemplate.replaceWith(steamFrame);
  }
  steamPanel.addEventListener('toggle', updateSteamWidget);
  document.addEventListener('site-language-change', updateSteamWidget);
}
