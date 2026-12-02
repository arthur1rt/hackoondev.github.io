const demoLink = document.querySelector('.button-demo');
const demoSection = document.getElementById('browser-demo');
const demoTitle = document.getElementById('browser-demo-title');
const demoPlayer = demoSection.querySelector('.demo-player');
const demoFrame = demoPlayer.querySelector('.demo-frame');
const fullscreenButton = demoPlayer.querySelector('.demo-fullscreen');

if (location.protocol === 'http:' || location.protocol === 'https:') {
  demoLink.setAttribute('aria-controls', demoSection.id);
  demoLink.setAttribute('aria-expanded', 'false');
  demoLink.addEventListener('click', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    openDemo();
  });
  if (location.hash === `#${demoSection.id}`) openDemo();
}

function openDemo() {
  if (demoSection.hidden) {
    demoSection.hidden = false;
    demoFrame.src = demoFrame.dataset.src;
    demoLink.setAttribute('aria-expanded', 'true');
  }
  demoTitle.focus({ preventScroll: true });
  demoSection.scrollIntoView();
}

function isExpanded() {
  return document.fullscreenElement === demoPlayer || demoPlayer.classList.contains('demo-maximized');
}

async function expandDemo() {
  const enteredFullscreen = document.fullscreenEnabled
    && await demoPlayer.requestFullscreen().then(() => true, () => false);

  if (!enteredFullscreen) demoPlayer.classList.add('demo-maximized');
  demoFrame.focus({ preventScroll: true });
}

function restoreDemo() {
  demoPlayer.classList.remove('demo-maximized');
  if (document.fullscreenElement === demoPlayer) {
    document.exitFullscreen().catch(error => console.warn('Could not exit demo fullscreen.', error));
  }
}

fullscreenButton.addEventListener('click', () => {
  if (isExpanded()) restoreDemo();
  else expandDemo();
});

function exitWithEscape(event) {
  if (event.key !== 'Escape' || !isExpanded()) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  restoreDemo();
}

window.addEventListener('keydown', exitWithEscape, true);
// Key events inside the game stay in its frame.
demoFrame.addEventListener('load', () => {
  demoFrame.contentDocument?.defaultView?.addEventListener('keydown', exitWithEscape, true);
});
