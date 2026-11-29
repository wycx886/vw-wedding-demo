const query = new URLSearchParams(location.search);
const props = query.get('section') === 'props';
const status = document.getElementById('status');
const statusText = document.getElementById('status-text');
const sceneLink = document.getElementById('scene-section');
const propLink = document.getElementById('prop-section');
(props ? propLink : sceneLink).setAttribute('aria-current', 'page');
const sceneQuery = new URLSearchParams(query);
sceneQuery.delete('section');
sceneQuery.delete('item');
sceneLink.href = './viewer.html?' + sceneQuery;
const propQuery = new URLSearchParams(sceneQuery);
propQuery.set('section', 'props');
propLink.href = './viewer.html?' + propQuery;

function prepareScene() {
  const toggle = document.getElementById('settings-toggle');
  const settings = document.getElementById('scene-settings');
  const compact = matchMedia('(max-width: 800px)');
  function closeSettings(restoreFocus = false) {
    if (toggle.getAttribute('aria-expanded') !== 'true') return;
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) toggle.focus({preventScroll: true});
  }
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeSettings(true);
  });
  document.addEventListener('pointerdown', event => {
    if (!settings.contains(event.target) && !toggle.contains(event.target)) closeSettings();
  });
  settings.addEventListener('click', event => {
    if (event.target.closest('button:not(:disabled)')) closeSettings(true);
  });
  document.addEventListener('focusin', event => {
    if (!settings.contains(event.target) && !toggle.contains(event.target)) closeSettings();
  });
  compact.addEventListener('change', () => closeSettings());

  const planIndex = Math.max(0, ['crescent', 'twin', 'meadow'].indexOf(query.get('plan')));
  const planButtons = [...document.querySelectorAll('#scene-choices button')];
  const currentPlan = planButtons[planIndex];
  const poster = document.getElementById('loading-preview');
  const bare = query.get('decor') === 'off';
  document.body.classList.toggle('bare-mode', bare);
  document.getElementById('bare-scene').setAttribute('aria-pressed', String(bare));
  if (bare) poster.hidden = true;
  else poster.src = currentPlan.querySelector('img').src;
  planButtons.forEach(button => button.setAttribute('aria-pressed', String(!bare && button === currentPlan)));
  document.getElementById('current-plan').textContent = bare ? 'AYANA 空场' : currentPlan.querySelector('.choice-name').textContent;
  const moodButtons = [...document.querySelectorAll('[data-mood]')];
  const currentMood = moodButtons.find(button => button.dataset.mood === query.get('mood')) || moodButtons[0];
  moodButtons.forEach(button => button.setAttribute('aria-pressed', String(button === currentMood)));
  document.getElementById('current-mood').textContent = currentMood.querySelector('.mood-name').textContent;
}

try {
  if (props) {
    document.getElementById('prop-choices').hidden = false;
    document.getElementById('catalog-loading').append(status);
    statusText.textContent = '正在载入布置物件…';
    await import('./props.js?grid=1');
    document.body.dataset.load = 'ready';
  } else {
    prepareScene();
    await import('./app.js?studio=6');
  }
} catch (error) {
  document.body.dataset.load = 'error';
  statusText.textContent = '3D 未能启动，可返回方案查看预览图。';
  status.hidden = false;
  console.error(error);
}
