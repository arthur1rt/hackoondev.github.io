const languageMenu = document.querySelector('.language-switcher');
const languageButtons = [...languageMenu.querySelectorAll('button[data-language]')];
const languageCode = languageMenu.querySelector('.language-code');
const languageKey = 'hackoondev-language';
const supportedLanguage = value => languageButtons.some(button => button.dataset.language === value) ? value : null;

const translatedNodes = [...document.querySelectorAll('[data-pt]')].map(node => ({
  node, english: node.textContent, portuguese: node.dataset.pt,
}));
const translatedAttributes = ['aria-label', 'alt', 'title', 'content'].flatMap(attribute => {
  const translated = `data-pt-${attribute}`;
  return [...document.querySelectorAll(`[${translated}]`)].map(node => ({
    node, attribute, english: node.getAttribute(attribute), portuguese: node.getAttribute(translated),
  }));
});
const siteLinks = document.querySelectorAll('a[data-site-link]');

function readLanguage() {
  try {
    return supportedLanguage(localStorage.getItem(languageKey));
  } catch {
    return null;
  }
}

function applyLanguage(language, updateUrl = false) {
  let stored = true;
  try {
    localStorage.setItem(languageKey, language);
  } catch {
    stored = false;
  }

  const locale = language === 'pt-BR' ? 'portuguese' : 'english';
  document.documentElement.lang = language;
  languageCode.textContent = language.toUpperCase();
  for (const entry of translatedNodes) entry.node.textContent = entry[locale];
  for (const entry of translatedAttributes) entry.node.setAttribute(entry.attribute, entry[locale]);
  for (const button of languageButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  }

  // Direct file previews can have separate storage for each page.
  const carryLanguage = location.protocol === 'file:' || !stored;
  for (const link of siteLinks) {
    const url = new URL(link.href);
    if (url.protocol === 'file:' && url.pathname.endsWith('/')) url.pathname += 'index.html';
    if (carryLanguage) url.searchParams.set('lang', language);
    else url.searchParams.delete('lang');
    link.href = url.href;
  }
  if (updateUrl) {
    const url = new URL(location.href);
    if (carryLanguage) url.searchParams.set('lang', language);
    else url.searchParams.delete('lang');
    try {
      history.replaceState(history.state, '', url);
    } catch {
      // Navigation links still carry the language when history is restricted.
    }
  }
  document.dispatchEvent(new Event('site-language-change'));
}

const urlLanguage = supportedLanguage(new URLSearchParams(location.search).get('lang'));
const savedLanguage = readLanguage();
const startingLanguage = location.protocol === 'file:' ? urlLanguage ?? savedLanguage : savedLanguage ?? urlLanguage;
applyLanguage(startingLanguage ?? 'en-US');

for (const button of languageButtons) {
  button.addEventListener('click', () => {
    applyLanguage(button.dataset.language, true);
    languageMenu.open = false;
    languageMenu.querySelector('summary').focus();
  });
}

window.addEventListener('pageshow', event => {
  const language = event.persisted && readLanguage();
  if (language && language !== document.documentElement.lang) applyLanguage(language, true);
});
window.addEventListener('storage', event => {
  const language = event.key === languageKey && supportedLanguage(event.newValue);
  if (language && language !== document.documentElement.lang) applyLanguage(language, true);
});
