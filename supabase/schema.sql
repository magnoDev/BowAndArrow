-- Ranking global do Flecha Ligeira (Supabase / PostgreSQL)
-- Cole este script em: Supabase → SQL Editor → New query → Run

create table if not exists public.scores (
  id         bigint generated always as identity primary key,
  name       text        not null check (char_length(name) between 1 and 16),
  score      integer     not null check (score between 0 and 10000000),
  level      integer     not null default 1 check (level between 1 and 999),
  created_at timestamptz not null default now()
);

create index if not exists scores_score_idx on public.scores (score desc, created_at asc);

alter table public.scores enable row level security;

-- Qualquer pessoa pode ler o ranking
drop policy if exists "scores_select" on public.scores;
create policy "scores_select" on public.scores
  for select to anon, authenticated using (true);

-- Qualquer pessoa pode inserir uma pontuação (dentro dos limites)
drop policy if exists "scores_insert" on public.scores;
create policy "scores_insert" on public.scores
  for insert to anon, authenticated
  with check (
    char_length(name) between 1 and 16
    and score between 0 and 10000000
    and level between 1 and 999
  );

-- Permissões da API (necessárias em projetos novos do Supabase)
grant usage on schema public to anon, authenticated;
grant select, insert on public.scores to anon, authenticated;

-- Ninguém pode alterar ou apagar pelo site (só você, pelo painel do Supabase)
revoke update, delete on public.scores from anon, authenticated;
