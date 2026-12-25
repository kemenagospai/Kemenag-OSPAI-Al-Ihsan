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
    migrateLegacyLocalData
  };
})();
