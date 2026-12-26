(() => {
  'use strict';
  const cfg = window.KEMENAG_SUPABASE_CONFIG || {};
  const sdk = window.supabase;
  const settingsPresent = Boolean(cfg.url && cfg.publishableKey);
  const configured = Boolean(settingsPresent && sdk?.createClient);
  const client = configured ? sdk.createClient(cfg.url, cfg.publishableKey, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  }) : null;

  const requireClient = () => {
    if (!settingsPresent) throw new Error('Konfigurasi Supabase belum lengkap. Periksa assets/js/supabase-config.js.');
    if (!client) throw new Error('Supabase JS SDK tidak termuat. Periksa koneksi internet/CDN.');
    return client;
  };

  async function getSessionProfile() {
    if (!configured) return { session: null, profile: null };
    const c = requireClient();
    const { data: sessionData, error: sessionError } = await c.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData.session;
    if (!session?.user) return { session: null, profile: null };
    const { data: profile, error } = await c.from('profiles')
      .select('user_id, username, display_name, role')
      .eq('user_id', session.user.id).maybeSingle();
    if (error) throw error;
    return { session, profile: profile || null };
  }

  async function signIn(username, password) {
    const c = requireClient();
    const submitted = String(username || '').trim();
    const clean = submitted.toLowerCase();
    const mappedEmail = cfg.loginAliases?.[clean];
    // Terima username alias (kemenag.id) atau alamat email Auth secara langsung.
    const email = mappedEmail || (clean.includes('@') ? submitted : '');
    if (!email) {
      throw new Error('Username belum dipetakan ke email admin. Pastikan loginAliases["kemenag.id"] di supabase-config.js sudah berisi email akun Auth.');
    }

    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const { data: profile, error: profileError } = await c.from('profiles')
      .select('user_id, username, display_name, role')
      .eq('user_id', data.user.id).maybeSingle();
    if (profileError) { await c.auth.signOut(); throw profileError; }

    // Jika login memakai alias, username profil harus cocok. Jika memakai email,
    // profil tetap divalidasi berdasarkan UUID akun Auth dan role yang diizinkan.
    const validRole = profile && ['admin', 'editor', 'treasurer'].includes(profile.role);
    const validAlias = clean.includes('@') || (profile && profile.username.toLowerCase() === clean);
    if (!profile || !validRole || !validAlias) {
      await c.auth.signOut();
      throw new Error('Akun Auth berhasil diverifikasi, tetapi profil atau role belum terdaftar dengan benar di public.profiles. Jalankan SQL setup/create_admin_profile.sql setelah akun Auth dibuat.');
    }
    return { user: data.user, profile };
  }

  async function signOut() {
    const { error } = await requireClient().auth.signOut();
    if (error) throw error;
  }

  async function loadProfile() {
    const { profile } = await getSessionProfile();
    return profile;
  }

  async function loadEvents() {
    const { data, error } = await requireClient().from('events')
      .select('id,title,category,description,start_date,end_date,dates,event_time,location,responsible,is_published,created_at')
      .order('start_date', { ascending: true });
    if (error) throw error;
    return (data || []).map(row => ({
      id: row.id, title: row.title, category: row.category || 'Kegiatan', description: row.description || '',
      startDate: row.start_date, endDate: row.end_date || row.start_date,
      dates: Array.isArray(row.dates) && row.dates.length ? row.dates : undefined,
      time: row.event_time || '', location: row.location || '', responsible: row.responsible || '',
      isPublished: row.is_published,
      fixed: ['haul','nisfu-syaban','milad-isra-miraj','berlian','ziarah-kubro','istighosah'].includes(row.id)
    }));
  }

  async function insertEvent(event) {
    const payload = {
      id: event.id, title: event.title, category: event.category || 'Kegiatan', description: event.description || '',
      start_date: event.startDate, end_date: event.endDate || event.startDate, dates: event.dates || [],
      event_time: event.time || null, location: event.location || null, responsible: event.responsible || null,
      is_published: true
    };
    const { data, error } = await requireClient().from('events').insert(payload).select().single();
    if (error) throw error;
    return data;
  }

  async function deleteEvent(id) {
    const { error } = await requireClient().from('events').delete().eq('id', id);
    if (error) throw error;
  }

  async function loadTarawihSchedules() {
    const { data, error } = await requireClient().from('tarawih_schedules')
      .select('service_date,imam_name,notes').gte('service_date','2027-02-10').lte('service_date','2027-03-03')
      .order('service_date', { ascending: true });
    if (error) throw error;
    return Object.fromEntries((data || []).map(row => [row.service_date, row.imam_name || '']));
  }

  async function saveTarawihSchedules(values) {
    const { data: userData, error: userError } = await requireClient().auth.getUser();
    if (userError) throw userError;
    const rows = Object.entries(values).map(([date, imam]) => ({
      service_date: date, imam_name: String(imam || '').trim() || null, updated_by: userData.user?.id || null
    }));
    if (!rows.length) return;
    const { error } = await requireClient().from('tarawih_schedules').upsert(rows, { onConflict: 'service_date' });
    if (error) throw error;
  }

  // Modul Notulensi Rapat. Metadata disimpan di tabel privat, lampiran di bucket Storage privat.
  async function loadMeetingMinutes() {
    const { data, error } = await requireClient().from('meeting_minutes')
      .select('id,title,meeting_date,meeting_time,location,chairperson,secretary,attendees,agenda,discussion,decisions,follow_up,status,attachment_path,attachment_name,attachment_mime,attachment_size,created_by,created_at,updated_at')
      .order('meeting_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }

  async function insertMeetingMinute(record) {
    const { data, error } = await requireClient().from('meeting_minutes')
      .insert(record).select().single();
    if (error) throw error;
    return data;
  }

  async function updateMeetingMinute(id, record) {
    const c = requireClient();
    const { data: userData, error: userError } = await c.auth.getUser();
    if (userError) throw userError;
    const { data, error } = await c.from('meeting_minutes')
      .update({ ...record, updated_by: userData.user?.id || null })
      .eq('id', id).select().single();
    if (error) throw error;
    return data;
  }

  async function setMeetingMinuteStatus(id, status) {
    if (!['active', 'archived'].includes(status)) throw new Error('Status arsip tidak valid.');
    return updateMeetingMinute(id, { status });
  }

  async function deleteMeetingMinute(id) {
    const { data, error } = await requireClient().from('meeting_minutes')
      .delete().eq('id', id).select('id').single();
    if (error) throw error;
    return data;
  }

  async function uploadMeetingMinuteFile(recordId, file, contentType) {
    const c = requireClient();
    const { data: userData, error: userError } = await c.auth.getUser();
    if (userError) throw userError;
    if (!userData.user?.id) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
    const safeName = String(file?.name || 'lampiran').normalize('NFKC')
      .replace(/[\\/]/g, '-')
      .replace(/[^\p{L}\p{N}._-]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 100) || 'lampiran';
    const path = `${userData.user.id}/${recordId}/${Date.now()}-${safeName}`;
    const { error } = await c.storage.from('meeting-minutes').upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: contentType || file.type || 'application/octet-stream'
    });
    if (error) throw error;
    return path;
  }

  async function removeMeetingMinuteFile(path) {
    if (!path) return;
    const { error } = await requireClient().storage.from('meeting-minutes').remove([path]);
    if (error) throw error;
  }

  async function createMeetingMinuteFileUrl(path) {
    if (!path) throw new Error('Lampiran tidak tersedia.');
    const { data, error } = await requireClient().storage.from('meeting-minutes').createSignedUrl(path, 300);
    if (error) throw error;
    if (!data?.signedUrl) throw new Error('Tautan unduhan sementara tidak berhasil dibuat.');
    return data.signedUrl;
  }

  // Modul Buku Kas V1.6. Seluruh query tunduk pada RLS migration 004.
  async function loadCashTransactions() {
    const c = requireClient();
    const rows = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await c.from('cash_transactions')
        .select('id,transaction_date,transaction_type,category,counterparty,description,amount,status,void_reason,voided_by,voided_at,receipt_path,receipt_name,receipt_mime,receipt_size,created_by,updated_by,created_at,updated_at')
        .order('transaction_date', { ascending: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < pageSize) break;
    }
    return rows;
  }

  async function insertCashTransaction(record) {
    const c = requireClient();
    const { data: userData, error: userError } = await c.auth.getUser();
    if (userError) throw userError;
    if (!userData.user?.id) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
    const payload = {
      id: record.id,
      transaction_date: record.transaction_date,
      transaction_type: record.transaction_type,
      category: record.category,
      counterparty: record.counterparty || null,
      description: record.description || '',
      amount: record.amount,
      created_by: userData.user.id,
      status: 'posted',
      receipt_path: record.receipt_path || null,
      receipt_name: record.receipt_name || null,
      receipt_mime: record.receipt_mime || null,
      receipt_size: record.receipt_size || null
    };
    const { data, error } = await c.from('cash_transactions').insert(payload).select().single();
    if (error) throw error;
    return data;
  }

  async function updateCashTransaction(id, record) {
    const payload = {
      transaction_date: record.transaction_date,
      transaction_type: record.transaction_type,
      category: record.category,
      counterparty: record.counterparty || null,
      description: record.description || '',
      amount: record.amount
    };
    const { data, error } = await requireClient().from('cash_transactions')
      .update(payload).eq('id', id).eq('status', 'posted').select().single();
    if (error) throw error;
    return data;
  }

  async function voidCashTransaction(id, reason) {
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 8) throw new Error('Alasan pembatalan minimal 8 karakter.');
    const { data, error } = await requireClient().from('cash_transactions')
      .update({ status: 'voided', void_reason: cleanReason })
      .eq('id', id).eq('status', 'posted').select().single();
    if (error) throw error;
    return data;
  }

  async function uploadCashReceipt(transactionId, file, contentType) {
    const c = requireClient();
    const { data: userData, error: userError } = await c.auth.getUser();
    if (userError) throw userError;
    if (!userData.user?.id) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
    const safeName = String(file?.name || 'bukti-transaksi').normalize('NFKC')
      .replace(/[\\/]/g, '-')
      .replace(/[^\\p{L}\\p{N}._-]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 100) || 'bukti-transaksi';
    const path = `${userData.user.id}/${transactionId}/${Date.now()}-${safeName}`;
    const { error } = await c.storage.from('cash-transaction-receipts').upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: contentType || file.type || 'application/octet-stream'
    });
    if (error) throw error;
    return path;
  }

  async function attachCashReceipt(transactionId, file, path, contentType) {
    const { data, error } = await requireClient().from('cash_transactions')
      .update({
        receipt_path: path,
        receipt_name: file.name,
        receipt_mime: contentType || file.type,
        receipt_size: file.size
      })
      .eq('id', transactionId).eq('status', 'posted')
      .is('receipt_path', null).select().single();
    if (error) throw error;
    return data;
  }

  async function removeCashReceipt(path) {
    if (!path) return;
    const { error } = await requireClient().storage.from('cash-transaction-receipts').remove([path]);
    if (error) throw error;
  }

  async function createCashReceiptSignedUrl(path) {
    if (!path) throw new Error('Bukti transaksi tidak tersedia.');
    const { data, error } = await requireClient().storage.from('cash-transaction-receipts').createSignedUrl(path, 300);
    if (error) throw error;
    if (!data?.signedUrl) throw new Error('Tautan bukti transaksi tidak berhasil dibuat.');
    return data.signedUrl;
  }

  async function loadCashTransactionAudit(transactionId) {
    const { data, error } = await requireClient().from('cash_transaction_audit')
      .select('id,transaction_id,action,actor_user_id,before_data,after_data,created_at')
      .eq('transaction_id', transactionId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return data || [];
  }

  async function migrateLegacyLocalData() {
    const c = requireClient();
    const safeRead = key => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
    const oldEvents = safeRead('kemenagOspaiEventsV11');
    const oldImams = safeRead('kemenagOspaiBerlianImamsV11');
    let eventsCount = 0, slotsCount = 0;
    if (Array.isArray(oldEvents) && oldEvents.length) {
      const rows = oldEvents.filter(x => x && x.id && x.startDate).map(x => ({
        id: String(x.id), title: String(x.title || 'Agenda tanpa judul'), category: x.category || 'Kegiatan',
        description: x.description || '', start_date: x.startDate, end_date: x.endDate || x.startDate,
        dates: Array.isArray(x.dates) ? x.dates : [], event_time: x.time || null,
        location: x.location || null, responsible: x.responsible || null, is_published: true
      }));
      if (rows.length) {
        const { error } = await c.from('events').upsert(rows, { onConflict: 'id' });
        if (error) throw error;
        eventsCount = rows.length;
      }
    }
    if (oldImams && typeof oldImams === 'object' && !Array.isArray(oldImams)) {
      const rows = Object.entries(oldImams).filter(([d]) => d >= '2027-02-10' && d <= '2027-03-03')
        .map(([d, name]) => ({ service_date: d, imam_name: String(name || '').trim() || null }));
      if (rows.length) {
        const { error } = await c.from('tarawih_schedules').upsert(rows, { onConflict: 'service_date' });
        if (error) throw error;
        slotsCount = rows.length;
      }
    }
    return { eventsCount, slotsCount };
  }

  window.KOSPAIBackend = {
    configured, settingsPresent, client, getSessionProfile, loadProfile, signIn, signOut,
    loadEvents, insertEvent, deleteEvent, loadTarawihSchedules, saveTarawihSchedules,
    loadMeetingMinutes, insertMeetingMinute, updateMeetingMinute, setMeetingMinuteStatus,
    deleteMeetingMinute, uploadMeetingMinuteFile, removeMeetingMinuteFile, createMeetingMinuteFileUrl,
    loadCashTransactions, insertCashTransaction, updateCashTransaction, voidCashTransaction,
    uploadCashReceipt, attachCashReceipt, removeCashReceipt, createCashReceiptSignedUrl,
    loadCashTransactionAudit,
    migrateLegacyLocalData
  };
})();
