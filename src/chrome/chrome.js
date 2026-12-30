'use strict';

const bar = document.getElementById('bar');
const title = document.getElementById('title');
const shield = document.getElementById('shield');
const shieldLabel = document.getElementById('shield-label');
const reload = document.getElementById('reload');

const numberFormat = new Intl.NumberFormat();

function shieldText(state) {
  if (!state.shield) return 'Ad block off';
  if (!state.shieldReady) return 'Popups blocked';
  return `${numberFormat.format(state.blocked)} blocked`;
}

function render(state) {
  bar.classList.toggle('mac', state.platform === 'darwin');
  bar.classList.toggle('overlay', state.platform !== 'darwin');
  bar.classList.toggle('fullscreen', state.fullscreen);
  bar.classList.toggle('loading', state.loading);

  document.getElementById('back').disabled = !state.canGoBack;
  document.getElementById('forward').disabled = !state.canGoForward;
  reload.title = state.loading ? 'Stop' : 'Reload';
  reload.setAttribute('aria-label', reload.title);

  title.textContent = state.title || 'Cinejoy';

  shield.classList.toggle('on', state.shield);
  shield.setAttribute('aria-pressed', String(state.shield));
  shieldLabel.textContent = shieldText(state);
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (button && !button.disabled) window.appShell.action(button.dataset.action);
});

window.appShell.onState(render);
window.appShell.ready();
