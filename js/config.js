/*
 * Configuração do ranking.
 *
 * Sem configuração, o ranking fica salvo apenas no navegador (localStorage).
 * Para um ranking GLOBAL (compartilhado entre todos os jogadores), crie um
 * projeto gratuito no Supabase (https://supabase.com), rode o SQL de
 * supabase/schema.sql e preencha os campos abaixo com a "Project URL" e a
 * chave pública "anon" (Project Settings → API). A chave anon é pública por
 * definição; a segurança vem das políticas RLS definidas no schema.sql.
 */
window.GAME_CONFIG = {
  // Os valores abaixo são preenchidos automaticamente pelo GitHub Actions
  // (.github/workflows/static.yml) a partir dos secrets SUPABASE_URL e
  // SUPABASE_ANON_KEY no momento da publicação. Não coloque as chaves aqui.
  supabaseUrl: '__SUPABASE_URL__',
  supabaseAnonKey: '__SUPABASE_ANON_KEY__',
  table: 'scores',
  rankingSize: 20,
};
