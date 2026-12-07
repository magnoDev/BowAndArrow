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
  supabaseUrl: 'https://pyvkycpikvwwzqmyfgpa.supabase.co/rest/v1/',
  supabaseAnonKey: 'sb_publishable_RtXWNj4F6ImLb3coeKjRDQ_Swu_gxrG',
  table: 'scores',
  rankingSize: 20,
};
