// Public settings of the Stroy site. The "anon" key of Supabase is PUBLIC by design (it is in every visitor's
// browser): it only gives what the database rules (web/supabase/schema.sql) allow. Never put the service_role key here.
window.STROY_CONFIG = {
  supabaseUrl: 'https://qcwkwyrsnwnrvgjzqxnk.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjd2t3eXJzbnducnZnanpxeG5rIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5ODMyODksImV4cCI6MjExMjU1OTI4OX0.hBC8D_PLWy2HifecjniT18HlxSQ3qzTvCktrqbYO93A' // public by design
}
