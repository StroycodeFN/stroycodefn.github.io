// Public settings of the Stroy site. The "anon" key of Supabase is PUBLIC by design (it is in every visitor's
// browser): it only gives what the database rules (web/supabase/schema.sql) allow. Never put the service_role key here.
window.STROY_CONFIG = {
  supabaseUrl: '',      // ex. https://abcdefgh.supabase.co
  supabaseAnonKey: ''   // Supabase > Project Settings > API > anon public
}
