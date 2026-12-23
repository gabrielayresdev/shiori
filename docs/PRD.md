# Job Tracker — PRD + TDD (MVP)

> Documento de referência para o desenvolvimento. Reúne as decisões de produto e as decisões técnicas tomadas até agora.
> Última revisão: 30/11/2026

---

## Sumário

1. [Contexto e objetivo](#1-contexto-e-objetivo)
2. [Escopo do MVP](#2-escopo-do-mvp)
3. [Requisitos de produto](#3-requisitos-de-produto)
4. [Arquitetura](#4-arquitetura)
5. [Modelo de dados](#5-modelo-de-dados)
6. [API](#6-api)
7. [Importação de vagas](#7-importação-de-vagas)
8. [Extração com LLM](#8-extração-com-llm)
9. [Status e histórico](#9-status-e-histórico)
10. [Frontend](#10-frontend)
11. [Autenticação](#11-autenticação)
12. [Padrões de código](#12-padrões-de-código)
13. [Infraestrutura e segurança](#13-infraestrutura-e-segurança)
14. [Decisões em aberto](#14-decisões-em-aberto)
15. [Futuro (fora do MVP)](#15-futuro-fora-do-mvp)

---

## 1. Contexto e objetivo

**Problema:** acompanhar candidaturas espalhadas por várias plataformas (LinkedIn, Gupy, páginas de carreira) é manual e fácil de perder: prazos passam, candidaturas são esquecidas, não fica registro do que aconteceu em cada processo.

**Objetivo:** um tracker pessoal de candidaturas que ajude a conseguir um emprego nos próximos 2 meses. O usuário cola o link de uma vaga, o sistema extrai os dados, o usuário revisa e salva, e depois acompanha o status de cada candidatura num só lugar.

**Princípios:**
- **Pragmático e mínimo:** o projeto não pode competir com o tempo de se candidatar. Nada de abstração sem necessidade real.
- **Humano no controle:** a LLM sugere, o usuário revisa antes de salvar.
- **Rastreabilidade:** toda mudança de status registra quem fez (usuário ou automação) e por quê.

---

## 2. Escopo do MVP

### Dentro

- Autenticação com email + senha
- Importação de vaga por link, com extração via LLM e revisão em formulário antes de salvar
- Fallback de colar o texto da vaga manualmente
- Lista de candidaturas em tabela, com filtros e ordenação
- Linha expansível com detalhes e timeline de atualizações
- Mudança de status com anotação
- Sinalização de candidaturas paradas (calculada, sem job)
- Gráfico de atividade diária na tela inicial, no estilo do gráfico de contribuições do GitHub
- Configuração do provider/modelo de LLM e da API key pela própria interface
- Deploy em containers numa VPS
- Lista de tarefas simples na tela inicial
- Contatos de recrutadores por candidatura, extraídos pela LLM quando a vaga traz e editáveis depois
- Avaliação do currículo contra uma vaga salva, via LLM, a partir de um PDF enviado
- Experimentos de candidatura (testes A/B de abordagens, como currículo manual contra gerado por IA), com o funil por variante
- Exclusão de uma candidatura
- Tarefas concluídas contando no gráfico de atividade
- Servidor MCP para um assistente listar as vagas salvas e salvar vagas novas, com chave pessoal

### Fora

- Integração com e-mail (ainda sem decisão de implementação)
- Bot do Telegram
- Agregação/crawling automático de vagas
- Kanban
- Testes automatizados
- Recomendação automática de vagas pelo perfil (a avaliação do RF13 é sob demanda, uma vaga por vez)

---

## 3. Requisitos de produto

### RF01 — Autenticação
- Usuário faz login com email e senha.
- Cadastro em `/signup`, restrito a uma allowlist de emails configurada no `api` (`ALLOWED_SIGNUP_EMAILS`). Sem verificação de email.
- Logout pelo header do app.
- Troca de senha em `/settings`, exigindo a senha atual; as outras sessões são encerradas.
- Sem "esqueci a senha" pela UI (não há envio de email no MVP): o reset é feito por um script no container do `api`.
- Todas as telas e endpoints, exceto login e cadastro, exigem sessão.

### RF02 — Importar vaga por link
- Tela com um input de texto para o link da vaga.
- Ao enviar, o sistema busca a vaga, extrai os dados **sempre com a LLM** e exibe um **formulário editável preenchido**. Nada é salvo nesta etapa.
- O formulário sempre mostra um aviso para conferir os campos antes de salvar.
- Se a vaga já foi salva, o sistema avisa e mostra um link para ela, sem chamar a LLM.

### RF03 — Importar vaga por texto
- Se a busca falhar (bloqueio, authwall, página que depende de JavaScript), o formulário abre com um textarea para colar o texto da vaga, que passa pela mesma extração.
- É o caminho manual para o LinkedIn quando o endpoint público falha.
- **Botão "Enviar ao Shiori"** (bookmarklet, em Configurações): para sites que bloqueiam a leitura pelo servidor (o Glassdoor responde com o desafio do Cloudflare), um clique na aba da vaga lê o texto da página no navegador do usuário e abre `/import#url=…&text=…` numa nova aba. A importação lê o fragmento (que nunca chega a um servidor), apaga-o da barra de endereço e preenche o link e a caixa de texto como se o texto tivesse sido colado. A extração só roda com o clique em "Extrair dados" (qualquer site poderia abrir esse link e gastar a cota da LLM). Se houver texto selecionado (≥ 200 caracteres), ele é usado; senão o painel de detalhes da vaga (seletores do Glassdoor), senão o `main`/`article` com mais texto, senão o `body`. Truncado em 20 mil caracteres. Numa página do Glassdoor sem o id da vaga na URL (busca), o link vai vazio e o usuário cola o da vaga: a URL da busca é a mesma para todas as vagas abertas nela.

### RF04 — Salvar candidatura
- O usuário revisa ou corrige os campos e confirma.
- A candidatura é salva com status `saved` e um evento inicial no histórico.

### RF05 — Listar candidaturas
- Tabela com: empresa, cargo, status (badge), prazo, modelo de trabalho, última atualização.
- Filtros (no servidor, guardados na URL da `/`):
  - **status**, com vários selecionáveis (nenhum = todos);
  - **"prazo nos próximos 7 dias"**: prazo exibido (o da vaga nas `saved`, o da etapa atual nas ativas, RF18) entre hoje e hoje + 7;
  - **"esconder paradas"**: esconde as `stale` **e** as `expired`. Começa desligado.
  - **busca** por texto livre: cada palavra precisa aparecer (sem diferenciar maiúsculas, como trecho) na empresa, no cargo, na stack, no local ou nas notas. Atualiza a lista após uma pausa na digitação. Não busca no texto completo da vaga.
- Ordenação padrão por grupos: primeiro as `saved`, por prazo mais próximo (sem prazo no fim do grupo); depois as ativas (`applied`, `in_process`, `interview`, `offer`), as há mais tempo sem atualização primeiro; por fim as `rejected`, as mais recentes primeiro. Clicar no cabeçalho de uma coluna reordena (no client, sobre o resultado filtrado).
- "Última atualização" é o `last_event_at`: só muda com uma mudança de status.
- No mobile, as linhas viram cards compactos com os mesmos dados.

### RF06 — Detalhes e histórico
- Clicar numa linha expande uma área abaixo dela, com layout livre (não segue as colunas da tabela):
  - **Detalhes:** stack, contrato, local, link da vaga, notas gerais e a ação de mudar status.
  - **Timeline:** atualizações da mais recente para a mais antiga, com status, data relativa (data exata no hover), ícone e nome do ator, e a anotação.
- No mobile, detalhes e timeline aparecem empilhados.

### RF07 — Mudar status
- O usuário escolhe o novo status e pode adicionar uma anotação.
- Só transições válidas são permitidas (ver [seção 9](#9-status-e-histórico)).

### RF08 — Candidaturas paradas
- Uma candidatura é sinalizada como **parada** (`stale`) quando fica sem atualização além do limite do seu status:

| Status | Parada após |
|---|---|
| `applied` | 30 dias |
| `in_process` | 21 dias |
| `interview` | 14 dias |

- Uma candidatura `saved` com prazo vencido é sinalizada como **expirada**.
- A sinalização é calculada na consulta. O status no banco não muda, e uma nova atualização remove a sinalização automaticamente.
- "Hoje" (prazo vencido, filtro de prazo) é a data em `America/Sao_Paulo`.

### RF09 — Configuração de LLM
- Tela de configurações onde o usuário escolhe o provider, o modelo (de uma lista fixa por provider) e informa a API key.
- A chave é validada ao salvar e nunca é exibida de novo: a UI mostra só os 4 últimos caracteres.

### RF10 — Gráfico de atividade
- No topo da `/`, acima da tabela, um gráfico no estilo do de contribuições do GitHub: um quadrado por dia, colunas por semana (domingo a sábado), cobrindo as últimas 52 semanas até hoje.
- **Atividade** de um dia = número de mudanças de status feitas nele, somando todas as candidaturas do usuário, mais as tarefas concluídas nele (RF16). Salvar uma vaga (o evento inicial) não conta.
- Quanto mais eventos, mais forte o verde. São 5 níveis com faixas fixas:

| Eventos no dia | Nível |
|---|---|
| 0 | vazio (cinza) |
| 1 | 1 |
| 2–3 | 2 |
| 4–6 | 3 |
| 7+ | 4 |

- Hover num quadrado mostra um tooltip com a data e a contagem ("3 atividades em 12 de nov.").
- Clicar num quadrado (ou tocar, no mobile) mostra abaixo do gráfico as mudanças daquele dia: hora, vaga (com link para a linha na tabela) e "De → Para". Clicar de novo no mesmo dia, ou num dia vazio, fecha a lista.
- Acima do gráfico, o total do período ("42 atividades no último ano").
- O dia é a data em `America/Sao_Paulo`, como no RF08.
- No mobile, o gráfico rola na horizontal e abre mostrando as semanas mais recentes.

### RF11 — Lista de tarefas
- Na `/`, entre o gráfico de atividade e a tabela, um card com uma lista de tarefas do usuário. Cada tarefa tem só um título e se está feita.
- As tarefas são globais, sem ligação com uma candidatura.
- Um input "Nova tarefa" adiciona com Enter. Um checkbox marca e desmarca. Um botão remove a tarefa.
- As pendentes vêm primeiro, na ordem em que foram criadas. As feitas vão para o fim, riscadas. "Limpar concluídas" esconde todas as feitas de uma vez, depois de uma confirmação, e só aparece quando há alguma feita. Elas não são apagadas: ficam no banco, só deixam de aparecer na lista.
- A lista tem altura máxima e rola por dentro do card, sem empurrar a tabela para baixo.
- Marcar uma tarefa conta no gráfico de atividade (RF16).

### RF12 — Contatos de recrutadores
- Uma candidatura tem zero ou mais contatos: nome, cargo (ex.: "Tech Recruiter", "Gestor"), email, LinkedIn e uma nota livre. Cada contato precisa de pelo menos nome, email ou LinkedIn.
- Na importação, a LLM extrai os contatos que a vaga citar explicitamente (ex.: "envie o currículo para fulana@empresa.com"). Eles aparecem numa lista editável no formulário de revisão e são salvos junto com a candidatura.
- Na linha expandida, os contatos aparecem nos detalhes e podem ser adicionados, editados e removidos a qualquer momento. As candidaturas salvas antes deste RF ganham contatos só assim.
- O email abre o cliente de email (`mailto:`), e o LinkedIn abre numa nova aba.
- Mudar contatos não é mudança de status: não gera evento nem altera a "última atualização".

### RF13 — Avaliação de currículo
- Na linha expandida, uma área para soltar (ou escolher) o currículo em PDF e um botão "Avaliar".
- O sistema extrai o texto do PDF e pede à LLM uma avaliação dura, no papel de um tech recruiter fazendo triagem, do currículo contra os dados e o texto salvos daquela vaga. O PDF não é guardado: ficam salvos o texto extraído e a avaliação.
- A avaliação traz:
  - **veredito**: passa, talvez ou não passa na triagem, numa frase direta;
  - **nota de aderência** de 0 a 10, com uma justificativa curta (5 é mediano; 8+ só com evidência forte em todos os requisitos obrigatórios);
  - **requisitos** da vaga (obrigatório, desejável ou implícito), cada um com a evidência no currículo (citação literal ou nenhuma) e a força dela (forte, fraca ou ausente);
  - **red flags**, do mais grave ao menos grave;
  - **palavras-chave** da vaga que um ATS buscaria e o currículo não tem;
  - até 3 **pontos fortes** para esta vaga;
  - até 5 **reescritas** de bullets do currículo ("antes → depois"), só com fatos do currículo, marcando `[PREENCHER: …]` onde faltar dado;
  - **perguntas** que um entrevistador faria para testar os pontos fracos.
- Ao lado da área de upload, quando já houver avaliação, um card com a nota, o veredito e a data da última ("6/10 · Talvez · há 2 dias"). Clicar abre um modal com a avaliação completa e, no fim, o texto extraído do currículo (recolhível).
- Avaliar de novo cria uma nova avaliação. A tela mostra só a última, mas as anteriores ficam salvas.
- Só PDF com texto, de até 1 MB. PDF escaneado (sem texto) dá erro claro.
- A avaliação pode levar até cerca de um minuto. O botão mostra o progresso e avisa disso.

### RF14 — Experimentos de candidatura
- Um experimento compara abordagens de candidatura (ex.: currículo escrito à mão contra currículo gerado por IA). Tem nome, hipótese opcional, de 2 a 6 variantes (nome e descrição) definidas na criação e fixas depois, e pode estar ativo ou encerrado. Vários podem estar ativos ao mesmo tempo.
- A **etapa** é opcional (candidatura enviada, em processo ou entrevista) e só decide onde a variante é escolhida: ao mudar uma vaga para essa etapa (ou passar por cima dela, como `applied → interview` para a etapa "em processo"), o formulário de status mostra um select opcional por experimento ativo dela. A etapa não muda depois de criado. Sem etapa, a variante é atribuída só pelos detalhes.
- Uma vaga tem no máximo uma variante por experimento, e pode estar em vários experimentos (ex.: um de currículo e um de entrevista). A escolha é manual e opcional; na linha expandida, a seção "Experimentos" permite atribuir, trocar ou remover a variante a qualquer momento, também em experimentos encerrados.
- Os resultados (`/experiments/:id`) mostram, por variante, as vagas que chegaram à etapa (ou enviadas, sem etapa) e o funil a partir dela: quantas tiveram resposta, até onde chegaram (em processo, entrevista, oferta, cumulativo pela etapa mais alta já atingida no histórico) e a situação atual (aguardando, sem resposta/parada, avançou e segue ativa, oferta, rejeitada sem avançar, rejeitada depois de avançar). Cada célula traz o número e a taxa ("3/42 · 7%").
- Com menos de 10 respostas no total, um aviso diz que as diferenças podem ser acaso. Uma nota fixa lembra do viés de escolher a variante pela vaga.
- Encerrar tira o experimento dos selects de status, mas os resultados continuam sendo atualizados. Excluir remove o experimento e as atribuições, nunca as vagas.

### RF15 — Excluir candidatura
- Na linha expandida, "Excluir candidatura" remove a vaga em qualquer status, depois de uma confirmação inline. Não há desfazer.
- A exclusão é definitiva (sem lixeira): leva junto o histórico, os contatos, as avaliações de currículo e as atribuições de experimentos. Os eventos dela somem do gráfico de atividade e dos resultados dos experimentos.
- Depois de excluída, a mesma vaga pode ser importada de novo (o dedup não a encontra mais).
- A lista e o gráfico são recarregados do servidor (`router.refresh()`).

### RF16 — Tarefas concluídas no gráfico de atividade
- Marcar uma tarefa como feita conta como uma atividade no dia em que foi marcada (`done_at`, data em `America/Sao_Paulo`), somada às mudanças de status do RF10.
- Desmarcar tira a atividade. Marcar de novo conta no dia da nova marcação.
- "Limpar concluídas" não tira as atividades (as tarefas só ficam escondidas). Remover uma tarefa feita também só a esconde, para que arrumar a lista não apague atividade. Remover uma pendente continua apagando.
- As tarefas concluídas antes deste RF não têm `done_at` e não contam.
- A lista do dia mostra as tarefas junto das mudanças de status, por hora: hora, título e "Tarefa concluída".
- Os rótulos do gráfico passam a dizer "atividades" ("3 atividades em 12 de nov.").
- Marcar ou desmarcar uma tarefa recarrega o gráfico (`router.refresh()`).

### RF17 — Servidor MCP
- Um servidor MCP remoto deixa um assistente (Claude Duet, Claude Code, conectores do claude.ai) consultar as vagas salvas e salvar uma vaga nova sem abrir o Shiori. Fica em `https://<domínio>/api/mcp`, passando pelo BFF.
- **Autenticação por chave pessoal**, sem OAuth: em `/settings`, o usuário cria uma chave com um nome (ex.: "Claude Duet"), que é mostrada uma única vez. No cliente, ela vai no header `Authorization: Bearer <chave>` (no claude.ai: "API key", enviada como "Authorization: Bearer"). A chave identifica o usuário: tudo que o MCP lê ou grava é só dele. A lista mostra nome, criação e último uso, e cada chave pode ser revogada.
- **Tools:**
  - `list_saved_jobs`: as vagas com status `saved` que não estão expiradas, na ordem do RF05 (prazo mais próximo primeiro, sem prazo no fim). Cada uma com id, empresa, cargo, prazo, modelo de trabalho, link e se foi salva por IA.
  - `save_job`: salva uma vaga com os dados já estruturados pelo assistente (link obrigatório, empresa, cargo, senioridade, contrato, local, modelo, stack, prazo, notas e, opcionalmente, o texto da vaga), validados pelas mesmas regras do RF04. Não busca a página nem chama a LLM configurada no Shiori. A vaga entra como `saved`, com o evento inicial.
- Se a vaga já foi salva (mesmo dedup do RF02), o `save_job` responde que ela já existe, com o id, sem erro e sem duplicar.
- **Vagas salvas por IA são marcadas:** o evento inicial é gravado com o ator `mcp` e o nome da chave. A tabela mostra um indicador "via IA" na linha, e a timeline mostra o ator. A marca é permanente, mesmo depois de mudanças de status.
- Fora: mudar status, editar ou excluir vagas pelo MCP; detalhes e timeline de uma vaga; contatos, tarefas e experimentos.

### RF18 — Data da etapa
- Ao mudar o status, o usuário pode informar a **data da etapa** (prazo de um teste, dia de uma entrevista) e, opcionalmente, um horário (hora local de `America/Sao_Paulo`). Horário sem data não é aceito.
- A data de uma etapa pode ser editada ou removida depois, pelo lápis na timeline, sem mudar o status: não cria evento, não muda a "última atualização", o gráfico de atividade nem o "sem resposta". O evento inicial não tem data de etapa (a data dele é o prazo da vaga).
- O **prazo da vaga** passa a ser editável (e removível) nos detalhes, para corrigir uma importação.
- **Prazo exibido** na coluna "Prazo", calculado na consulta: `saved` → prazo da vaga; `applied`, `in_process`, `interview`, `offer` → data do evento mais recente (pode ser vazia); `rejected` → nenhum. O destaque de "em breve" vale para qualquer status; vencido fica em vermelho só nas `saved` (`expired`) e apagado nas demais, sem badge novo. O filtro "prazo nos próximos 7 dias" e a ordenação pela coluna usam o prazo exibido.
- Fora: lembretes, notificações e integração com agenda; um alerta de "etapa vencida"; eventos sem mudança de status; datas de etapa no MCP. Plano em [`step-dates.md`](step-dates.md).

---

## 4. Arquitetura

### Visão geral

```
Browser
   │  HTTPS
   ▼
Caddy (reverse proxy, HTTPS automático) ──► web (Next.js)
                                              │  rede interna
                                              ▼
                                            api (NestJS) ──► internet (LLM, LinkedIn, Gupy, páginas)
                                              │  rede interna (internal: true)
                                              ▼
                                            postgres
```

### Decisões

| Decisão | Escolha | Motivo |
|---|---|---|
| Frontend | Next.js (App Router) | Stack já dominada |
| Backend | NestJS (Express) | Stack já dominada; integração do Better Auth não suporta Fastify bem |
| Banco | PostgreSQL | Stack já dominada |
| Organização | `web/` e `api/` totalmente separados, cada um com `package.json` e Dockerfile | Independência de deploy e de dependências |
| Comunicação | **BFF**: browser só fala com o Next; route handlers repassam para o Nest | O Nest não fica exposto publicamente |
| Schema compartilhado | Schema Zod do `JobData` **duplicado** no front | ~15 linhas; monorepo não compensa agora |

### BFF (Backend for Frontend)

- Um route handler catch-all no Next (`app/api/[...path]/route.ts`) repassa as requisições para `API_INTERNAL_URL` (ex: `http://api:3000`).
- Ele repassa `cookie` na ida e `Set-Cookie` na volta, o que é essencial para a sessão do Better Auth.
- Server Components buscam dados chamando o Nest direto pela URL interna, repassando o cookie de `cookies()`.
- **Observação:** esconder o Nest reduz a superfície exposta, mas não substitui a autenticação. O guard do Nest continua sendo a proteção real.

```ts
// web/app/api/[...path]/route.ts
const API = process.env.API_INTERNAL_URL;

async function proxy(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const url = new URL(req.url);
  const res = await fetch(`${API}/${path.join('/')}${url.search}`, {
    method: req.method,
    headers: {
      cookie: req.headers.get('cookie') ?? '',
      'content-type': req.headers.get('content-type') ?? '',
    },
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer(),
  });
  return new Response(res.body, { status: res.status, headers: res.headers });
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as PUT, proxy as DELETE };
```

### Módulos do backend

Organização **por feature**, não por camada:

```
api/src/
  auth/            # Better Auth
  applications/    # CRUD, listagem, transições de status, eventos, contatos
  job-sources/     # fetchers por fonte + resolver
  llm/             # port, adapters por provider, factory, geração validada
  extraction/      # extração de vaga (prompt + schema), sobre llm/
  resume-review/   # texto do PDF + avaliação (prompt + schema), sobre llm/
  todos/           # lista de tarefas
  experiments/     # experimentos A/B: variantes, atribuições, resultados
  llm-settings/    # configuração de provider/modelo/chave por usuário
  activity/        # gráfico de atividade
  mcp/             # servidor MCP (RF17): chaves pessoais, guard da chave, tools
  common/          # env validado, erros, filtros, utilitários (SSRF, crypto)
```

---

## 5. Modelo de dados

> SQL de referência, independente do ORM escolhido (ver [decisões em aberto](#14-decisões-em-aberto)).
> As tabelas `user`, `session`, `account` e `verification` são geradas pelo CLI do Better Auth.

### `applications`

```sql
create table applications (
  id             serial primary key,
  user_id        text not null references "user"(id),
  source         text not null,          -- 'linkedin' | 'gupy' | 'other'
  external_id    text not null,          -- ID na plataforma ou URL normalizada
  url            text not null,          -- URL original colada
  company        text not null,
  title          text not null,
  seniority      text,                   -- 'intern' | 'junior' | 'mid' | 'senior'
  contract       text,                   -- 'clt' | 'pj' | 'internship' | ...
  location       text,
  remote         text,                   -- 'remote' | 'hybrid' | 'onsite'
  stack          text[] not null default '{}',
  deadline       date,
  status         text not null default 'saved',
  applied_at     date,
  notes          text,
  raw            jsonb,                  -- { text }: o texto enviado à LLM (até 20k caracteres)
  last_event_at  timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  unique (user_id, source, external_id)
);
```

- **Dedup** pelo trio `(user_id, source, external_id)`, não pela URL crua: a mesma vaga chega com URLs diferentes (`/jobs/view/123`, `?trackingId=...`, `?currentJobId=123`).
- Para fontes sem ID, `external_id` = URL normalizada: host em minúsculas e sem `www.`, path como veio (há IDs que diferenciam maiúsculas) e sem barra final, sem `#fragmento` (exceto rotas de SPA como `#/vaga/123`), sem esquema, removendo **só os parâmetros de rastreamento** (`utm_*`, `gclid`, `fbclid`, `trackingId`, `ref`...) e ordenando os restantes. Sites que identificam a vaga pela query (`?id=1`) gerariam um 409 falso se a query inteira fosse removida.
- `external_id` é calculado a partir da **URL colada**, não da URL final após redirects: é determinístico e permite checar a dedup antes do fetch.
- `last_event_at` é desnormalizado e atualizado **somente** pela `transition()`.

### `events`

```sql
create type actor_type as enum ('user', 'llm', 'mcp', 'script', 'job');

create table events (
  id              serial primary key,
  application_id  int not null references applications(id) on delete cascade,
  from_status     text,
  to_status       text not null,
  actor_type      actor_type not null,
  actor_name      text not null,          -- user id, nome da automação, script...
  note            text,                   -- anotação legível para o usuário
  metadata        jsonb,                  -- dados técnicos da automação
  created_at      timestamptz not null default now(),
  due_date        date,                   -- RF18: data da etapa (prazo de teste, dia da entrevista)
  due_time        time(0),                -- RF18: horário opcional, hora local de America/Sao_Paulo
  constraint events_due_time_needs_date check (due_time is null or due_date is not null)
);

create index on events (application_id, created_at desc);
```

- **`due_date` / `due_time` (RF18):** a data da etapa que a mudança de status começa. O "prazo exibido" na lista é calculado na consulta a partir do evento mais recente, nunca gravado em `applications`. Editar essa data não cria evento nem muda `last_event_at`.

- **`note`:** texto para humanos ("Entrevista marcada pra 05/12 com o gestor").
- **`metadata`:** dados para máquinas (ID de mensagem para idempotência, modelo usado etc.).

### `llm_settings`

```sql
create table llm_settings (
  user_id        text primary key references "user"(id),
  provider       text not null,           -- 'gemini' (openai e anthropic depois)
  model          text not null,
  api_key_enc    bytea not null,          -- iv + auth tag + ciphertext (AES-256-GCM)
  api_key_last4  text not null,
  updated_at     timestamptz not null default now()
);
```

### `todos`

```sql
create table todos (
  id          serial primary key,
  user_id     text not null references "user"(id) on delete cascade,
  title       text not null,           -- 1–200 caracteres
  done        boolean not null default false,
  created_at  timestamptz not null default now(),
  hidden_at   timestamptz,             -- "Limpar concluídas": não aparece mais na lista
  done_at     timestamptz              -- RF16: quando foi marcada (null se pendente); conta no gráfico
);

create index on todos (user_id);
```

### `mcp_keys`

```sql
create table mcp_keys (
  id            serial primary key,
  user_id       text not null references "user"(id) on delete cascade,
  name          text not null,           -- 1–100 caracteres; vira o actor_name das vagas salvas
  key_hash      text not null unique,    -- SHA-256 da chave; a chave em si nunca é guardada
  last4         text not null,           -- para reconhecer a chave na lista
  last_used_at  timestamptz,
  created_at    timestamptz not null default now()
);
```

- A chave é aleatória (32 bytes, com prefixo `shiori_` para ser reconhecível), mostrada uma vez e procurada pelo hash. Revogar apaga a linha.
- "Salva por IA" não tem coluna: é derivado do evento inicial da vaga (`from_status is null` e `actor_type = 'mcp'`).

### `contacts`

```sql
create table contacts (
  id              serial primary key,
  application_id  int not null references applications(id) on delete cascade,
  name            text,
  role            text,
  email           text,
  linkedin_url    text,                -- só https://linkedin.com ou um subdomínio (www., br....)
  notes           text,
  created_at      timestamptz not null default now()
);

create index on contacts (application_id);
```

- "Pelo menos nome, email ou LinkedIn" é validado no service, não no banco: no `POST` sobre o corpo, no `PATCH` sobre a linha salva já mesclada com o patch.

### `resume_reviews`

```sql
create table resume_reviews (
  id              serial primary key,
  application_id  int not null references applications(id) on delete cascade,
  resume_text     text not null,       -- texto extraído do PDF (até 20k caracteres)
  verdict         text not null,       -- 'pass' | 'maybe' | 'fail' (copiado de result)
  score           smallint not null,   -- 0–10 (copiado de result)
  result          jsonb not null,      -- ResumeReview validado pelo Zod
  model           text not null,       -- modelo que gerou
  created_at      timestamptz not null default now()
);

create index on resume_reviews (application_id, created_at desc);
```

- `verdict` e `score` são copiados para colunas para o card ler sem abrir o `result`.

### `experiments`, `variants`, `application_variants`

```sql
create table experiments (
  id          serial primary key,
  user_id     text not null references "user"(id) on delete cascade,
  name        text not null,
  hypothesis  text,
  stage       text,                     -- 'applied' | 'in_process' | 'interview' | null
  status      text not null default 'active',  -- 'active' | 'closed'
  created_at  timestamptz not null default now()
);

create table variants (
  id             serial primary key,
  experiment_id  int not null references experiments(id) on delete cascade,
  name           text not null,
  description    text,
  unique (id, experiment_id),
  unique (experiment_id, name)
);

create table application_variants (
  application_id  int not null references applications(id) on delete cascade,
  experiment_id   int not null references experiments(id) on delete cascade,
  variant_id      int not null,
  assigned_at     timestamptz not null default now(),
  primary key (application_id, experiment_id),
  foreign key (variant_id, experiment_id) references variants(id, experiment_id) on delete cascade
);
```

- A FK composta impede atribuir a variante de outro experimento. A PK garante uma variante por experimento por vaga.
- Nenhum resultado é guardado: o funil sai dos `events` das vagas atribuídas na consulta.

---

## 6. API

Todos os endpoints exigem sessão (guard global do Better Auth), exceto `/auth/*`. Do ponto de vista do browser, todos ficam sob `/api/*` no domínio do Next.

| Método | Rota | Descrição |
|---|---|---|
| `*` | `/auth/*` | Rotas do Better Auth |
| `POST` | `/extract` | `{ url, text? }` → `{ data: JobData, source, externalId, text }`. A URL é sempre obrigatória; com `text`, o fetch é pulado. **Não salva** |
| `POST` | `/applications` | Salva a candidatura revisada; cria o evento inicial. Aceita `contacts: [{ name, role, email, linkedinUrl, notes }]`, salvos na mesma transação |
| `GET` | `/applications` | Query: `status` (separados por vírgula), `hideStale` (`1`: esconde stale e expired), `deadlineWithin` (dias, 1–365; filtra pelo prazo exibido do RF18: `deadline` nas `saved`, `due_date` do evento mais recente nas ativas), `q` (busca, até 200 caracteres; só as 10 primeiras palavras contam; cada palavra casa como trecho, sem diferenciar maiúsculas, com empresa, cargo, local, notas ou um item da stack). → `{ applications: [{ id, company, title, status, deadline, step, remote, url, lastEventAt, stale, expired, savedByAi }] }`, na ordenação padrão do RF05 (`savedByAi`: vaga salva pelo MCP, RF17; `step: { date, time } \| null`: data do evento mais recente, só em `applied`/`in_process`/`interview`/`offer`, RF18). Query inválida: `400 { reason: 'invalid_body' }` |
| `GET` | `/activity` | `{ from, to, days: [{ date, count }] }`: mudanças de status (`from_status is not null`) mais tarefas concluídas (`done_at`, RF16) por dia (`YYYY-MM-DD` em `America/Sao_Paulo`) das 52 semanas até hoje (`from` é um domingo, `to` é hoje), só os dias com `count > 0`. Agregado no SQL (`union all` + `group by`) sobre `events` das candidaturas do usuário e `todos` (as escondidas também) |
| `GET` | `/activity/:date` | `{ events: [{ id, createdAt, fromStatus, toStatus, application: { id, company, title } }], todos: [{ id, title, doneAt }] }`: as mudanças de status e as tarefas concluídas (RF16) do dia, cada lista da mais recente à mais antiga (o front mistura por hora). `:date` inválido: `400 { reason: 'invalid_body' }`; um dia sem eventos dá lista vazia |
| `GET` | `/applications/:id` | `{ application, events }`: detalhes, `rawText` (o texto salvo da vaga), `stale`/`expired` e a timeline, do evento mais recente ao mais antigo (sem `metadata`), `contacts` (por `created_at`) e `latestReview: { id, verdict, score, createdAt } \| null` e `experiments` (os ativos mais os encerrados em que a vaga está, cada um com `variants` e o `variantId` atribuído ou `null`). Carregado ao expandir a linha |
| `DELETE` | `/applications/:id` | `204` (RF15); leva eventos e atribuições (`on delete cascade`; contatos e avaliações, do RF12/RF13, precisam ter a FK com `on delete cascade`) |
| `PATCH` | `/applications/:id` | `{ deadline: 'YYYY-MM-DD' \| null }` → `{ application: { id, deadline } }` (RF18). Schema `strict`: outro campo → `400 invalid_body`. Não muda status nem `last_event_at`. Editar os outros campos (empresa, cargo, notas...) ainda não existe |
| `POST` | `/applications/:id/transitions` | `{ to, note?, assignments?, dueDate?, dueTime? }` (nota até 10000 caracteres; `assignments: [{ experimentId, variantId }]`, até 20; `dueDate` `YYYY-MM-DD` e `dueTime` `HH:MM`, que exige `dueDate`, RF18) → `201 { event }`, via `transition()`, que grava as atribuições na mesma transação. Os eventos (aqui e no `GET /:id`) trazem `dueDate` e `dueTime` |
| `PATCH` | `/applications/:id/events/:eventId` | `{ dueDate: 'YYYY-MM-DD' \| null, dueTime?: 'HH:MM' \| null }` → `{ event }` (RF18). `dueDate: null` limpa os dois; sem `dueTime`, grava sem horário. Só eventos com `from_status`. Não cria evento e não muda status nem `last_event_at`. `404 application_not_found` / `404 event_not_found` (inexistente, de outra candidatura ou o inicial) / `400 invalid_body` |
| `POST` | `/applications/:id/contacts` | `{ name?, role?, email?, linkedinUrl?, notes? }` → `201 { contact }` |
| `PATCH` | `/contacts/:id` | Mesmos campos, parciais → `{ contact }` |
| `DELETE` | `/contacts/:id` | `204` |
| `POST` | `/applications/:id/resume-reviews` | `multipart/form-data` com `file` (PDF) → `201 { review: { id, verdict, score, createdAt } }`. Síncrono |
| `GET` | `/resume-reviews/:id` | `{ review: { id, verdict, score, result, resumeText, model, createdAt } }` |
| `GET` | `/todos` | `{ todos: [{ id, title, done, createdAt }] }`: só as não escondidas; pendentes, depois as feitas, cada grupo por `created_at` |
| `POST` | `/todos` | `{ title }` → `201 { todo }` |
| `PATCH` | `/todos/:id` | `{ done }` → `{ todo }` |
| `DELETE` | `/todos/:id` | `204`. Uma tarefa feita é escondida (`hidden_at`), não apagada (RF16) |
| `POST` | `/todos/hide-done` | Esconde as feitas (preenche `hidden_at`, não apaga) → `204` |
| `GET` | `/experiments` | `{ experiments: [{ id, name, hypothesis, stage, status, createdAt, variants: [{ id, name, description, count }] }] }`, ativos primeiro e os mais recentes primeiro |
| `POST` | `/experiments` | `{ name, hypothesis?, stage, variants: [{ name, description? }] }` (2–6 variantes, nomes únicos) → `201 { experiment }` |
| `PATCH` | `/experiments/:id` | `{ name?, hypothesis?, status? }` → `{ experiment }`. Etapa e variantes não mudam |
| `DELETE` | `/experiments/:id` | `204`; leva as variantes e as atribuições |
| `GET` | `/experiments/:id/results` | `{ experiment, variants: [{ id, name, description, applications: [{ id, company, title, status, stale, reachedStage }] }] }`. `reachedStage` é a etapa mais alta entre os `to_status` dos eventos (`saved < applied < in_process < interview < offer`); o funil é agregado no front |
| `PUT` | `/applications/:id/experiments/:experimentId` | `{ variantId }` → `{ assignment }` |
| `DELETE` | `/applications/:id/experiments/:experimentId` | `204` (idempotente) |
| `GET` | `/settings/llm` | `{ settings: { provider, model, apiKeyLast4, updatedAt } \| null }` (nunca a chave) |
| `PUT` | `/settings/llm` | `{ provider, model, apiKey? }`; valida a chave antes de salvar. Sem `apiKey`, só troca o modelo (mesmo provider) |
| `GET` | `/settings/llm/models` | `{ providers: [{ provider, models }] }`, lista fixa |
| `GET` | `/settings/mcp-keys` | `{ serverUrl, keys: [{ id, name, last4, lastUsedAt, createdAt }] }` (nunca a chave nem o hash; `serverUrl` = `PUBLIC_WEB_URL` + `/api/mcp`), as mais recentes primeiro |
| `POST` | `/settings/mcp-keys` | `{ name }` (1–100 caracteres) → `201 { key: { id, name, last4, lastUsedAt, createdAt }, secret }`: `secret` é a única vez que a chave aparece |
| `DELETE` | `/settings/mcp-keys/:id` | `204`; revoga na hora |
| `POST` | `/mcp` | Servidor MCP (RF17), Streamable HTTP sem estado e com resposta JSON. **Fora do guard de sessão**: exige `Authorization: Bearer <chave>`; sem chave ou com chave inválida, `401 { reason: 'invalid_mcp_key' }`. Tools `list_saved_jobs` e `save_job` |
| `GET` / `DELETE` | `/mcp` | Também fora do guard de sessão: `405 Method Not Allowed` com `Allow: POST` (sem stream SSE nem sessão). Se passassem pelo guard, o `401` faria o cliente procurar OAuth em `/.well-known/*` e falhar |

O `list_saved_jobs` reaproveita o `GET /applications` com `status=saved` e `hideStale=1`. O `save_job` usa o mesmo schema e o mesmo `create()` do `POST /applications`, com o ator `{ type: 'mcp', name: <nome da chave> }`; uma vaga duplicada volta como resultado normal (`{ duplicate: true, applicationId }`), não como erro do tool. Os erros do tool vêm com `isError` e `{ reason }`: `invalid_body` (com `issues`), `invalid_url` ou `internal_error`; entrada fora do schema do tool (ex.: enum inválido) é recusada pelo SDK, também com `isError`. A lista do `GET /applications` ganha o campo `savedByAi`. Erros das chaves: `400 { reason: 'invalid_body' }`, `404 { reason: 'mcp_key_not_found' }` (não existe ou é de outro usuário). Detalhes em [`mcp-server.md`](mcp-server.md).

Erros de `GET /applications/:id`, `DELETE /applications/:id` e `POST /applications/:id/transitions` (o `422` só nas transições): `400 { reason: 'invalid_body' }` (corpo ou `:id` inválido), `404 { reason: 'application_not_found' }` (não existe ou é de outro usuário), `422 { reason: 'invalid_transition' }` (fora do `TRANSITIONS`, status mudou no meio ou decisão manual protegida).

`contacts` e `resume_reviews` não têm `user_id`: as rotas por id (`/contacts/:id`, `/resume-reviews/:id`) filtram pela candidatura dona (`application.user_id` = usuário da sessão), e o que é de outro usuário dá 404 como se não existisse. `todos` filtra pelo próprio `user_id`.

Erros dos contatos, tarefas e avaliações: `400 { reason: 'invalid_body' }`, `404 { reason: 'application_not_found' | 'contact_not_found' | 'todo_not_found' | 'review_not_found' }` (não existe ou é de outro usuário).

Erros do `POST /applications/:id/resume-reviews`:

| Status | Quando | Ação no front |
|---|---|---|
| `400 { reason: 'invalid_body' }` | Sem arquivo ou `:id` inválido | Mostrar erro |
| `404 { reason: 'application_not_found' }` | Não existe ou é de outro usuário | Mostrar erro |
| `413 { reason: 'file_too_large' }` / `413 { code: 'PAYLOAD_TOO_LARGE' }` | Arquivo acima de 1.000.000 bytes (api) / corpo acima de 1 MiB (BFF, não deveria acontecer com a checagem do client) | "O PDF precisa ter até 1 MB" |
| `422 { reason: 'resume_unreadable' }` | Não é PDF, PDF corrompido ou com menos de ~200 caracteres de texto (escaneado) | "Não consegui ler o texto do PDF" |
| `422 { reason: 'review_failed' }` | Zod falhou após o retry | Mostrar "tente de novo" |
| `412` / `422` / `502` | Os mesmos `llm_not_configured`, `invalid_api_key`, `llm_config_invalid`, `llm_unavailable` do `/extract` | Os mesmos do `/extract` |

Erros dos experimentos: `400 { reason: 'invalid_body' }`, `404 { reason: 'experiment_not_found' | 'application_not_found' }` (não existe ou é de outro usuário), `422 { reason: 'invalid_assignment' }` (variante de outro experimento ou, numa transição, experimento encerrado ou de outra etapa; a transição inteira é desfeita).

Erros do `PUT /settings/llm`: `400 { reason: 'invalid_body' }`, `400 { reason: 'api_key_required' }` (sem chave salva para o provider), `422 { reason: 'invalid_api_key' }` (provider recusou a chave), `502 { reason: 'provider_unavailable' }` (não deu para validar).

### Respostas de erro do `/extract`

| Status | Quando | Ação no front |
|---|---|---|
| `409 { reason: 'duplicate', applicationId }` | Vaga já salva | Avisar e mostrar link para a candidatura existente |
| `422 { reason: 'blocked' }` | 401/403/429/999, desafio anti-bot, authwall | Abrir textarea para colar o texto |
| `422 { reason: 'empty' }` | Texto útil < ~300 caracteres (página em JS) | Abrir textarea para colar o texto |
| `422 { reason: 'not_found' }` | 404/410 | Abrir textarea ("pode ter sido removida") |
| `422 { reason: 'unreachable' }` | DNS, timeout, 5xx, não-HTML, > 3 MB, redirects demais | Abrir textarea para colar o texto |
| `422 { reason: 'extraction_failed', text }` | Zod falhou após os retries; `text` é o texto da vaga, salvo junto no preenchimento manual | Abrir formulário vazio para preencher manualmente |
| `422 { reason: 'invalid_api_key' }` | O provider recusou a chave salva | Avisar e mostrar link para as configurações |
| `422 { reason: 'llm_config_invalid' }` | O provider recusou o modelo ou o projeto (404, `FAILED_PRECONDITION`) | Avisar e mostrar link para as configurações |
| `502 { reason: 'llm_unavailable' }` | 429/5xx/timeout do provider | Mostrar "tente de novo" |
| `400 { reason: 'invalid_url' }` | URL inválida, bloqueada pela proteção de SSRF, ou link do LinkedIn sem id de vaga | Mostrar erro |
| `412 { reason: 'llm_not_configured' }` | LLM não configurada (ou chave ilegível) | Avisar e mostrar link para as configurações |

O `POST /applications` também responde `409 { reason: 'duplicate', applicationId }` quando perde uma corrida com outro salvamento da mesma vaga.

---

## 7. Importação de vagas

> **Regra:** a extração é **sempre** feita pela LLM, por um caminho único, independentemente da fonte. Os fetchers só decidem **qual texto** vai para a LLM: dados estruturados da fonte (API da Gupy, JSON-LD, critérios do LinkedIn) nunca são salvos diretamente, apenas entram como contexto no prompt. Motivo: nenhuma fonte traz todos os campos do schema (stack e senioridade normalizada sempre dependem da descrição), então a LLM seria chamada de qualquer forma.

### Fluxo

```
POST /extract { url, text? }
  1. Validar o body (Zod); URL http(s)
  2. extractor = llmFactory.forUser(userId)  → 412 antes de gastar um fetch
  3. resolver.resolve(url) → fetcher da fonte
  4. externalId = fetcher.externalId(url)    → sem rede
  5. Dedup por (user_id, source, externalId) → 409 se existir
  6. text = fetcher.fetch(url)               → safeFetch (SSRF, timeout, limite); texto para a LLM
  7. data = extractor.extract(text)          → Zod + retries
  8. return { data, source, externalId, text }

POST /applications { ...dados revisados, url, notes?, rawText? }
  9. source/externalId recalculados pela url (o que o front mandar é ignorado)
 10. Numa transação: insert com o default 'saved' + evento inicial via insertEvent() (actor_type 'user')
```

Com `text`, só o passo 6 é pulado: `source`/`externalId` continuam vindo do resolver pela URL, que é sempre obrigatória. Assim, uma vaga do LinkedIn importada por texto e depois pelo link não vira duplicata. O texto enviado à LLM é salvo em `applications.raw.text`.

A criação não passa pela `transition()`: o default `saved` não é uma mudança de status e o evento inicial não tem `from`. A `transition()` (RF07) reusa o mesmo `insertEvent()`.

### Fetchers

Um fetcher **por arquivo**, todos no módulo `job-sources/`. Os fetchers só devolvem **texto**: a extração é sempre um caminho único.

```
api/src/job-sources/
  job-source.port.ts
  fetchers/
    linkedin.fetcher.ts
    generic.fetcher.ts      # fallback, aceita qualquer URL (último da lista)
    gupy.fetcher.ts         # quando o primeiro link da Gupy aparecer
  job-source.resolver.ts
  job-sources.module.ts
```

```ts
export interface JobSourceFetcher {
  source: string;
  canHandle(url: URL): boolean;
  externalId(url: URL): string;
  fetch(url: URL): Promise<string>;   // texto para a LLM
}

@Injectable()
export class JobSourceResolver {
  constructor(@Inject(JOB_FETCHERS) private fetchers: JobSourceFetcher[]) {}

  resolve(url: URL): JobSourceFetcher {
    return this.fetchers.find(f => f.canHandle(url))!;
  }
}
```

Registrados como array via token (`JOB_FETCHERS`), com o `GenericFetcher` por último. Para adicionar uma fonte nova, basta criar um arquivo e registrar no array.

#### LinkedIn

- `canHandle`: hostname `linkedin.com` ou terminado em `.linkedin.com`.
- `externalId` sem id (perfil, empresa, feed) → `400 invalid_url`: não há o que importar, e o generic só bateria no authwall.
- `externalId`: `job_id` de `/jobs/view/{id}` ou do parâmetro `?currentJobId={id}`.
- `fetch`: `GET https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{id}` (endpoint público, sem login).
  - Status diferente de 200, authwall ou HTML sem título → erro `blocked`.
  - `cheerio`: extrai o topo (título, empresa, local), a lista de critérios (senioridade, tipo de contrato) e a descrição.
- **Limitações:** endpoint não documentado, que pode mudar sem aviso; pode bloquear IPs de datacenter; os ToS proíbem acesso automatizado. Uso aceitável aqui por ser pessoal, um link por vez e acionado manualmente. **Nunca usar para crawling em massa.**

#### Glassdoor

- `canHandle`: os domínios do próprio Glassdoor (`.com`, `.com.br`, `.co.uk`, `.de`…, lista fixa) ou subdomínio deles; um domínio parecido (`glassdoor.ws`) cai no generic.
- `externalId`: parâmetro `jl` ou `jobListingId` (só dígitos). Sem ele (busca sem `jl`, página de empresa), a URL normalizada, como no generic; o bookmarklet não manda essas URLs. Os links do Glassdoor trazem parâmetros de rastreio novos a cada clique (`guid`, `jrtk`, `uido`, `pos`…), então a URL normalizada não serviria para dedup.
- `fetch`: o mesmo do generic. Na prática o Cloudflare responde `403` com `cf-mitigated: challenge` → `blocked`, e o texto vem do botão "Enviar ao Shiori" ou de colar. **Não contornar o desafio** (headless "stealth", falsificar TLS, resolver captcha).

#### Gupy (quando necessário)

- `externalId`: ID da vaga extraído da URL.
- `fetch`: API pública do portal (JSON, sem autenticação); converte os campos estruturados + descrição em texto de entrada para a LLM.

#### Generic

1. `safeFetch` (`common/safe-fetch.ts`): IP checado na conexão (rebinding), redirects manuais revalidados (máx. 5), timeout de 10 s, limite de 3 MB, `content-type` HTML, charset detectado. 401/403/429/999 ou desafio anti-bot → `blocked`; 404/410 → `not_found`; outros erros → `unreachable`.
2. **JSON-LD primeiro:** procurar `<script type="application/ld+json">` com `@type: JobPosting`. Se achar, usar os campos dele (`title`, `hiringOrganization.name`, `jobLocation`, `employmentType`, `validThrough`, `description`) para montar o texto de entrada da LLM, no formato "Dados da fonte + Descrição". O JSON-LD só melhora a entrada; não substitui a LLM.
3. **Sem JSON-LD (ou com descrição < 300 caracteres), limpar o HTML só com `cheerio`**: remover `script, style, nav, header, footer, aside, button, dialog`, elementos ocultos e roles de navegação e busca (não `form`: páginas ASP.NET WebForms envolvem o corpo inteiro num), remover também `select`, `textarea` e `input`, pegar o texto do `main`/`article` com mais texto, se tiver pelo menos 300 caracteres, senão do `body`, quebrar linha nos blocos e descartar linhas repetidas. Readability/jsdom foram testados em páginas reais e descartados: perderam cargo, empresa, modelo e contrato (justamente os campos que importam), deram `null` em SPA e são de 10 a 20× mais lentos.
4. **Truncar** em 20 mil caracteres.
5. **Menos de 300 caracteres úteis** → erro `empty`: provavelmente a página renderiza via JS. Sem navegador headless no MVP (executaria JS arbitrário no `api`, contornaria a proteção de SSRF e conflita com `cap_drop: [ALL]`); se um site específico exigir texto manual com frequência, criar um fetcher dedicado que chame a API JSON dele.

### Formato do texto enviado à LLM

Campos estruturados da fonte (quando houver) + descrição:

```
Dados da fonte:
- título: Estágio em Desenvolvimento de Software
- empresa: PRIO
- cidade: Rio de Janeiro
- modelo: hybrid
- tipo: internship

Descrição:
Buscamos estudante de Computação... Node.js, TypeScript, PostgreSQL...
```

A LLM copia o que já veio pronto, normaliza o necessário ("Analista Jr. II" → `junior`, "Híbrido" → `hybrid`) e extrai da descrição o que falta (stack, senioridade).

---

## 8. Extração com LLM

### Contrato

```ts
// extraction/job-data.schema.ts (duplicado no front)
export const JobData = z.object({
  company: z.string(),
  title: z.string(),
  seniority: z.enum(['intern', 'junior', 'mid', 'senior']).nullable(),
  contract: z.enum(['clt', 'pj', 'internship', 'temporary', 'other']).nullable(),
  location: z.string().nullable(),
  remote: z.enum(['remote', 'hybrid', 'onsite']).nullable(),
  stack: z.array(z.string()),
  deadline: z.string().date().nullable(),
  notes: z.string().nullable(), // resumo em português do que os outros campos não cobrem (salário, benefícios, requisitos, processo); preenche as notas do formulário
  contacts: z.array(z.object({
    name: z.string().nullable(),
    role: z.string().nullable(),
    email: z.string().nullable(),       // email inválido vira null depois do parse
    linkedinUrl: z.string().nullable(), // URL que não é do LinkedIn vira null depois do parse
  })), // depois do parse: sem nome, email nem LinkedIn são descartados; cortado em 5
});
export type JobData = z.infer<typeof JobData>;
```

- **`contacts`:** no prompt, só contatos de pessoas ou endereços de recrutamento citados explicitamente na vaga; nunca inventar; array vazio se não houver. A regra de não pôr emails e URLs nas `notes` continua.
- Um email ou URL inválido não derruba a extração: é limpo depois do parse, e o humano revisa no formulário.

### Padrão: Ports and Adapters

- **Port:** `LlmAdapter`, com um único método genérico. O adapter continua "burro": recebe instruções, entrada e JSON schema, chama o provider e devolve o JSON cru. Não sabe nada de vagas nem de currículos.
- **Adapters:** um arquivo por provider, recebendo `{ model, apiKey }` no construtor. Trocar ou adicionar um provider continua sendo escrever um arquivo, e as duas funcionalidades (extração e avaliação de currículo) passam a usá-lo.
- **`generateValidated(adapter, zodSchema, req, { maxRetries })`:** o loop de validação Zod com retries, usado pelos dois casos.
- **Cada caso** (extração e avaliação) tem seu prompt e seu schema Zod, no seu módulo, e chama `generateValidated`.
- **`LlmAdapterFactory.forUser(userId)`:** monta o adapter **em tempo de execução** a partir das configurações do usuário e devolve também o nome do modelo (gravado em `resume_reviews.model`).

```
api/src/llm/
  llm-adapter.port.ts
  adapters/
    gemini.adapter.ts      # openai/anthropic depois
  generate-validated.ts
  llm-adapter.factory.ts
  llm.module.ts

api/src/extraction/
  job-data.schema.ts
  prompt.ts
  extraction.service.ts    # chama generateValidated(adapter, JobData, ...)
  ...
```

```ts
export interface LlmAdapter {
  generateJson(req: {
    system: string;
    input: string;
    jsonSchema: object;   // gerado do schema Zod (z.toJSONSchema); cada adapter adapta ao subconjunto do seu provider (o Gemini remove `$schema` e `pattern`)
    feedback?: string;    // erros do Zod da tentativa anterior
    signal: AbortSignal;  // prazo desta chamada
  }): Promise<unknown>;
}

export async function generateValidated<T>(
  adapter: LlmAdapter,
  schema: z.ZodType<T>,
  req: { system: string; input: string },
  // callTimeoutMs: prazo de cada chamada; budgetMs (opcional): prazo total, tentativas incluídas.
  // Cada chamada recebe o menor dos dois (o que resta do total).
  opts: { maxRetries: number; callTimeoutMs: number; budgetMs?: number },
): Promise<T> {
  let feedback: string | undefined;
  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    const raw = await adapter.generateJson({ ...req, jsonSchema: z.toJSONSchema(schema), feedback, signal: callSignal(opts) });
    const result = schema.safeParse(raw);
    if (result.success) return result.data;
    feedback = result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('\n');
  }
  throw new LlmOutputInvalidError(feedback); // cada caso mapeia para o seu erro (extraction_failed, review_failed)
}

// Record: um provider novo não compila sem adapter.
const ADAPTERS: Record<Provider, new (cfg: LlmConfig) => LlmAdapter> = {
  gemini: GeminiAdapter,
};
```

### Decisões

- **Sem temperatura fixa em 0.** A consistência vem do contrato: Zod na saída + enums fechados + structured output (JSON schema).
- **Até 2 retries** na extração (1 na avaliação de currículo), mandando os erros do Zod como feedback no prompt da próxima tentativa.
- **A interface garante o mesmo contrato, não a mesma saída.** Modelos diferentes podem extrair valores ligeiramente diferentes; o formulário de revisão absorve isso.
- **Opcional:** usar o Vercel AI SDK (`generateObject` com schema Zod) *dentro* de um adapter, mantendo a interface própria por cima.
- **Sem fila:** a extração e a avaliação são síncronas, com loading state no front.

### Configuração de LLM por usuário

- Provider e modelo escolhidos na UI; a lista de modelos é **fixa no código** (2–3 por provider, em `llm-settings/llm-models.ts`).
- **Provider atual: Gemini** (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`). OpenAI e Anthropic entram depois; o mock fica fora por enquanto.
- **API key criptografada** com AES-256-GCM (`crypto` nativo do Node). A chave mestra fica **apenas no env do `api`** (`LLM_KEY_ENCRYPTION_KEY`, 32 bytes em base64). IV + auth tag são salvos junto com o ciphertext. Trocar a chave mestra torna as chaves salvas ilegíveis.
- A chave **nunca volta para o front**; a UI mostra só o `last4`.
- **Validação ao salvar:** uma chamada barata ao provider (listar modelos; no Gemini, `GET /v1beta/models` com `x-goog-api-key`). Chave recusada (no Gemini, 400 `API_KEY_INVALID`; 401/403 também) retorna erro na hora. Só a chave é validada, não o modelo.
- Nunca logar a chave nem o objeto de configuração inteiro.
- Recomendado: configurar um limite de gasto na chave, no painel do provider.

### Avaliação de currículo

- **Texto do PDF** extraído no `api` com `unpdf` (pdf.js, sem dependência nativa), com o arquivo só em memória. O PDF nunca vai para a LLM, então os adapters não precisam saber mandar arquivo. O texto é cortado em 20k caracteres. O upload passa por `multipart/form-data` (`FileInterceptor` com memória), e o arquivo precisa começar com `%PDF-`. O limite do arquivo é 1 MB decimal (1.000.000 bytes), igual no client e no `api`: fica abaixo do teto de 1 MiB (1.048.576 bytes) do corpo no BFF, o que deixa folga para o overhead do multipart.
- **Prompt:** baseado no prompt de triagem do autor. A LLM faz o papel de tech recruiter sênior e duro, sem elogios genéricos, e só conta como evidência o que está escrito, com citação literal. Requisito obrigatório sem evidência conta como ausente. A avaliação é a de uma primeira leitura de 30 segundos, sem inventar nada sobre a vaga ou a empresa. Segue o processo de 5 passos (requisitos classificados, evidências, red flags, keywords faltando, pontos fortes) e responde em português do Brasil. O texto do prompt no código fica em inglês, como o da extração, e as respostas em pt-BR.
- **Entrada:** a vaga (campos salvos + `raw.text`) e o currículo vão em `<job_posting>` e `<resume>`, tratados como dados e nunca como instruções, com o mesmo saneamento de delimitadores da extração.
- **Contrato:**

```ts
// resume-review/resume-review.schema.ts (o tipo é espelhado no front para o modal)
export const ResumeReview = z.object({
  verdict: z.enum(['pass', 'maybe', 'fail']),
  verdictSummary: z.string(),
  score: z.number().int().min(0).max(10),
  scoreJustification: z.string(),
  requirements: z.array(z.object({
    requirement: z.string(),
    kind: z.enum(['required', 'desired', 'implicit']),
    evidence: z.string().nullable(),   // citação literal do currículo
    strength: z.enum(['strong', 'weak', 'absent']),
  })),
  redFlags: z.array(z.string()),       // do mais grave ao menos grave
  missingKeywords: z.array(z.string()),
  strengths: z.array(z.string()),      // cortado em 3 depois do parse
  rewrites: z.array(z.object({ before: z.string(), after: z.string() })), // cortado em 5 depois do parse
  interviewQuestions: z.array(z.string()),
});
```

- **Tempo:** a resposta é bem maior que a da extração. A avaliação usa `budgetMs: 80_000` (abaixo dos 90 s do BFF), `callTimeoutMs: 80_000` e `maxRetries: 1`: cada chamada recebe o que resta do prazo. A extração de vaga continua como hoje, com `callTimeoutMs: 25_000` e `maxRetries: 2`, sem orçamento total.
- Limites de tamanho das listas (3 pontos fortes, 5 reescritas) são aplicados cortando depois do parse, não no Zod: um item a mais não deve custar um retry de uma resposta longa.
- `verdict` e `score` são copiados do resultado validado para as colunas da tabela.

---

## 9. Status e histórico

### Status

| Status | Significado |
|---|---|
| `saved` | Vaga salva, ainda não aplicada |
| `applied` | Candidatura enviada |
| `in_process` | Em alguma etapa do processo seletivo |
| `interview` | Entrevista marcada ou realizada |
| `offer` | Proposta recebida |
| `rejected` | Reprovado ou processo encerrado |

Sinalizações **derivadas** (não são status, são calculadas na consulta): `stale` e `expired` (ver [RF08](#rf08--candidaturas-paradas)).

### Transições permitidas

```ts
const TRANSITIONS: Record<Status, Status[]> = {
  saved:      ['applied', 'rejected'],
  applied:    ['in_process', 'interview', 'offer', 'rejected'],
  in_process: ['interview', 'offer', 'rejected'],
  interview:  ['in_process', 'interview', 'offer', 'rejected'],
  offer:      ['rejected'],
  rejected:   ['in_process'],   // empresa retomou o contato
};
```

### `transition()`

**Única** porta de entrada para mudar status. Tanto a UI quanto automações futuras passam por ela.

```ts
type Actor = { type: ActorType; name: string };

transition(
  appId: number,
  to: Status,
  actor: Actor,
  opts?: { note?: string; metadata?: object; dueDate?: string; dueTime?: string },
): Promise<Event>
```

`dueDate`/`dueTime` (RF18) vão para o evento inserido. Editar depois a data de uma etapa (`PATCH /applications/:id/events/:eventId`) **não** é uma transição: muda só `due_date`/`due_time` do evento, sem criar evento nem escrever `status` ou `last_event_at`.

Responsabilidades (numa transação):
1. Validar a transição contra `TRANSITIONS`.
2. **Proteger decisões manuais:** um ator que não seja `user` não pode tirar uma candidatura de `rejected` ou `offer` se esse status foi definido pelo usuário. Essa mudança exige confirmação humana.
3. Atualizar `applications.status` e `last_event_at` (e `applied_at`, ao entrar em `applied`).
4. Inserir o registro em `events` com ator, nota e metadata, com o mesmo instante gravado em `last_event_at`.

Concorrência: o `update` é condicionado ao status lido (`where status = from`). Se outra transição chegou antes, nada é atualizado e a chamada responde `invalid_transition`.

### Atores

| `actor_type` | Exemplo de `actor_name` | Uso |
|---|---|---|
| `user` | id do usuário | Mudanças pela UI (único ator que muda status no MVP) |
| `llm` | nome da automação | Classificadores futuros |
| `mcp` | nome da chave MCP | Vagas salvas pelo servidor MCP (RF17) |
| `script` | nome do script | Scripts pontuais |
| `job` | nome do job agendado | Rotinas agendadas |

### Cálculo de `stale` / `expired`

```ts
const STALE_AFTER_DAYS: Partial<Record<Status, number>> = {
  applied: 30,
  in_process: 21,
  interview: 14,
};
```

O mapa e as regras ficam em `applications/stale.ts`, que gera tanto o `where` do Prisma (para o filtro `hideStale`) quanto os flags `stale: boolean` e `expired: boolean` de cada linha, calculados em JS. Assim o filtro e o badge não divergem.
- `stale` = `last_event_at < now() - limite[status]`
- `expired` = `status = 'saved' and deadline < hoje`, com "hoje" em `America/Sao_Paulo`

---

## 10. Frontend

Visual: [design system](design-system.md) (tokens, componentes e mocks das telas em [`design/shiori-design-system.pdf`](design/shiori-design-system.pdf)). Onde o mock diverge do comportamento descrito aqui, vale este PRD.

### Telas

| Rota | Conteúdo |
|---|---|
| `/login` | Login com email e senha |
| `/signup` | Cadastro (só emails da allowlist) |
| `/` | Gráfico de atividade + lista de tarefas + lista de candidaturas + botão "Importar vaga" |
| `/import` | Input de link → formulário de revisão → salvar |
| `/settings` | Troca de senha; provider, modelo e API key da LLM; chaves do MCP (RF17: endereço do servidor, criar, listar e revogar) |
| `/experiments` | Lista de experimentos (etapa, status, vagas por variante) + "Novo experimento" |
| `/experiments/:id` | Resultados por variante (RF14), encerrar/reabrir e excluir |

### Lista de candidaturas

- **TanStack Table** + **shadcn/ui**.
- Colunas: empresa, cargo, status (badge colorido), prazo, modelo de trabalho, última atualização. A coluna "Prazo" mostra o prazo exibido do RF18 (o da vaga nas `saved`, a data e o horário da etapa atual nas ativas, nada nas `rejected`), com destaque de "em breve" em qualquer status. Badges extras para `stale` ("sem resposta") e `expired`. Vagas salvas pelo MCP (RF17) têm um ícone de robô depois da empresa ("Salva via IA").
- **Linha expansível** (`getRowCanExpand` + `<tr>` extra com `colSpan`), com layout livre:
  - Esquerda: detalhes (stack, contrato, local, link da vaga, notas), o texto da vaga recolhível e a ação de mudar status: select só com as transições válidas, anotação opcional, data e horário da etapa opcionais (RF18) e "Salvar" (não há desfazer). O "Prazo da vaga" aparece sempre nos detalhes, editável por um lápis.
  - Direita: timeline vertical do histórico.
  - **Contatos** (nos detalhes): cada um com nome, cargo, email (`mailto:`) e LinkedIn (nova aba, `rel="noopener noreferrer"`). Editar e remover ficam inline, e "Adicionar contato" abre o mesmo mini-formulário.
  - **Experimentos** (nos detalhes): um select de variante por experimento, que salva ao mudar. No formulário de status, os experimentos ativos da etapa escolhida ganham um select opcional.
  - **Excluir candidatura** (no fim dos detalhes): confirmação inline e `router.refresh()`; um 404 conta como já excluída.
  - **Avaliação de currículo** (nos detalhes): área de drop (só `.pdf`, ≤ 1.000.000 bytes, checado também no client) + "Avaliar". Ao lado, o card da última avaliação, que abre um `Dialog` do shadcn com as seções (veredito e nota no topo, tabela de requisitos, red flags, keywords, pontos fortes, reescritas "antes → depois", perguntas) e o texto do currículo recolhível no fim. O modal busca `GET /resume-reviews/:id` ao abrir.
- Detalhes e eventos são carregados **só ao expandir** a linha (`GET /applications/:id`), no layout visível. Várias linhas podem ficar abertas.
- Depois de mudar o status, a lista é recarregada do servidor (`router.refresh()`): a linha pode mudar de grupo ou sair do filtro ativo.
- **Mobile:** abaixo de um breakpoint, as linhas viram cards. Ao expandir, detalhes e timeline aparecem empilhados.

### Gráfico de atividade

- Componente próprio em CSS grid (7 linhas × 52 colunas), sem biblioteca de gráficos. As faixas de nível ficam num mapa no web, junto do componente.
- Carregado num Server Component via `apiFetch` (`GET /activity`), em paralelo com a lista; os dias sem atividade são preenchidos no front.
- Não muda com os filtros da tabela: mostra sempre toda a atividade.
- Depois de mudar um status, o gráfico é atualizado junto com a lista (`router.refresh()`). Uma lista do dia aberta é recarregada quando a contagem do dia muda.
- Cores com variáveis do tema (`--activity-0..4`), para funcionar no claro e no escuro.
- Tooltip próprio (um só, posicionado pela célula), não o do shadcn: aparece no hover do mouse e no foco por teclado, não no toque.
- A lista do dia é buscada sob demanda pelo BFF (`GET /api/activity/:date`) ao clicar.
- Rótulos dos meses no topo, "Seg", "Qua" e "Sex" à esquerda, legenda "Menos … Mais" embaixo. Detalhes em [`activity-chart.md`](activity-chart.md).

### Lista de tarefas

- Componente client carregado com `GET /todos` no Server Component da `/`, em paralelo com o gráfico e a lista.
- As mudanças chamam o BFF e atualizam a lista local. Só marcar e desmarcar chamam `router.refresh()`, porque mudam o gráfico (RF16). Criar espera a resposta do servidor (precisa do `id`); marcar, remover e limpar são otimistas, com rollback em erro. Detalhes em [`todos.md`](todos.md).

### Timeline

```
● Entrevista                    há 2 dias
  👤 Você
  "Marcada pra 05/12 com o gestor"

● Em processo                   há 9 dias
  🤖 nome-da-automação
  "Avançou pra etapa de testes"

● Aplicada                      há 15 dias
  👤 Você
```

- Status, tempo relativo (data exata no hover), ícone por `actor_type` (pessoa vs. robô), nome do ator e nota.
- RF18: cada mudança de status mostra a data da etapa ("25/01/2027" ou "23/12/2026 às 14:00") e um lápis para adicionar, editar ou remover essa data inline. O evento inicial não tem lápis. Salvar recarrega os detalhes e a lista (`router.refresh()`).
- `metadata` não aparece (nem é enviada ao front). Um "ver detalhes" fica para quando houver automações.

### Importação

- Formulário com `react-hook-form` + `zodResolver(JobData)`, com a lista editável de contatos (`useFieldArray`).
- Loading state no botão durante a extração.
- Comportamento por resposta do `/extract`: ver a [tabela de erros](#respostas-de-erro-do-extract).

---

## 11. Autenticação

- **Better Auth** montado **no Nest**, como fonte única de sessão. No Next, apenas o client (`better-auth/react`).
- Integração: `@thallesp/nestjs-better-auth` (mantida pela comunidade).
- Somente **email + senha** no MVP (sem OAuth, 2FA ou organizations).
- Configuração obrigatória:
  - **Express** como adapter HTTP (o suporte a Fastify é beta).
  - **Body parser desabilitado** no `main.ts`, conforme a documentação da integração.
  - **Guard global** ativo (todas as rotas protegidas por padrão).
  - `baseURL` e `trustedOrigins` apontando para o **domínio público do Next**, não para `http://api:3000`.
- Rotas `/auth/*` passam pelo mesmo proxy BFF; o repasse de `cookie`/`Set-Cookie` é essencial.
- `applications.user_id` e `llm_settings.user_id` referenciam a tabela `user` do Better Auth.

### Decisões de implementação

- **`basePath: '/auth'`** no Better Auth: o browser chama `/api/auth/*` no domínio do Next, o BFF tira o `/api` e o Nest recebe `/auth/*`. No client, `createAuthClient({ basePath: '/api/auth' })`, sem `baseURL` (usa a origem atual). Consequência: URLs montadas pelo próprio Better Auth (callbacks, links em email) apontariam para `/auth/*`, que o Next não serve. Nenhum fluxo do MVP usa isso; se um plugin futuro precisar, rotear também `/auth/*` no Next.
- **Allowlist de cadastro** num `databaseHooks.user.create.before`: email fora da lista → `403 { code: 'EMAIL_NOT_ALLOWED' }`. Risco aceito: sem verificação de email, quem souber um email da lista pode cadastrá-lo antes do dono; por isso a conta deve ser criada logo após o deploy. A resposta também revela se um email está na lista (403 vs. 200/`USER_ALREADY_EXISTS`), o que é aceito pelo mesmo motivo.
- **Rate limit** do Better Auth ligado, com 5 req/min em `/sign-in/email`, `/sign-up/email` e `/change-password`. Ele usa o IP do `x-forwarded-for`, que precisa ter **um único IP**: com vários (ou nenhum, fora de dev) ele cai num balde compartilhado por todos os clientes. Por isso o BFF repassa só a entrada mais à direita, a adicionada pelo Caddy.
- **O BFF repassa** `cookie`, `content-type`, `accept`, `origin` (checagem de CSRF do Better Auth contra `trustedOrigins`), `user-agent` e o último IP do `x-forwarded-for`; na volta, preserva cada `Set-Cookie` e descarta `content-encoding`/`content-length`, porque o `fetch` já descomprimiu o body.
- **Proteção de telas em duas camadas:** `web/proxy.ts` faz só a checagem otimista (cookie presente); os layouts chamam `GET /me` no Nest, que é a checagem real. O guard global do Nest continua sendo a proteção de verdade.
- **Senha:** mínimo de 10 caracteres. Sem `sendResetPassword`, o endpoint de reset do Better Auth fica desativado. Reset pelo script `reset-password` (lê a senha do stdin e encerra as sessões do usuário).

---

## 12. Padrões de código

### Fazer

- **Módulos por feature**, não por camada.
- **Controller fino, lógica no service.**
- **Zod em todas as fronteiras:** saída da LLM, body das rotas e **variáveis de ambiente** (validadas na inicialização; o app não sobe se faltar algo).
- **`transition()` como ponto único** de mudança de status.
- **Erros tipados do domínio** (`ExtractionFailedError`, `SourceBlockedError`, `InvalidTransitionError`...) + um exception filter que traduz para HTTP.
- **Ports só onde há troca real de implementação:** adapters de LLM e fetchers de fonte.
- **Um arquivo por adapter/fetcher.**
- **ESLint + Prettier** desde o primeiro commit; TypeScript com `strict: true`.

### Idioma

| O quê | Idioma |
|---|---|
| Código (nomes de variáveis, funções, classes, arquivos, pastas) | Inglês |
| Banco (tabelas, colunas, valores de enum) | Inglês |
| Mensagens de commit, nomes de branch, comentários no código | Inglês |
| Mensagens de log e erros internos | Inglês |
| Conteúdo do site (textos, labels, botões, mensagens de erro exibidas) | Português |
| Notas geradas por automações em `events.note` | Português (são lidas pelo usuário) |

- **Valores de enum ficam em inglês** no código e no banco (`hybrid`, `intern`, `in_process`). A tradução para exibição fica num mapa de labels no front:

```ts
// web/lib/labels.ts
export const STATUS_LABEL: Record<Status, string> = {
  saved: 'Salva',
  applied: 'Aplicada',
  in_process: 'Em processo',
  interview: 'Entrevista',
  offer: 'Proposta',
  rejected: 'Reprovada',
};

export const REMOTE_LABEL: Record<Remote, string> = {
  remote: 'Remoto',
  hybrid: 'Híbrido',
  onsite: 'Presencial',
};
```

- O backend retorna **códigos de erro** (`reason: 'blocked'`); o front traduz para a mensagem em português. O Nest nunca monta texto voltado ao usuário, exceto as notas em `events.note`.
- Sem biblioteca de i18n no MVP: o site é só em português, então os mapas de labels bastam.
- **Commits:** em inglês, no padrão Conventional Commits (`feat: add linkedin fetcher`, `fix: handle authwall response`).

### Evitar

- Repository pattern por cima do ORM.
- CQRS, event sourcing, DDD com aggregates (a tabela `events` já dá o histórico).
- Interface para tudo (`ApplicationsService` não precisa de `IApplicationsService`).
- Um `LlmService` genérico: cada uso de LLM tem sua própria interface pequena.

> **Critério:** só criar abstração quando houver mais de uma implementação real ou quando a lógica precisar ficar centralizada.

---

## 13. Infraestrutura e segurança

### Docker Compose

```yaml
services:
  caddy:
    image: caddy:2-alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./caddy:/etc/caddy:ro
      - caddy_data:/data
    networks: [edge]

  web:                      # Next.js
    build: ./web
    user: node
    read_only: true
    tmpfs: [/tmp]
    cap_drop: [ALL]
    env_file: .env.web      # só API_INTERNAL_URL e afins
    networks: [edge, app]

  api:                      # NestJS
    build: ./api
    user: node
    read_only: true
    tmpfs: [/tmp]
    cap_drop: [ALL]
    env_file: .env.api      # DATABASE_URL, chave mestra de criptografia, secret do Better Auth
    networks: [app, egress, db]

  postgres:
    image: postgres:17-alpine
    env_file: .env.db
    volumes: [pg_data:/var/lib/postgresql/data]
    networks: [db]

networks:
  edge:                     # caddy ↔ web
  app:                      # web ↔ api
    internal: true
  egress:                   # saída da api para a internet (LLM, fontes de vaga)
  db:                       # api ↔ postgres, sem internet
    internal: true

volumes:
  caddy_data:
  pg_data:
```

- **Só o Caddy publica portas.** O Caddyfile roteia **tudo** para `web:3000`; o `api` não tem rota no proxy.
- O `api` não fica na rede `edge`: só o `web` o alcança. A saída para a internet é pela rede `egress`.
- **`.env` separado por serviço:** o `web` não recebe credenciais do banco nem a chave mestra.

### Containers

- Imagem base **fixa numa versão corrigida do Node**, com rebuild periódico (Dependabot para a imagem base, ver [CI/CD](#cicd)). Atualizar dependências não substitui atualizar o runtime.
- Contexto: a Node2Shell (CVE-2026-111497, RCE no decoder Brotli do Node, corrigida em 22.23.4 / 24.22.1 / 26.12.1) é diretamente relevante, porque o fetcher genérico baixa e descomprime respostas de URLs arbitrárias.
- `USER node` (não root), `read_only: true`, `cap_drop: [ALL]`, sem `--privileged`, **nunca montar `docker.sock`**, sem bind mounts de pastas do host.
- **Modelo de ameaça aceito:** o container protege a VPS e as outras aplicações; ele **não** protege o próprio app e o que ele alcança (env, banco, chaves). Por isso, credenciais com escopo mínimo são tão importantes quanto o container. O risco residual de escape via falha de kernel é aceito, com o kernel da VPS mantido atualizado.

### Aplicação

- **Proteção de SSRF** antes de qualquer fetch de URL: resolver o DNS e bloquear IPs privados, de loopback, link-local e de metadata (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`). Aceitar apenas `http`/`https`.
- Timeout e limite de tamanho de resposta nos fetches.
- Usuário do Postgres com permissão **só no schema do app** (não superuser).
- API keys de LLM criptografadas no banco (ver [seção 8](#configuração-de-llm-por-usuário)).
- **Chaves do MCP** (RF17): só o hash no banco, comparado por lookup do hash; nunca logadas. Trocar a senha (e o script `reset-password`) revoga todas as chaves do usuário, como faz com as outras sessões: uma chave criada a partir de uma sessão roubada não sobrevive à recuperação da conta. O BFF repassa o header `authorization` **só** em `/api/mcp`. O servidor precisa ser alcançável pela internet na porta 443, porque os conectores do claude.ai conectam a partir da infraestrutura da Anthropic.
- **PDF não confiável** (RF13): o parse roda no `api` com `unpdf` numa versão com pdf.js corrigido (CVE-2024-4367, execução de JS via fontes; `isEvalSupported: false`), com o arquivo só em memória e o limite de 1 MB. O texto do currículo é dado pessoal: vai só para o provider configurado pelo próprio usuário e nunca é logado.

### VPS

- SSH somente por chave; login de root desabilitado.
- Firewall (`ufw`) liberando apenas 22, 80 e 443.
- Updates automáticos de segurança do SO (`unattended-upgrades`).
- Serviços do host escutando apenas em `127.0.0.1`.
- **Backup:** cron no host com `docker compose exec postgres pg_dump` enviando o arquivo **para fora da VPS**.

### CI/CD

Plano e decisões em [`docs/ci-cd.md`](ci-cd.md).

- **CI** (GitHub Actions, `ci.yml`) em cada push e PR para `develop` e `main`: lint e build de `web` e `api`, `docker build` das imagens e Gitleaks. Actions fixadas por SHA, `permissions: contents: read`, nunca `pull_request_target`.
- **CD** (`deploy.yml`) em cada push em `main`, depois do CI: SSH na VPS com uma chave restrita a um comando fixo (`deploy/deploy.sh`), sem shell. O job manda o SHA que o CI testou, e o script só faz checkout de um commit que esteja em `main`. Os secrets ficam no Environment `production`, restrito a `main`, e os env do app continuam só na VPS.
- O `deploy/deploy.sh` faz um `pg_dump` antes do migrate (guarda os 10 últimos em `backups/`), builda as imagens na VPS, roda o migrate e só então sobe os containers. Se o build ou a migration falhar, a versão antiga continua no ar. Depois o job chama `/api/health` (rota anônima do `api` que faz `SELECT 1`) até receber resposta.
- **Rollback** manual: `deploy/deploy.sh <sha-bom>` e, se a migration não for compatível, restaurar o dump.
- **Dependabot** semanal (Actions, imagem do Node e npm) com PRs para `develop`. Os Dockerfiles escrevem a imagem direto no `FROM`, porque o Dependabot ignora `FROM ${ARG}`.

---

## 14. Decisões em aberto

Nenhuma no momento. Decididas:

| Tema | Decisão | Motivo |
|---|---|---|
| **ORM** | Prisma (7, com driver adapter `@prisma/adapter-pg`) | Escolha do autor; adapter oficial do Better Auth |
| **Uso** | Multiusuário com cadastro restrito por allowlist | Mantém o Better Auth e o `user_id` do schema; permite convidar pessoas sem abrir o cadastro |

---

## 15. Futuro (fora do MVP)

- **Atualização de status por e-mail:** implementação ainda não decidida. O modelo de atores em `events` e a proteção de decisões manuais na `transition()` já estão prontos para recebê-la.
- **Fetcher da Gupy** (API pública; até lá o generic lê bem a JSON-LD).
- **Fetchers da InHire** (SPA: hoje cai em `empty`; há rotas públicas de API no bundle) **e da GeekHunter** (dados estruturados no payload do Next da página).
- **Navegador headless**, só se SPAs variadas virarem a regra: num container próprio, numa rede só com saída para a internet, sem acesso a `api`/`db`/env, checando cada requisição do navegador contra a mesma lista de IPs bloqueados.
- **Fetchers dedicados** para sites que exigem texto manual com frequência (ex: Workday, que tem um endpoint JSON por trás).
- **Kanban** por status.
- **Métricas** (taxa de resposta, tempo médio por etapa), o que pode exigir migrar o `stale` calculado para um status real `ghosted` via job.
- **Agregação automática** de vagas a partir de ATSs públicos (Gupy, Greenhouse, Lever), com digest diário.
- **OAuth no servidor MCP** (plugin oauth-provider do Better Auth), se algum cliente exigir login por conta em vez de chave. Exigiria servir `/.well-known/*` e `/auth/*` pelo Next (ver [seção 11](#decisões-de-implementação)).
- **Mais tools no MCP:** mudar status (pela `transition()`, com o ator `mcp` e a proteção de decisões manuais), detalhes e timeline de uma vaga.
