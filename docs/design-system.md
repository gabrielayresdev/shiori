# Design system

Fonte: [`design/shiori-design-system.pdf`](design/shiori-design-system.pdf) (v0.1, 10 páginas: fundamentos, componentes e as telas de candidaturas, importação, experimentos, configurações, login e cadastro, no claro e no escuro). Este arquivo resume as regras e registra como elas viraram código. Na dúvida, o PDF vale para o visual e o PRD vale para o comportamento.

## Princípios

- **Quieto:** bordas finas de 1 px (`--border`), quase sem sombra, nenhum gradiente. Quem faz barulho é a informação.
- **Denso, mas não apertado:** linhas de tabela com 44 px e bastante respiro em volta.
- **Um só destaque:** índigo (ai) para ação. O vermelhão (shu) só marca onde você está: item ativo da navegação, linha aberta na tabela, prazo vencido.

## Tokens

Ficam todos em `web/app/globals.css`, com os nomes do shadcn. Os componentes de `components/ui` leem os tokens, então trocar um valor ali muda o app inteiro.

| Grupo | Tokens |
|---|---|
| Papel e tinta | `--background` #F7F4EC, `--card` #FBFAF6, `--sunken` #EFEBE1, `--border` #E2DCCE, `--border-strong` #CFC7B5 (também `--input`), `--foreground` #1F1E1C, `--muted-foreground` #6B655A |
| Ai-zome (primária) | `--primary` #2E4B73, `--primary-hover` #253E60, `--primary-foreground` #FBFAF6, `--primary-soft` #E2E8F1, `--ring` #5A77A3 |
| Shu (marcador) | `--shu` #C8472D (só decorativo), `--shu-text` #A83A24 (texto e erro), `--shu-soft` #F6E3DC, `--destructive` #A83A24 |
| Status (fundo / texto) | `--status-{saved,applied,in-process,interview,offer,rejected}` e `-foreground`. Todos com contraste acima de 6:1 |
| Flags | `--flag-stale` #6B655A, `--flag-expired` #A83A24 |
| Gráficos | `--activity-0…4` (um só matiz, do papel ao índigo), `--chart-1…5` (variantes A–D e "outros"). O vermelhão fica de fora dos gráficos |

O mapeamento para o shadcn: `muted`, `secondary` e `accent` = `--sunken`; `popover` = `--card`. O tema escuro já está definido em `.dark` (valores medidos no PDF), mas ainda não tem como ligar: nada aplica a classe.

## Tipografia e forma

- Geist (texto) e Geist Mono (números). `栞` aparece só no wordmark (`components/wordmark.tsx`), em Noto Serif JP. Nenhuma fonte pincelada na interface.
- Utilitários em `globals.css`: `t-display` 32/40·500, `t-h1` 22/30·600, `t-h2` 16/24·600, `t-body` 14/21, `t-small` 13/19, `eyebrow` 11·500 em caixa alta, e `num` (Geist Mono 13 com algarismos tabulares, para datas, valores e o final das chaves).
- Espaçamento em base 4. Raios: sm 3, base 4 (`rounded-lg`, usado em botões e campos), lg 6 (`rounded-xl`, usado em cards) e pill. Só popover e menu têm sombra (`--shadow-pop`).
- Botões com 34 px de altura (sm 28). Um botão primário por tela. Enquanto carrega, o rótulo vai para o gerúndio com reticências ("Salvando…").

## Componentes do sistema

- `StatusPill` / `FlagPill` (`components/status-pill.tsx`): o status é uma pill preenchida com um ponto, para que a cor nunca seja a única pista, e vem sempre primeiro. As flags têm só contorno: tracejado para "Sem resposta", vermelhão contínuo para "Prazo vencido". Elas vêm depois do status e podem acumular. A linha da tabela não muda de cor.
- `Ribbon` (`components/ribbon.tsx`): a fita. Tem só dois usos: o item ativo da navegação (`app-nav.tsx`) e a linha aberta da tabela.
- `FormAlert`: aviso inline (erro em `shu-soft`, informação em `primary-soft`). O erro de um campo fica embaixo do campo, e o erro de uma ação fica acima do formulário. Erro nunca vira toast.

## Voz

pt-BR, tratando por "você", sem "!". Um erro diz o que aconteceu e o que fazer ("Não foi possível salvar. Tente de novo."). Estado vazio convida a agir ("Nenhuma candidatura ainda. Importe a primeira vaga.").

## Estado da implementação

| Tela | Estado |
|---|---|
| Tokens, primitivos `ui/*`, shell (wordmark e nav com fita) | Feito |
| `/login`, `/signup` | Feito |
| `/` (candidaturas) | Feito, com as diferenças abaixo |
| `/import`, `/experiments`, `/settings` | Já herdam os tokens e os primitivos. O layout de cada tela ainda não segue o PDF |
| Tema escuro | Tokens prontos, falta o seletor |

Diferenças entre `/` e o mock. Vale o PRD até alguém decidir mudar:

- **Filtros:** o mock mostra abas de status com contagem, busca por empresa ou cargo, selects de modelo e de nível, "Só sem resposta" e "Esconder vencidas". O código continua com os filtros do RF05 (vários status, prazo em 7 dias, esconder paradas), agora com o visual das abas. As contagens precisam de um endpoint, e os outros filtros são escopo novo.
- **Subtítulo** "38 candidaturas · 10 em andamento": depende das mesmas contagens, então ainda não existe.
- **Detalhe da linha:** "Mudar status" continua como o formulário inline do RF07 (select, anotação e salvar), em vez de um menu. "Editar" e "Excluir" ainda não existem na UI.
- **Timeline:** mostra o tempo relativo com a data exata no hover, e o ícone do ator, como pede o PRD. O mock mostra a data absoluta.
