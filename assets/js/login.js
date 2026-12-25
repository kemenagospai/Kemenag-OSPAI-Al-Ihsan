(() => {
  'use strict';
  const form = document.getElementById('login-form');
  const feedback = document.getElementById('login-feedback');
  const password = document.getElementById('password');
  const reveal = document.getElementById('password-toggle');
  const backend = window.KOSPAIBackend;
  const params = new URLSearchParams(location.search);
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
  if (params.has('setup')) feedback.textContent = 'Koneksi Supabase belum lengkap. Periksa konfigurasi proyek terlebih dahulu.';
  if (params.has('autherror')) feedback.textContent = 'Sesi tidak dapat diverifikasi. Silakan masuk kembali.';
  if (params.has('loggedout')) feedback.textContent = 'Kamu sudah keluar dari akun.';
  if (reveal) reveal.addEventListener('click', () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    reveal.textContent = show ? 'Sembunyikan' : 'Lihat';
    reveal.setAttribute('aria-pressed', String(show));
  });
  if (backend?.configured) {
    backend.getSessionProfile().then(({session, profile}) => {
      if (session && profile && ['admin','editor','treasurer'].includes(profile.role)) location.replace('home.html');
    }).catch(err => console.warn('Pemeriksaan sesi login:', err));
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const username = form.elements.username.value.trim();
    const pass = form.elements.password.value;
    if (!username || !pass) { feedback.textContent = 'Isi username dan password terlebih dahulu.'; feedback.classList.add('error'); return; }
    if (!backend?.configured) {
      feedback.textContent = backend?.settingsPresent ? 'Supabase JS tidak termuat. Periksa koneksi internet.' : 'Konfigurasi Supabase belum lengkap.';
      feedback.classList.add('error'); return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true; feedback.textContent = 'Memverifikasi akun…'; feedback.classList.remove('error');
    try {
      await backend.signIn(username, pass);
      feedback.textContent = 'Login berhasil. Membuka beranda…';
      location.replace('home.html');
    } catch (err) {
      console.error(err); feedback.textContent = err.message || 'Login gagal. Periksa username dan password.'; feedback.classList.add('error');
    } finally { button.disabled = false; }
  });
})();
