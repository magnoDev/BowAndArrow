# 🏹 Flecha Ligeira

Jogo de arco e flecha em HTML5 (Canvas + JavaScript puro, sem dependências), jogável no navegador do PC e do celular, com ranking de pontuação.

**Jogar:** https://magnodev.github.io/BowAndArrow/

## Como jogar

| | Computador | Celular |
|---|---|---|
| Subir/descer | mover o mouse, ↑/↓ ou W/S | arrastar o dedo no lado esquerdo |
| Atirar | segurar e soltar o clique ou o Espaço | segurar e soltar o dedo no lado direito |
| Pausar | P ou Esc | botão ⏸ |

Quanto mais você puxa o arco, mais forte e reta a flecha voa. Cada fase tem flechas limitadas; se acabarem antes do objetivo, você perde uma vida. Flechas que sobram viram bônus, e acertar vários alvos com a mesma flecha faz combo.

### Fases
1. **Festa dos Balões**: estoure 15 balões
2. **Balões Dourados**: dourados valem o triplo; os balões-trovão pretos roubam flechas
3. **Vale das Geleias**: geleias grandes se dividem em duas
4. **Revoada de Morcegos**: não deixe que eles te alcancem
5. **Alvo Andarilho**: acertar na mosca dá uma flecha extra
6. **Névoa Assombrada**: fantasmas só podem ser atingidos quando estão visíveis
7. **Nuvem Rabugenta**: chefe que lança raios

Depois da fase 7 o jogo recomeça mais difícil (+1 vida).

## Publicar no GitHub Pages

1. Faça o merge deste código na branch `main`.
2. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. O workflow `.github/workflows/pages.yml` publica o site a cada push na `main`.

## Ranking global (opcional, gratuito)

Sem configuração, o ranking fica salvo **só no navegador de cada jogador**. Para um ranking compartilhado entre todos:

1. Crie um projeto gratuito em https://supabase.com.
2. Em **SQL Editor**, cole e rode o conteúdo de [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Project Settings → API**, copie a *Project URL* e a chave pública *anon*.
4. Preencha `supabaseUrl` e `supabaseAnonKey` em [`js/config.js`](js/config.js) e faça o commit.

A chave *anon* é pública por natureza. As políticas de segurança (RLS) do `schema.sql` só permitem ler e inserir pontuações dentro de limites válidos; ninguém consegue editar nem apagar registros pelo site. Como todo jogo que roda só no navegador, alguém com conhecimento técnico pode enviar uma pontuação falsa. Para remover entradas indevidas, use o painel do Supabase (*Table Editor → scores*).

## Rodar localmente

```bash
python3 -m http.server 8000
```

Depois abra http://localhost:8000.
