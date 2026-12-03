# Shiori

Tracker pessoal de candidaturas a vagas. Você cola o link (ou o texto) de uma vaga, uma LLM extrai os dados, você revisa e salva, e depois acompanha o status de cada processo num só lugar.

![Tela de candidaturas do Shiori, com o gráfico de atividade, a lista de tarefas e a tabela de candidaturas (dados fictícios)](docs/images/applications.png)

## Objetivos

**Do produto:** facilitar o acompanhamento de candidaturas espalhadas por várias plataformas, sem que o próprio projeto roube o tempo de se candidatar. Por isso o princípio é ser **pragmático e mínimo**, porém arquitetado para receber novos módulos sem muito retrabalho: um novo provider de LLM é só mais um adapter, e uma nova fonte de vagas é só mais um fetcher.

- Importar vagas por link (LinkedIn, Gupy, páginas genéricas) ou texto colado, com extração via LLM e revisão humana antes de salvar.
- Tabela de candidaturas com filtros, detalhes, timeline e mudança de status com anotação.
- Sinalizar candidaturas paradas ou com prazo vencido.
- Gráfico de atividade diária, lista de tarefas e experimentos A/B de abordagens de candidatura (com funil por variante).

A especificação completa (em português) está em [`docs/PRD.md`](docs/PRD.md), e as decisões de cada funcionalidade em `docs/*.md`.

**Do aprendizado:** o projeto também é um laboratório de desenvolvimento assistido por IA. Ver a seção abaixo.

## Aprendizado esperado

- **Desenvolvimento assistido por IA:** construir um sistema real de ponta a ponta com um agente de código (Claude Code) fazendo boa parte da implementação, com o humano no papel de quem define o escopo, decide e revisa. O fluxo de cada funcionalidade é: descoberta → plano → implementação → revisão → merge.
- **Prompt engineering:** dentro do produto, na extração de vagas (prompt com contexto estruturado da fonte, saída em JSON validada com Zod e retries que devolvem os erros de validação ao modelo). Fora dele, na forma de pedir trabalho ao agente: tarefas bem delimitadas, critérios de aceite claros e decisões registradas.
- **Harness:** tudo o que cerca o modelo e molda o comportamento dele.
  - *Contexto:* `CLAUDE.md` com regras de arquitetura, segurança e git flow; o PRD como fonte da verdade; docs de decisão por funcionalidade.
  - *Skills:* fluxos reutilizáveis, como `.claude/skills/refine-task` (descoberta antes do plano) e a revisão de código.
  - *Hooks:* git hooks (`.githooks/`) que bloqueiam commits em `main`/`develop` e rodam lint + build; hooks do Claude Code (`.claude/hooks/`) que criam issues no GitHub para cada novo RF do PRD e as fecham quando a funcionalidade entra em `develop`.
  - *MCP:* integrações do agente com ferramentas externas (GitHub, navegador, documentos).
- **Validação:** como confiar no que a IA produziu sem testes automatizados (fora do escopo do MVP): Zod em todas as fronteiras, TypeScript estrito, lint e build obrigatórios nos hooks, varredura de credenciais no diff, revisão de código antes de cada commit e execução manual do fluxo no app antes de ir para `main`.

## Stack

- `web/`: Next.js 16 (App Router), shadcn/ui, TanStack Table, react-hook-form + Zod. Funciona como BFF: o navegador só fala com o Next.
- `api/`: NestJS no Express, Prisma 7, Better Auth (email + senha), extração com Gemini.
- `db/`: Postgres 17 para desenvolvimento.
- Deploy com Docker Compose numa VPS: Caddy → web → api → postgres.

## Como rodar

Pré-requisitos: Node 24 (veja `.nvmrc`), npm e Docker.

1. Configure as variáveis de ambiente a partir dos exemplos:

   ```sh
   cp db/.env.db.example db/.env.db
   cp api/.env.api.example api/.env.api
   cp web/.env.web.example web/.env.local
   ```

   Preencha os valores (credenciais do banco, segredo do Better Auth, chave mestra de criptografia, emails permitidos no cadastro em `ALLOWED_SIGNUP_EMAILS`, etc.).

2. Suba o banco:

   ```sh
   docker compose -f db/compose.yml up -d
   ```

3. API (porta 3001):

   ```sh
   cd api
   npm install
   npm run db:migrate
   npm run start:dev
   ```

4. Web (porta 3000), em outro terminal:

   ```sh
   cd web
   npm install
   npm run dev
   ```

5. Acesse http://localhost:3000, crie uma conta com um email da allowlist e configure a chave da LLM (Gemini) na tela de configurações.

### Outros comandos

- Lint e build: `npm run lint` e `npm run build` em cada app, ou `.githooks/checks.sh web api`.
- Ativar os git hooks (uma vez, após clonar): `git config core.hooksPath .githooks`.
- Redefinir a senha de um usuário: `cd api && npm run reset-password -- <email>`.
