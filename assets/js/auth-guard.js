(() => {
  'use strict';
  document.documentElement.classList.add('auth-pending');
  const finish = () => document.documentElement.classList.remove('auth-pending');
  const backend = window.KOSPAIBackend;
  if (!document.body.hasAttribute('data-protected')) { finish(); return; }
  if (!backend?.configured) { location.replace('index.html?setup=required'); return; }
  backend.getSessionProfile().then(({session, profile}) => {
    if (!session || !profile || !['admin','editor','treasurer'].includes(profile.role)) {
      location.replace('index.html'); return;
    }
    document.documentElement.dataset.role = profile.role;
    document.documentElement.dataset.authenticated = 'true';
    const name = document.querySelector('[data-user-name]');
    const role = document.querySelector('[data-user-role]');
    if (name) name.textContent = profile.display_name || profile.username;
    if (role) role.textContent = ({admin:'Administrator',editor:'Editor Kemenag',treasurer:'Bendahara'})[profile.role] || profile.role;
    finish();
    window.dispatchEvent(new CustomEvent('kospai:authenticated', { detail: { profile } }));
  }).catch(err => {
    console.error('Auth guard:', err);
    location.replace('index.html?autherror=1');
  });
})();
