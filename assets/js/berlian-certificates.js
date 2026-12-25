/* E-Sertifikat BERLIAN - GitHub Pages project-site integration. */
(() => {
  'use strict';

  const BUCKET = 'berlian-certificates';
  const MAX_FILE_SIZE = 5 * 1024 * 1024;
  const config = window.KEMENAG_SUPABASE_CONFIG || {};
  const backend = window.KOSPAIBackend || null;
  const client = backend?.client || (config.url && config.publishableKey && window.supabase?.createClient
    ? window.supabase.createClient(config.url, config.publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
    : null);

  async function getSessionProfile() {
    if (!client) throw new Error('Supabase client belum tersedia. Periksa konfigurasi dan pemuatan library.');
    if (typeof backend?.getSessionProfile === 'function') return backend.getSessionProfile();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData.session;
    if (!session?.user) return { session: null, profile: null };
    const { data: profile, error: profileError } = await client.from('profiles')
      .select('user_id, username, display_name, role')
      .eq('user_id', session.user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    return { session, profile };
  }
  const $ = (id) => document.getElementById(id);

  const setMessage = (element, message, type = '') => {
    if (!element) return;
    element.textContent = message;
    element.dataset.type = type;
  };

  const normalizeName = (value) => String(value || '').normalize('NFC').trim().toLocaleLowerCase('id-ID');

  const formatDate = (value) => {
    if (!value) return 'Tanggal belum tersedia';
    const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date(year, month - 1, day));
  };

  function generateAccessCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    if (!window.crypto?.getRandomValues) throw new Error('Browser tidak mendukung generator kode aman. Perbarui browser.');
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return `BLN-2027-${Array.from(bytes, (value) => alphabet[value % alphabet.length]).join('')}`;
  }

  function generateObjectName() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  }

  async function verifyPdf(file) {
    if (!file) throw new Error('Pilih file sertifikat PDF terlebih dahulu.');
    if (file.size < 1 || file.size > MAX_FILE_SIZE) throw new Error('Ukuran PDF harus lebih dari 0 dan maksimal 5 MB.');
    if (file.type && file.type !== 'application/pdf') throw new Error('File harus berformat PDF.');
    if (!file.name.toLowerCase().endsWith('.pdf')) throw new Error('Nama file harus menggunakan ekstensi .pdf.');
    const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
    if (signature !== '%PDF-') throw new Error('Isi file tidak terdeteksi sebagai dokumen PDF yang valid.');
  }

  function renderSearchResult(record) {
    const target = $('certificate-search-result');
    if (!target) return;
    target.replaceChildren();
    const heading = document.createElement('h3');
    heading.textContent = 'Sertifikat ditemukan';
    const name = document.createElement('p');
    name.className = 'certificate-result-name';
    name.textContent = record.recipientName;
    const meta = document.createElement('p');
    meta.className = 'certificate-result-meta';
    meta.textContent = `${record.certificateType} · ${formatDate(record.issuedAt)} · ${record.certificateNumber}`;
    const link = document.createElement('a');
    link.className = 'button primary';
    link.href = record.downloadUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Unduh Sertifikat PDF ↓';
    const note = document.createElement('small');
    note.textContent = 'Tautan unduhan berlaku selama 5 menit. Jika kedaluwarsa, lakukan pencarian kembali.';
    target.append(heading, name, meta, link, note);
    target.hidden = false;
  }

  // Pencarian publik: selalu membutuhkan nama lengkap + kode rahasia yang diberikan panitia.
  const searchForm = $('certificate-search-form');
  if (searchForm) {
    const feedback = $('certificate-search-feedback');
    const submit = $('certificate-search-submit');
    const result = $('certificate-search-result');
    searchForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      result.hidden = true;
      const recipientName = searchForm.elements.recipientName.value.trim();
      const certificateNumber = searchForm.elements.certificateNumber.value.trim().toUpperCase();
      if (!recipientName || !certificateNumber) {
        setMessage(feedback, 'Isi nama lengkap dan kode akses sertifikat.', 'error');
        return;
      }
      if (!config.url || !config.publishableKey) {
        setMessage(feedback, 'Konfigurasi Supabase belum lengkap pada assets/js/supabase-config.js.', 'error');
        return;
      }
      submit.disabled = true;
      setMessage(feedback, 'Memeriksa data sertifikat…');
      try {
        const endpoint = `${String(config.url).replace(/\/$/, '')}/functions/v1/lookup-berlian-certificate`;
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: config.publishableKey },
          body: JSON.stringify({ recipientName, certificateNumber })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Sertifikat tidak ditemukan. Periksa nama dan kode akses.');
        renderSearchResult(payload);
        setMessage(feedback, 'Data sertifikat berhasil diverifikasi.', 'success');
      } catch (error) {
        console.error('Pencarian sertifikat gagal:', error);
        setMessage(feedback, error.message || 'Pencarian gagal. Silakan coba kembali.', 'error');
      } finally {
        submit.disabled = false;
      }
    });
  }

  const uploadForm = $('certificate-upload-form');
  if (uploadForm) {
    const panel = $('certificate-admin-panel');
    const feedback = $('certificate-upload-feedback');
    const submit = $('certificate-upload-submit');
    const codePanel = $('certificate-issued-code');
    uploadForm.elements.issuedAt.value = new Date().toISOString().slice(0, 10);

    async function refreshCertificateList() {
      const list = $('certificate-admin-list');
      if (!list || !client) return;
      list.replaceChildren();
      const loading = document.createElement('p');
      loading.textContent = 'Memuat daftar sertifikat…';
      list.appendChild(loading);
      const { data, error } = await client.from('berlian_certificates')
        .select('id,certificate_number,recipient_name,certificate_type,issued_at,file_name,created_at,is_active')
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      renderCertificateList(data || []);
    }

    function renderCertificateList(items) {
      const list = $('certificate-admin-list');
      if (!list) return;
      list.replaceChildren();
      const filter = normalizeName($('certificate-admin-search')?.value || '');
      const filtered = items.filter((item) => normalizeName(item.recipient_name).includes(filter)
        || String(item.certificate_number).toLowerCase().includes(filter));
      if (!filtered.length) {
        const empty = document.createElement('p');
        empty.textContent = items.length ? 'Tidak ada sertifikat yang cocok dengan pencarian.' : 'Belum ada sertifikat yang diunggah.';
        list.appendChild(empty);
        return;
      }
      filtered.forEach((item) => {
        const row = document.createElement('article');
        row.className = 'certificate-admin-row';
        const info = document.createElement('div');
        info.className = 'certificate-admin-row-info';
        const name = document.createElement('strong');
        name.textContent = item.recipient_name;
        const meta = document.createElement('small');
        meta.textContent = `${item.certificate_number} · ${item.certificate_type} · ${formatDate(item.issued_at)}`;
        const file = document.createElement('small');
        file.textContent = item.file_name;
        info.append(name, meta, file);
        const actions = document.createElement('div');
        actions.className = 'certificate-admin-actions';
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'button outline small';
        copy.textContent = 'Salin kode';
        copy.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(item.certificate_number); copy.textContent = 'Tersalin ✓'; }
          catch { window.prompt('Salin kode akses ini:', item.certificate_number); }
        });
        const archive = document.createElement('button');
        archive.type = 'button';
        archive.className = 'certificate-archive-button';
        archive.textContent = 'Arsipkan';
        archive.addEventListener('click', async () => {
          if (!window.confirm(`Arsipkan sertifikat atas nama ${item.recipient_name}?`)) return;
          archive.disabled = true;
          try {
            const { error } = await client.from('berlian_certificates').update({ is_active: false }).eq('id', item.id);
            if (error) throw error;
            await refreshCertificateList();
          } catch (error) {
            console.error(error);
            archive.disabled = false;
            window.alert(error.message || 'Sertifikat gagal diarsipkan.');
          }
        });
        actions.append(copy, archive);
        row.append(info, actions);
        list.appendChild(row);
      });
    }

    async function showAdminPanel() {
      if (!backend?.configured || !client) {
        panel.hidden = true;
        setMessage(feedback, 'Supabase belum dikonfigurasi atau client belum termuat.', 'error');
        return;
      }
      const { session, profile } = await getSessionProfile();
      const canManage = Boolean(session && profile && ['admin', 'editor'].includes(profile.role));
      panel.hidden = !canManage;
      if (canManage) await refreshCertificateList();
      else setMessage(feedback, 'Upload sertifikat hanya tersedia bagi Admin dan Editor.', 'error');
    }

    uploadForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      codePanel.hidden = true;
      if (!backend?.configured || !client) {
        setMessage(feedback, 'Supabase belum dikonfigurasi atau client belum termuat.', 'error');
        return;
      }
      let session, profile;
      try {
        ({ session, profile } = await getSessionProfile());
      } catch (error) {
        setMessage(feedback, error.message || 'Sesi pengurus tidak dapat diperiksa.', 'error');
        return;
      }
      if (!session || !profile || !['admin', 'editor'].includes(profile.role)) {
        setMessage(feedback, 'Hanya Admin dan Editor yang dapat mengunggah sertifikat.', 'error');
        return;
      }

      const recipientName = uploadForm.elements.recipientName.value.trim();
      const certificateType = uploadForm.elements.certificateType.value;
      const issuedAt = uploadForm.elements.issuedAt.value;
      const file = uploadForm.elements.certificateFile.files?.[0];
      if (recipientName.length < 2 || recipientName.length > 120 || !issuedAt) {
        setMessage(feedback, 'Periksa nama penerima dan tanggal penerbitan.', 'error');
        return;
      }
      try { await verifyPdf(file); }
      catch (error) { setMessage(feedback, error.message, 'error'); return; }

      submit.disabled = true;
      setMessage(feedback, 'Mengunggah PDF ke penyimpanan privat…');
      let uploadedPath = '';
      try {
        const accessCode = generateAccessCode();
        const fileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-90) || 'sertifikat.pdf';
        const filePath = `berlian-2027/${generateObjectName()}.pdf`;
        const { error: uploadError } = await client.storage.from(BUCKET).upload(filePath, file, {
          cacheControl: '3600', contentType: 'application/pdf', upsert: false
        });
        if (uploadError) throw uploadError;
        uploadedPath = filePath;
        const { error: insertError } = await client.from('berlian_certificates').insert({
          certificate_number: accessCode,
          recipient_name: recipientName,
          certificate_type: certificateType,
          issued_at: issuedAt,
          file_path: filePath,
          file_name: fileName,
          file_size: file.size,
          uploaded_by: session.user.id
        });
        if (insertError) throw insertError;

        uploadForm.reset();
        uploadForm.elements.issuedAt.value = new Date().toISOString().slice(0, 10);
        const heading = document.createElement('strong');
        heading.textContent = 'Sertifikat berhasil diunggah. Kode akses penerima:';
        const code = document.createElement('code');
        code.textContent = accessCode;
        const copyCode = document.createElement('button');
        copyCode.type = 'button';
        copyCode.className = 'button outline small';
        copyCode.textContent = 'Salin kode akses';
        copyCode.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(accessCode); copyCode.textContent = 'Kode tersalin ✓'; }
          catch { window.prompt('Salin kode akses ini:', accessCode); }
        });
        const note = document.createElement('small');
        note.textContent = 'Sampaikan kode ini kepada penerima secara pribadi. Kode tidak ditampilkan kembali setelah panel ditutup.';
        codePanel.replaceChildren(heading, code, copyCode, note);
        codePanel.hidden = false;
        setMessage(feedback, 'Upload berhasil dan metadata sertifikat tersimpan.', 'success');
        await refreshCertificateList();
      } catch (error) {
        console.error('Upload sertifikat gagal:', error);
        if (uploadedPath) {
          const { error: cleanupError } = await client.storage.from(BUCKET).remove([uploadedPath]);
          if (cleanupError) console.error('Pembersihan file gagal:', cleanupError);
        }
        setMessage(feedback, error.message || 'Upload gagal. Periksa Storage, RLS, dan koneksi Supabase.', 'error');
      } finally {
        submit.disabled = false;
      }
    });

    $('certificate-admin-search')?.addEventListener('input', () => refreshCertificateList().catch((error) => console.error(error)));
    showAdminPanel().catch((error) => {
      console.error('Panel sertifikat gagal dimuat:', error);
      setMessage(feedback, error.message || 'Panel sertifikat gagal dimuat.', 'error');
    });
  }
})();
