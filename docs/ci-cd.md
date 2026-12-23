# CI e CD: plano de implementação

> Plano do CI (GitHub Actions) e do deploy automático na VPS. Não é um RF: é infraestrutura.
> Complementa o [PRD](PRD.md) §13. Decidido na discussão de 20/12/2026, com o repositório público e uma VPS com 2 GB ou mais de RAM.

---

## 1. Escopo
**Dentro:**
- CI em cada push e PR para `develop` e `main`: lint e build de `web` e `api`, build das imagens Docker e varredura de segredos (Gitleaks);
- CD a cada push em `main`: SSH na VPS, checkout do commit testado, `pg_dump`, build e subida das imagens, health check;
- rota anônima `GET /health` no `api` (D13);
- Dependabot para GitHub Actions, imagem Docker do Node e npm;
- passo a passo para preparar a VPS uma vez, para o rollback e para a branch protection.

**Fora:** backup para fora da VPS (PRD §13, continua separado), testes automatizados (fora do MVP), staging, rollback automático, registry de imagens (GHCR).

## 2. Decisões
| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Workflows | `.github/workflows/ci.yml` (`push` e `pull_request` em `develop`/`main`, mais `workflow_call`) e `.github/workflows/deploy.yml` (`push` em `main` e `workflow_dispatch`). O `deploy.yml` chama o `ci.yml` como primeiro job, e o deploy roda com `needs`. | Um único lugar para as checagens, e o deploy fica preso a elas. |
| D2 | Checagens | Jobs `checks` (matrix `app: [web, api]`: `npm ci`, `npm run lint`, `npm run build`, Node do `.nvmrc` com cache npm), `docker` (`docker build` de `api --target runtime`, `api --target migrate` e `web`) e `secrets` (Gitleaks com `fetch-depth: 0`). Rodam sempre nos dois apps, sem filtro por pasta. | O repositório público tem minutos ilimitados, e um filtro por pasta seria complexidade sem ganho. `docker build` direto, e não `docker compose build`, porque o compose exige os `env_file`, que o CI não tem. |
| D3 | Gatilho do CD | Push em `main`, com `concurrency: { group: deploy, cancel-in-progress: false }`. | Dois merges seguidos não fazem dois deploys ao mesmo tempo, e um deploy no meio nunca é cancelado. |
| D4 | Acesso à VPS | Usuário `deploy` no grupo `docker`, dono do clone em `/opt/shiori`. Sua chave no `authorized_keys`: `restrict,command="/opt/shiori/deploy/deploy.sh" ssh-ed25519 …`. O job manda o `github.sha` como comando SSH. O script o recebe em `SSH_ORIGINAL_COMMAND`, exige um SHA completo que esteja em `origin/main`, faz `git fetch` e `git checkout --detach <sha>` e se reexecuta na versão nova (todo o corpo fica numa função, lida antes do checkout reescrever o arquivo). | Deploya exatamente o commit que o CI daquele run testou, e não o que estiver em `main` na hora (um push durante o CI faria subir um commit não testado). A chave não dá shell, PTY nem forwarding, e só aceita commits de `main`. O grupo `docker` equivale a root: risco aceito, porque fazer deploy já exige isso. |
| D5 | Secrets | GitHub Environment `production`, com deploy só a partir de `main`. Secrets `SSH_KEY`, `SSH_HOST`, `KNOWN_HOSTS` e variável `PUBLIC_URL`. Os env do app (`.env.api` etc.) ficam só na VPS. | Workflows de PR (inclusive de fork) não alcançam os secrets, e as credenciais do app nunca passam pelo GitHub. |
| D6 | Script de deploy | `deploy/deploy.sh` (`set -euo pipefail`): recusa um clone com mudanças em arquivos versionados, backup (D7), `docker compose pull caddy postgres` (tags flutuantes, recebem patches), `docker compose build`, `docker compose run --rm migrate`, `docker compose up -d --remove-orphans`, `caddy reload` no container (com até 10 tentativas), `docker image prune -f`. | Se o build ou a migration falhar, a versão antiga continua no ar (o `up` sozinho trocaria o `api` antes de o migrate terminar). O `up` só recria o que mudou. O Caddy não relê o Caddyfile sozinho, e um container recém-criado demora um pouco para aceitar o reload. O compose monta a pasta `caddy/`, e não o arquivo: o checkout troca o arquivo, e o mount continuaria no antigo. O prune impede que o disco encha. |
| D7 | Backup | Se o volume `shiori_pg_data` existir: se o `postgres` não responder, sobe o serviço e espera ficar saudável (se não ficar, o deploy para); depois roda `pg_dump -Fc` via `docker compose exec -T postgres` com `umask 077`, gravado num `.tmp` e renomeado para `backups/<UTC>.dump`. Guarda os 10 mais recentes. Sem o volume (primeiro deploy), avisa e segue. `backups/` vai para o `.gitignore`. | O dump é feito antes do migrate, então guarda o estado da versão anterior. Ele é a volta de uma migration ruim. O rename evita um dump pela metade com cara de bom. |
| D8 | Health check | Último passo do job: `curl -fsS -o /dev/null --retry 12 --retry-delay 10 --retry-all-errors "$PUBLIC_URL/api/health"`. | Testa o caminho inteiro (Caddy, TLS, web, BFF, api, banco) de fora da VPS, e falha o job se não responder em uns 2 minutos. O `/login` não serve: ele renderiza mesmo com a API fora. |
| D9 | Segurança do workflow | `permissions: contents: read` no topo (o Gitleaks recebe só o que precisa). Actions fixadas por SHA completo, com a versão num comentário. Gatilho `pull_request`, nunca `pull_request_target`. Nenhum `${{ }}` de dado de PR dentro de `run:`. | Repositório público: protege a cadeia de dependências do CI e evita injeção de script. |
| D10 | Dependabot | `.github/dependabot.yml`, semanal, `target-branch: develop`: `github-actions` (`/`), `docker` (`directories: [/api, /web]`, um grupo só) e `npm` (`/api` e `/web`, minor e patch agrupados por app, major em PR própria). | Pedido no PRD §13. O grupo do Docker mantém `web` e `api` na mesma versão do Node. |
| D11 | Imagem nos Dockerfiles | Trocar `ARG NODE_IMAGE` + `FROM ${NODE_IMAGE}` por `FROM node:24.24.0-alpine3.25` escrito em cada estágio. | O Dependabot ignora `FROM` com `ARG` global (o suporte está no PR dependabot-core#17235, ainda aberto e atrás de um flag experimental). |
| D12 | Rollback | Manual, no §7: `deploy/deploy.sh <sha>`. | Mínimo. Rollback automático com migrations é arriscado. |
| D13 | Rota de saúde | `GET /health` no `api` (`health/`), `@AllowAnonymous()`, roda `SELECT 1` e responde `204`. Se o banco falhar, o Nest responde 500. Pelo BFF é `/api/health`. | Anônima e sem dados: só prova que o api e o banco estão no ar. |

## 3. Fluxo
```
PR / push em develop ou main ──► ci.yml: checks(web) · checks(api) · docker · secrets

push em main ──► deploy.yml
                   ├─ ci (workflow_call do ci.yml)
                   └─ deploy (needs: ci, environment: production)
                        ssh deploy@VPS <github.sha>  ──►  authorized_keys command=deploy/deploy.sh
                                               sha em origin/main? → fetch, checkout --detach
                                               exec deploy/deploy.sh --checked-out
                                                 pg_dump → backups/
                                                 compose build → run migrate → up -d
                                                 caddy reload · image prune
                        curl $PUBLIC_URL/api/health (retry ~2 min)
```

## 4. Arquivos
- `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/dependabot.yml`;
- `deploy/deploy.sh` (executável no git: `git update-index --chmod=+x`);
- `api/src/health/` (controller e module, registrado no `AppModule`): D13;
- `api/Dockerfile`, `web/Dockerfile`: D11;
- `.gitignore`: `backups/`.

Um esboço do job de deploy:
```yaml
deploy:
  needs: ci
  runs-on: ubuntu-latest
  environment: production
  steps:
    - name: Deploy over SSH
      env: { SSH_KEY: "${{ secrets.SSH_KEY }}", KNOWN_HOSTS: "${{ secrets.KNOWN_HOSTS }}", SSH_HOST: "${{ secrets.SSH_HOST }}" }
      run: |
        install -m 700 -d ~/.ssh
        printf '%s\n' "$SSH_KEY" > ~/.ssh/deploy && chmod 600 ~/.ssh/deploy
        printf '%s\n' "$KNOWN_HOSTS" > ~/.ssh/known_hosts
        ssh -i ~/.ssh/deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o BatchMode=yes "deploy@$SSH_HOST" "$GITHUB_SHA"
    - name: Health check
      env: { PUBLIC_URL: "${{ vars.PUBLIC_URL }}" }
      run: curl -fsS -o /dev/null --retry 12 --retry-delay 10 --retry-all-errors "$PUBLIC_URL/api/health"
```

## 5. Segurança (checklist)
- [ ] `permissions: contents: read` nos dois workflows. Nenhum `pull_request_target`.
- [ ] Todas as actions fixadas por SHA.
- [ ] Secrets só no Environment `production`, restrito a `main`.
- [ ] Chave de deploy nova (ed25519, sem senha), usada só para isso, com `restrict,command=` no `authorized_keys`.
- [ ] O script só aceita um SHA completo que esteja em `origin/main`.
- [ ] `/health` não devolve nenhum dado.
- [ ] `StrictHostKeyChecking=yes` com a host key fixada em `KNOWN_HOSTS`.
- [ ] Os dumps ficam com permissão 600 (`umask 077`) e fora do git.
- [ ] Nenhum env do app no GitHub. O script não imprime env.

## 6. Preparar a VPS (uma vez)
1. `adduser --disabled-password deploy` e `usermod -aG docker deploy`.
2. Clone em `/opt/shiori` com dono `deploy` (o deploy deixa o clone com o HEAD destacado no commit deployado; ninguém edita arquivos versionados nele, e o script recusa o deploy se houver mudança. Se o `caddy/Caddyfile` do clone atual tiver o bloco `tls` editado à mão para um domínio, essa mudança precisa virar commit antes) (o repositório é público: `git clone https://github.com/gabrielayresdev/shiori.git`, branch `main`). Se o deploy já roda de outro clone, mover os `.env.*` para lá e derrubar o compose antigo antes do primeiro deploy (mesmo nome de projeto `shiori`, então os volumes são os mesmos).
3. Localmente: `ssh-keygen -t ed25519 -f shiori-deploy -N '' -C shiori-deploy`. A chave pública vai para `~deploy/.ssh/authorized_keys` com o prefixo do D4. A privada vai para o secret `SSH_KEY`, e depois o arquivo local é apagado.
4. `ssh-keyscan -t ed25519 <host>`: conferir a fingerprint com `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` na VPS e salvar a linha em `KNOWN_HOSTS`.
5. No GitHub: Environment `production` (deployment branches: `main`), os secrets do D5 e a variável `PUBLIC_URL`.
6. Branch protection em `main` e `develop`: exigir os checks do `ci.yml` (`checks (web)`, `checks (api)`, `docker`, `secrets`).

## 7. Rollback
1. Na VPS, como `deploy`: `/opt/shiori/deploy/deploy.sh <sha-bom>` (SHA completo, de um commit em `main`). O script recusa commits anteriores a ele: para um desses, `git checkout --detach <sha> && docker compose up -d --build` à mão, e antes do próximo deploy pelo Actions voltar com `git checkout --detach origin/main` (o comando fixo aponta para `deploy/deploy.sh`, que não existe nesses commits).
2. Se a migration nova não for compatível com o código antigo, restaurar o dump anterior ao deploy ruim, depois do passo 1. **Apaga tudo o que foi gravado desde o dump.** O schema é recriado porque o `pg_restore --clean` não remove as tabelas criadas depois do dump (as aspas simples fazem as variáveis expandirem dentro do container, onde existem):
   ```sh
   cd /opt/shiori
   docker compose stop api web
   docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -c "DROP SCHEMA public CASCADE" -c "CREATE SCHEMA public AUTHORIZATION pg_database_owner"' < /dev/null &&
   docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error --single-transaction' < backups/<arquivo>.dump &&
   docker compose up -d
   ```
   Se o `pg_restore` falhar, o banco fica vazio e o app parado: repetir com o mesmo dump ou com outro.
3. Corrigir com um `hotfix/*`. O merge em `main` dispara o deploy normalmente.
4. Se foi a migration que falhou, a versão antiga continua no ar, mas o Prisma recusa novas migrations até a falha ser resolvida: conferir o que ela chegou a aplicar, desfazer e rodar `docker compose run --rm migrate node_modules/.bin/prisma migrate resolve --rolled-back <migration>`.

## 8. Ordem de implementação
1. D11 nos Dockerfiles, mantendo o comentário de que a versão do Node tem a correção do Brotli (PRD §13). Conferir com `docker build` local que os três alvos ainda buildam.
2. `ci.yml`. Abrir um PR `feature/ci-cd` → `develop` e ver os quatro jobs verdes.
3. `deploy/deploy.sh` e `.gitignore`. Testar na VPS rodando o script à mão como `deploy`.
4. Preparar a VPS e o GitHub (§6, passos 1–5).
5. `deploy.yml`. Testar com `workflow_dispatch` a partir de `main` depois do merge (o Environment recusa outras branches).
6. `dependabot.yml`. Conferir em Insights → Dependency graph → Dependabot que os três ecossistemas foram lidos.
7. Branch protection (§6, passo 6).
8. Docs (§10).

**Roteiro de teste manual:**
- Um PR com um erro de lint em `web` deixa `checks (web)` vermelho, e o merge fica bloqueado.
- Um merge em `main` faz o deploy: o log mostra o commit certo, o dump, o build, o migrate e o health check verde. O app abre e os dados continuam lá.
- `curl -i https://<domínio>/api/health` responde 204 sem cookie. Com o `api` parado (`docker compose stop api`), responde 502.
- `ls -l /opt/shiori/backups` mostra o dump com `-rw-------`, e no 11º deploy o mais antigo some.
- Na VPS, quebrar o `web/Dockerfile` sem commit e rodar `deploy/deploy.sh` à mão: o build falha e a versão antiga continua no ar. Depois, `git checkout -- web/Dockerfile`.
- `ssh -i shiori-deploy deploy@host 'id'` não executa `id` e sai com "expected a full commit sha". Um SHA que não está em `main` sai com "is not on origin/main".

## 9. Evoluções futuras
- Imagens no GHCR com tag por commit, se o build na VPS ficar pesado.
- Backup diário para fora da VPS (PRD §13).

## 10. Mudanças no PRD e no CLAUDE.md
- PRD §13: nova subseção "CI/CD" com o resumo de D1–D8. Em "Containers", o Dependabot substitui o "Renovate/Dependabot".
- CLAUDE.md:
  - "Project status": CI/CD feito, plano em `docs/ci-cd.md`;
  - "Commands": produção passa a ser deploy automático no merge em `main`, com rollback no `docs/ci-cd.md` §7;
  - "Git flow": o CI roda os mesmos lint e build no GitHub (os hooks continuam valendo); os PRs do Dependabot (`dependabot/*`) entram em `develop` como um `fix/*`;
  - "Planned layout": os Dockerfiles fixam a imagem do Node direto no `FROM` (D11), em vez de `NODE_IMAGE`.
