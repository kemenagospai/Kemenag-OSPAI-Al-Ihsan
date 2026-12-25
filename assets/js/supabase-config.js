/* Konfigurasi publik Supabase Kemenag OSPAI.
 * URL dan Publishable Key boleh digunakan di browser.
 * Jangan menaruh password, sb_secret_*, service_role, atau database password di sini.
 */
window.KEMENAG_SUPABASE_CONFIG = {
  url: "https://zchgxbqyxchtyuiwqloa.supabase.co",
  publishableKey: "sb_publishable_EKU9QO2PLdvW1sG4tEeeMw_jpjx7hsr",
  loginAliases: {
    // Username yang dimasukkan pada form login akan diterjemahkan ke email akun Auth ini.
    "kemenag.id": "kemenagospai@gmail.com"
  }
};
