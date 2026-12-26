(() => {
  'use strict';

  const root = document.getElementById('minutes-app');
  if (!root) return;

  const backend = window.KOSPAIBackend;
  const toast = window.KOSPAIToast || (message => window.alert(message));
  const bucketName = 'meeting-minutes';
  const maxFileSize = 20 * 1024 * 1024;
  const allowedFiles = new Map([
    ['pdf', 'application/pdf'],
    ['doc', 'application/msword'],
    ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['xls', 'application/vnd.ms-excel'],
    ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['ppt', 'application/vnd.ms-powerpoint'],
    ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['txt', 'text/plain'],
    ['jpg', 'image/jpeg'],
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp']
  ]);

  const el = {
    list: document.getElementById('minutes-list'),
    empty: document.getElementById('minutes-empty'),
    loading: document.getElementById('minutes-loading'),
    search: document.getElementById('minutes-search'),
    filter: document.getElementById('minutes-filter'),
    count: document.getElementById('minutes-count'),
    activeCount: document.getElementById('minutes-active-count'),
    archivedCount: document.getElementById('minutes-archived-count'),
    add: document.getElementById('add-minute'),
    dialog: document.getElementById('minutes-dialog'),
    form: document.getElementById('minutes-form'),
    dialogTitle: document.getElementById('minutes-dialog-title'),
    id: document.getElementById('minutes-id'),
    title: document.getElementById('minutes-title'),
    date: document.getElementById('minutes-date'),
    time: document.getElementById('minutes-time'),
    location: document.getElementById('minutes-location'),
    chair: document.getElementById('minutes-chair'),
    secretary: document.getElementById('minutes-secretary'),
    attendees: document.getElementById('minutes-attendees'),
    agenda: document.getElementById('minutes-agenda'),
    discussion: document.getElementById('minutes-discussion'),
    decisions: document.getElementById('minutes-decisions'),
    followUp: document.getElementById('minutes-follow-up'),
    file: document.getElementById('minutes-file'),
    currentFile: document.getElementById('minutes-current-file'),
    removeFile: document.getElementById('minutes-remove-file'),
    removeFileLabel: document.getElementById('minutes-remove-file-label'),
    save: document.getElementById('minutes-save'),
    close: document.getElementById('minutes-close'),
    cancel: document.getElementById('minutes-cancel')
  };

  let profile = null;
  let records = [];
  let editingRecord = null;
  let canManage = false;
  let loading = false;

  const localDateKey = (date = new Date()) => {
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
  };

  const formatDate = value => {
    if (!value) return 'Tanggal belum diisi';
    const date = new Date(`${value}T00:00:00`);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'long', year: 'numeric'
    }).format(date);
  };

  const formatTime = value => {
    if (!value) return '';
    return String(value).slice(0, 5);
  };

  const escapeFileName = name => String(name || 'lampiran')
    .replace(/[\\/]/g, '-')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 100) || 'lampiran';

  const makeId = () => {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
      const random = Math.random() * 16 | 0;
      return (char === 'x' ? random : (random & 3 | 8)).toString(16);
    });
  };

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function showError(message) {
    el.loading.hidden = true;
    el.empty.hidden = false;
    el.empty.className = 'minutes-empty minutes-error';
    el.empty.textContent = message;
    el.list.replaceChildren();
  }

  function validateFile(file) {
    if (!file) return null;
    const extension = String(file.name).split('.').pop().toLowerCase();
    const expectedType = allowedFiles.get(extension);
    if (!expectedType) {
      throw new Error('Format file belum didukung. Gunakan PDF, Word, Excel, PowerPoint, TXT, JPG, PNG, atau WEBP.');
    }
    if (file.size > maxFileSize) {
      throw new Error('Ukuran file melebihi batas 20 MB. Pilih file yang lebih kecil.');
    }
    if (file.size <= 0) throw new Error('File kosong tidak dapat diunggah.');
    if (file.type && file.type !== expectedType && !(extension === 'jpg' && file.type === 'image/pjpeg')) {
      throw new Error('Tipe file tidak sesuai dengan ekstensi file. Periksa kembali file yang dipilih.');
    }
    return expectedType;
  }

  function updateStats() {
    const active = records.filter(record => record.status === 'active').length;
    const archived = records.filter(record => record.status === 'archived').length;
    el.activeCount.textContent = String(active);
    el.archivedCount.textContent = String(archived);
  }

  function appendDetail(container, label, value) {
    if (!String(value || '').trim()) return;
    const block = element('section', 'minutes-detail-block');
    block.append(element('h4', '', label));
    block.append(element('p', '', String(value)));
    container.append(block);
  }

  function createRecordCard(record) {
    const card = element('article', 'minutes-card');
    const dateBox = element('div', 'minutes-date');
    const date = new Date(`${record.meeting_date}T00:00:00`);
    dateBox.append(element('strong', '', new Intl.DateTimeFormat('id-ID', { day: '2-digit' }).format(date)));
    dateBox.append(element('span', '', new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(date).replace('.', '').toUpperCase()));
    dateBox.append(element('small', '', String(date.getFullYear())));

    const content = element('div', 'minutes-card-content');
    const heading = element('div', 'minutes-card-heading');
    const headingText = element('div', 'minutes-card-heading-text');
    headingText.append(element('h3', '', record.title));
    const status = element('span', `minutes-status ${record.status === 'archived' ? 'is-archived' : 'is-active'}`,
      record.status === 'archived' ? 'Diarsipkan' : 'Aktif');
    heading.append(headingText, status);

    const metadata = element('div', 'minutes-meta');
    metadata.append(element('span', '', `Tanggal: ${formatDate(record.meeting_date)}`));
    if (record.meeting_time) metadata.append(element('span', '', `Waktu: ${formatTime(record.meeting_time)}`));
    if (record.location) metadata.append(element('span', '', `Tempat: ${record.location}`));
    if (record.chairperson) metadata.append(element('span', '', `Pimpinan: ${record.chairperson}`));
    if (record.secretary) metadata.append(element('span', '', `Notulis: ${record.secretary}`));

    const summary = element('p', 'minutes-summary', record.agenda || record.decisions || 'Belum ada ringkasan pembahasan.');
    content.append(heading, metadata, summary);

    const details = element('details', 'minutes-details');
    const summaryLine = element('summary', '', 'Lihat isi notulensi');
    const detailsBody = element('div', 'minutes-details-body');
    appendDetail(detailsBody, 'Peserta rapat', record.attendees);
    appendDetail(detailsBody, 'Agenda rapat', record.agenda);
    appendDetail(detailsBody, 'Pembahasan', record.discussion);
    appendDetail(detailsBody, 'Keputusan', record.decisions);
    appendDetail(detailsBody, 'Tindak lanjut', record.follow_up);
    if (!detailsBody.childElementCount) {
      detailsBody.append(element('p', 'minutes-muted', 'Belum ada rincian tambahan.'));
    }
    details.append(summaryLine, detailsBody);
    content.append(details);

    const actions = element('div', 'minutes-actions');
    if (record.attachment_path && record.attachment_name) {
      const fileButton = element('button', 'minutes-file-button', `↧ ${record.attachment_name}`);
      fileButton.type = 'button';
      fileButton.dataset.action = 'download';
      fileButton.dataset.id = record.id;
      fileButton.title = 'Buka atau unduh lampiran notulensi';
      actions.append(fileButton);
    } else {
      actions.append(element('span', 'minutes-no-file', 'Belum ada lampiran'));
    }

    if (canManage) {
      const edit = element('button', 'minutes-action-button', 'Edit');
      edit.type = 'button'; edit.dataset.action = 'edit'; edit.dataset.id = record.id;
      const archive = element('button', 'minutes-action-button', record.status === 'archived' ? 'Pulihkan' : 'Arsipkan');
      archive.type = 'button'; archive.dataset.action = 'archive'; archive.dataset.id = record.id;
      const remove = element('button', 'minutes-action-button is-danger', 'Hapus');
      remove.type = 'button'; remove.dataset.action = 'delete'; remove.dataset.id = record.id;
      actions.append(edit, archive, remove);
    }

    card.append(dateBox, content, actions);
    return card;
  }

  function render() {
    const query = String(el.search.value || '').trim().toLocaleLowerCase('id-ID');
    const filter = el.filter.value;
    const filtered = records.filter(record => {
      const matchesStatus = filter === 'all' || record.status === filter;
      const searchable = [
        record.title, record.location, record.chairperson, record.secretary,
        record.attendees, record.agenda, record.discussion,
        record.decisions, record.follow_up, record.attachment_name
      ].join(' ').toLocaleLowerCase('id-ID');
      return matchesStatus && (!query || searchable.includes(query));
    });

    el.list.replaceChildren();
    el.count.textContent = `${filtered.length} dari ${records.length} notulensi`;
    el.empty.hidden = filtered.length > 0;
    if (!filtered.length) {
      el.empty.className = 'minutes-empty';
      el.empty.textContent = records.length
        ? 'Tidak ada notulensi yang sesuai dengan pencarian atau filter.'
        : 'Belum ada notulensi rapat. Gunakan tombol “Tambah Notulensi” untuk membuat catatan rapat pertama.';
      return;
    }
    filtered.forEach(record => el.list.append(createRecordCard(record)));
  }

  async function loadRecords() {
    loading = true;
    el.loading.hidden = false;
    el.empty.hidden = true;
    try {
      records = await backend.loadMeetingMinutes();
      updateStats();
      render();
    } catch (error) {
      console.error('Notulensi gagal dimuat:', error);
      showError(`Notulensi belum dapat dimuat. Pastikan migration 003 sudah dijalankan di Supabase. Detail: ${error.message}`);
    } finally {
      loading = false;
      el.loading.hidden = true;
    }
  }

  function showCurrentAttachment(record) {
    el.currentFile.replaceChildren();
    if (!record?.attachment_path) {
      el.currentFile.hidden = true;
      el.removeFile.checked = false;
      el.removeFileLabel.hidden = true;
      return;
    }
    el.currentFile.hidden = false;
    el.removeFileLabel.hidden = false;
    el.currentFile.append(element('span', '', `Lampiran saat ini: ${record.attachment_name || 'File rapat'}`));
    const open = element('button', 'minutes-current-file-button', 'Buka file');
    open.type = 'button';
    open.dataset.action = 'download-current';
    open.dataset.id = record.id;
    el.currentFile.append(open);
    el.removeFile.checked = false;
  }

  function openCreateDialog() {
    editingRecord = null;
    el.form.reset();
    el.id.value = '';
    el.date.value = localDateKey();
    el.dialogTitle.textContent = 'Tambah Notulensi Rapat';
    el.save.textContent = 'Simpan Notulensi';
    showCurrentAttachment(null);
    el.dialog.showModal();
    el.title.focus();
  }

  function openEditDialog(record) {
    editingRecord = record;
    el.form.reset();
    el.id.value = record.id;
    el.title.value = record.title || '';
    el.date.value = record.meeting_date || localDateKey();
    el.time.value = formatTime(record.meeting_time);
    el.location.value = record.location || '';
    el.chair.value = record.chairperson || '';
    el.secretary.value = record.secretary || '';
    el.attendees.value = record.attendees || '';
    el.agenda.value = record.agenda || '';
    el.discussion.value = record.discussion || '';
    el.decisions.value = record.decisions || '';
    el.followUp.value = record.follow_up || '';
    el.dialogTitle.textContent = 'Edit Notulensi Rapat';
    el.save.textContent = 'Simpan Perubahan';
    showCurrentAttachment(record);
    el.dialog.showModal();
    el.title.focus();
  }

  async function openAttachment(record) {
    const newWindow = window.open('about:blank', '_blank');
    try {
      const url = await backend.createMeetingMinuteFileUrl(record.attachment_path);
      if (newWindow) {
        newWindow.opener = null;
        newWindow.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (error) {
      if (newWindow) newWindow.close();
      toast(`Lampiran gagal dibuka: ${error.message}`);
    }
  }

  async function handleListAction(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const record = records.find(item => item.id === button.dataset.id);
    if (!record) return;

    switch (button.dataset.action) {
      case 'download':
      case 'download-current':
        await openAttachment(record);
        break;
      case 'edit':
        if (canManage) openEditDialog(record);
        break;
      case 'archive':
        if (!canManage) return;
        try {
          const nextStatus = record.status === 'archived' ? 'active' : 'archived';
          await backend.setMeetingMinuteStatus(record.id, nextStatus);
          await loadRecords();
          toast(nextStatus === 'archived' ? 'Notulensi dipindahkan ke arsip.' : 'Notulensi dipulihkan.');
        } catch (error) {
          toast(`Status notulensi gagal diperbarui: ${error.message}`);
        }
        break;
      case 'delete':
        if (!canManage) return;
        if (!window.confirm(`Hapus notulensi “${record.title}”? Tindakan ini tidak dapat dibatalkan.`)) return;
        try {
          await backend.deleteMeetingMinute(record.id);
          let cleanupFailed = false;
          if (record.attachment_path) {
            try { await backend.removeMeetingMinuteFile(record.attachment_path); }
            catch (cleanupError) { cleanupFailed = true; console.warn('File lampiran perlu dibersihkan manual:', cleanupError); }
          }
          await loadRecords();
          toast(cleanupFailed
            ? 'Notulensi terhapus, tetapi file lampiran lama perlu dibersihkan oleh administrator Supabase.'
            : 'Notulensi berhasil dihapus.');
        } catch (error) {
          toast(`Notulensi gagal dihapus: ${error.message}`);
        }
        break;
    }
  }

  async function submitForm(event) {
    event.preventDefault();
    if (!canManage || loading) return;

    const file = el.file.files?.[0] || null;
    let contentType = null;
    try { contentType = validateFile(file); }
    catch (error) { toast(error.message); return; }

    const title = el.title.value.trim();
    const meetingDate = el.date.value;
    if (title.length < 3 || !meetingDate) {
      toast('Judul minimal 3 karakter dan tanggal rapat wajib diisi.');
      return;
    }

    const recordId = editingRecord?.id || makeId();
    const oldPath = editingRecord?.attachment_path || null;
    let uploadedPath = null;
    let nextAttachment = {
      attachment_path: el.removeFile.checked ? null : oldPath,
      attachment_name: el.removeFile.checked ? null : (editingRecord?.attachment_name || null),
      attachment_mime: el.removeFile.checked ? null : (editingRecord?.attachment_mime || null),
      attachment_size: el.removeFile.checked ? null : (editingRecord?.attachment_size || null)
    };

    el.save.disabled = true;
    el.save.textContent = file ? 'Mengunggah dan menyimpan…' : 'Menyimpan…';
    try {
      if (file) {
        uploadedPath = await backend.uploadMeetingMinuteFile(recordId, file, contentType);
        nextAttachment = {
          attachment_path: uploadedPath,
          attachment_name: file.name,
          attachment_mime: contentType,
          attachment_size: file.size
        };
      }

      const payload = {
        title,
        meeting_date: meetingDate,
        meeting_time: el.time.value || null,
        location: el.location.value.trim() || null,
        chairperson: el.chair.value.trim() || null,
        secretary: el.secretary.value.trim() || null,
        attendees: el.attendees.value.trim(),
        agenda: el.agenda.value.trim(),
        discussion: el.discussion.value.trim(),
        decisions: el.decisions.value.trim(),
        follow_up: el.followUp.value.trim(),
        ...nextAttachment
      };

      if (editingRecord) await backend.updateMeetingMinute(recordId, payload);
      else await backend.insertMeetingMinute({ id: recordId, ...payload });

      const shouldRemoveOldFile = oldPath && oldPath !== nextAttachment.attachment_path;
      if (shouldRemoveOldFile) {
        try { await backend.removeMeetingMinuteFile(oldPath); }
        catch (cleanupError) { console.warn('Lampiran lama tidak dapat dihapus:', cleanupError); }
      }

      el.dialog.close();
      await loadRecords();
      toast(editingRecord ? 'Perubahan notulensi berhasil disimpan.' : 'Notulensi berhasil ditambahkan.');
    } catch (error) {
      if (uploadedPath) {
        try { await backend.removeMeetingMinuteFile(uploadedPath); }
        catch (cleanupError) { console.warn('File unggahan sementara tidak terhapus:', cleanupError); }
      }
      console.error('Simpan notulensi gagal:', error);
      toast(`Notulensi gagal disimpan: ${error.message}`);
    } finally {
      el.save.disabled = false;
      el.save.textContent = editingRecord ? 'Simpan Perubahan' : 'Simpan Notulensi';
    }
  }

  async function init() {
    if (!backend?.configured) {
      showError('Koneksi Supabase belum siap. Periksa konfigurasi proyek dan muat ulang halaman.');
      return;
    }

    try {
      const sessionData = await backend.getSessionProfile();
      profile = sessionData.profile;
      if (!sessionData.session || !profile || !['admin', 'editor', 'treasurer'].includes(profile.role)) {
        window.location.replace('index.html');
        return;
      }
      canManage = ['admin', 'editor'].includes(profile.role);
      el.add.hidden = !canManage;
      if (!canManage) {
        const note = document.getElementById('minutes-readonly-note');
        if (note) note.hidden = false;
      }

      el.search.addEventListener('input', render);
      el.filter.addEventListener('change', render);
      el.add.addEventListener('click', openCreateDialog);
      el.close.addEventListener('click', () => el.dialog.close());
      el.cancel.addEventListener('click', () => el.dialog.close());
      el.dialog.addEventListener('click', event => {
        if (event.target === el.dialog) el.dialog.close();
      });
      el.list.addEventListener('click', handleListAction);
      el.currentFile.addEventListener('click', handleListAction);
      el.form.addEventListener('submit', submitForm);
      el.removeFile.addEventListener('change', () => {
        if (el.removeFile.checked && el.file.files?.length) el.file.value = '';
      });
      el.file.addEventListener('change', () => {
        if (el.file.files?.[0]) el.removeFile.checked = false;
      });

      await loadRecords();
    } catch (error) {
      console.error('Inisialisasi notulensi gagal:', error);
      showError(`Halaman Notulensi tidak dapat disiapkan: ${error.message}`);
    }
  }

  init();
})();
