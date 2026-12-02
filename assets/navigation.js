const headerMenus = document.querySelectorAll('.header-menu');

function closeFromOutside({ target }) {
  for (const menu of headerMenus) {
    if (menu.open && !menu.contains(target)) menu.open = false;
  }
}

document.addEventListener('click', closeFromOutside);
document.addEventListener('focusin', closeFromOutside);
for (const menu of headerMenus) {
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
}
