# Servidor MCP: plano de implementação (RF17)

> Plano do servidor MCP remoto em `/api/mcp`, com chaves pessoais em `/settings`.
> Complementa o [PRD](PRD.md) (§3, §5, §6, §9, §10, §13). Onde este documento diverge do PRD, a divergência foi decidida na discussão de 15/12/2026 e está listada em [Mudanças no PRD](#11-mudanças-no-prd-e-no-claudemd). Principais pontos: o SDK oficial em modo sem estado (D1), a entrada do `save_job` com campos opcionais validada pelo `CreateApplicationSchema` (D4), o `GET /settings/mcp-keys` devolvendo a URL do servidor (D9) e a validação em produção com um conector do claude.ai (D11).

---

## 1. Escopo
**Dentro:**
- tabela `mcp_keys` e as rotas `GET`/`POST /settings/mcp-keys`, `DELETE /settings/mcp-keys/:id`;
- `POST /mcp` (Streamable HTTP sem estado, resposta JSON) com as tools `list_saved_jobs` e `save_job`, autenticado por `Authorization: Bearer <chave>`; `GET`/`DELETE /mcp` respondem `405`;
- `create()` recebe o ator; o evento inicial das vagas salvas pelo MCP tem ator `mcp` e o nome da chave;
- `GET /applications` ganha `savedByAi`; a tabela mostra um ícone de robô;
- card "Chaves do MCP" em `/settings`;
- o BFF repassa `authorization` só em `/api/mcp`;
- validação em produção com um conector do claude.ai, ajustando o Caddy se for preciso.

**Fora:** mudar status, editar ou excluir vagas pelo MCP; detalhes e timeline de uma vaga pelo MCP; contatos, tarefas e experimentos; OAuth; rate limit no `/mcp`.

## 2. Decisões
| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Protocolo | SDK oficial `@modelcontextprotocol/sdk`: um `McpServer` e um `StreamableHTTPServerTransport` novos por requisição, com `sessionIdGenerator: undefined` (sem estado) e `enableJsonResponse: true` (sem SSE). O controller passa `req`, `res` e o corpo já parseado para `transport.handleRequest`. | Um JSON-RPC à mão para 2 tools teria de cobrir `initialize`, negociação de versão, `tools/list` com JSON Schema e notificações. Por requisição, sem estado: nada fica em memória entre chamadas. |
| D2 | Rotas `/mcp` | `McpController` com `@AllowAnonymous()` (fora do guard de sessão). `POST` passa pelo `McpKeyGuard` e vai para o transporte. `GET` e `DELETE` respondem `405` com `Allow: POST`, sem passar pelo guard da chave. | PRD §6: sem SSE nem sessão. Um `401` no `GET` faria o cliente procurar OAuth em `/.well-known/*`. |
| D3 | Chave | `shiori_` + `randomBytes(32)` em base64url. No banco, `key_hash` = SHA-256 hex (único) e `last4` = os 4 últimos caracteres. O guard lê `Bearer <chave>`, calcula o hash e busca a linha. Sem linha → `401 { reason: 'invalid_mcp_key' }`. Com linha, grava `last_used_at = now()` e põe `{ keyId, userId, name }` no request. | PRD §5. Com 32 bytes de entropia, a busca pelo hash não precisa de comparação em tempo constante nem de rate limit. |
| D4 | Entrada do `save_job` | O `inputSchema` do tool é um shape Zod só descritivo, sem transforms: `url`, `company` e `title` obrigatórios, os outros opcionais (aceitando `null`), cada um com `.describe()` em inglês (com os valores dos enums). O handler preenche os ausentes conforme o `CreateApplicationSchema` aceita (`null` em `seniority`, `contract`, `location`, `remote` e `deadline`; `[]` em `stack`; `notes` e `rawText` ficam `undefined`) e valida com ele (as regras do RF04). Erro de validação → resultado `isError` com `{ reason: 'invalid_body', issues }`. | Uma fonte só de regras. Um assistente erra menos sem ter de mandar `null` explícito. O JSON Schema gerado pelo SDK não lida com transforms. |
| D5 | Duplicada | O handler resolve a URL (`JobSourceResolver`), chama `findDuplicateId` e, se achar, responde `{ duplicate: true, applicationId }`. Numa corrida, o `create()` lança `DuplicateApplicationError` e o handler devolve a mesma resposta. | PRD §6: duplicada é resultado normal, não erro. |
| D6 | Erros nos tools | `InvalidUrlError` → `isError` com `{ reason: 'invalid_url' }`. Erros inesperados são relançados (o SDK os converte num erro do tool, sem stack). A chave inválida é `401` HTTP antes do tool. | O backend devolve códigos, não texto. |
| D7 | Idioma e formato | Nomes, descrições e resultados dos tools em inglês. O resultado é `content: [{ type: 'text', text: JSON.stringify(result) }]`. `actor_name` = nome da chave, gravado no save. | Não aparece no site. Revogar a chave não apaga a marca das vagas já salvas (permanente, como no RF17). |
| D8 | `list_saved_jobs` | Chama `list(userId, { status: ['saved'], hideStale: true })` e devolve `{ jobs: [{ id, company, title, deadline, remote, url, savedByAi }] }`, sem entrada. | PRD §6: reaproveita o `GET /applications`. `hideStale` em `saved` só esconde as expiradas (`stale.ts`). |
| D9 | URL do servidor | `GET /settings/mcp-keys` devolve também `serverUrl` = `${PUBLIC_WEB_URL}/api/mcp`. | O `api` já tem `PUBLIC_WEB_URL`. Evita uma env nova no `web`. |
| D10 | `savedByAi` | No `list()`, o `select` inclui `events: { where: { fromStatus: null, actorType: 'mcp' }, select: { id: true }, take: 1 }`, convertido em booleano. Sem coluna nova. | PRD §5: derivado do evento inicial. |
| D11 | Produção | Depois do merge, conectar um conector personalizado do claude.ai a `https://<domínio>/api/mcp` com a chave: "No sign-in" e, em "Request headers", "Authorization: Bearer". Esse campo está em beta e só aparece para algumas organizações; sem ele, o claude.ai só conecta por OAuth (fora do RF17, ver §10) e o MCP fica para o Claude Code e outros clientes que mandam header. Se o certificado de IP (shortlived, `fix/caddy-ip-cert`) não for aceito, o plano B é um domínio (DNS A para o VPS, `DOMAIN` no `.env.caddy` e tirar o bloco `tls` do `Caddyfile`). | Decisão do usuário. Os conectores do claude.ai conectam da infraestrutura da Anthropic. |
| D12 | Marca na tabela | Ícone `Bot` (lucide) depois da empresa, `size-3.5 text-muted-foreground`, com `title="Salva via IA"` e `sr-only` "Salva via IA". O mesmo no card do mobile. | Decisão do usuário. Não se confunde com `FlagPill`. |
| D13 | Card em `/settings` | "Chaves do MCP": URL do servidor com "Copiar"; formulário com o nome (1–100) e "Criar chave"; a chave nova aparece uma vez num bloco com "Copiar" e o aviso "Ela não será mostrada de novo. Use no header `Authorization: Bearer`."; a lista mostra nome, `…last4`, criação e último uso ("Nunca usada"), cada uma com "Revogar" e confirmação inline. Revogar uma chave que já sumiu (404) conta como revogada. | Decisão do usuário (só a URL, sem comando). Mesmo padrão de confirmação do RF15. |
| D14 | Limites | Nome com `text(1, 100)`, repetido permitido, sem limite de quantidade de chaves. | App pessoal. O nome só identifica a chave. |
| D15 | Módulo | `api/src/mcp/`: `mcp-keys.service.ts`, `mcp-keys.controller.ts` (`/settings/mcp-keys`), `mcp-key.guard.ts`, `mcp.controller.ts`, `mcp-tools.ts` (monta o `McpServer`), `mcp.schema.ts`, `mcp.module.ts`. O `ApplicationsModule` exporta o `ApplicationsService` e o `JobSourceResolver` vem do `JobSourcesModule`. | PRD §4. Sem abstração nova. |
| D16 | Troca de senha | Trocar a senha (`hooks.after` do Better Auth em `/change-password`) e o script `reset-password` apagam todas as chaves do MCP do usuário. O card da senha e o das chaves avisam. | Achado da revisão de 15/12/2026, decidido pelo usuário: uma chave criada a partir de uma sessão roubada não pode sobreviver à recuperação da conta. |

## 3. Fluxo
```
Assistente ── POST https://<domínio>/api/mcp  (Authorization: Bearer shiori_…)
   → Caddy → web: BFF (path == ['mcp'] → repassa authorization)
   → api: McpController.post  (@AllowAnonymous)
        McpKeyGuard: sha256(chave) → mcp_keys → req.mcpKey = { keyId, userId, name }; last_used_at = now
        new McpServer + tools(userId, keyName) → new StreamableHTTPServerTransport → handleRequest
           list_saved_jobs → ApplicationsService.list(userId, saved + hideStale)
           save_job        → CreateApplicationSchema → resolver → findDuplicateId
                             → create(userId, body, { type: 'mcp', name: keyName })

/settings (Server) → <Suspense> McpKeysSection: apiFetch('/settings/mcp-keys') → <McpKeysCard>
   criar   → POST /api/settings/mcp-keys → mostra o secret uma vez → router.refresh()
   revogar → DELETE /api/settings/mcp-keys/:id → router.refresh()
```

## 4. Modelo de dados
Migration nova `mcp_keys`:

```prisma
model McpKey {
  id         Int       @id @default(autoincrement())
  userId     String    @map("user_id")
  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  name       String
  keyHash    String    @unique @map("key_hash")
  last4      String
  lastUsedAt DateTime? @map("last_used_at") @db.Timestamptz
  createdAt  DateTime  @default(now()) @map("created_at") @db.Timestamptz
  @@index([userId])
  @@map("mcp_keys")
}
```
`User` ganha `mcpKeys McpKey[]`. O enum `ActorType` já tem `mcp`.

## 5. API
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| `GET` | `/settings/mcp-keys` | — | `{ serverUrl, keys: [{ id, name, last4, lastUsedAt, createdAt }] }`, as mais recentes primeiro (nunca a chave nem o hash) |
| `POST` | `/settings/mcp-keys` | strict `{ name }` | `201 { key: { id, name, last4, lastUsedAt: null, createdAt }, secret }` |
| `DELETE` | `/settings/mcp-keys/:id` | — | `204` |
| `POST` | `/mcp` | JSON-RPC do MCP | resposta JSON do SDK; sem chave ou com chave inválida, `401 { reason: 'invalid_mcp_key' }` |
| `GET` / `DELETE` | `/mcp` | — | `405` com `Allow: POST` |
| `GET` | `/applications` | — | cada item ganha `savedByAi` |

Erros das chaves: `400 { reason: 'invalid_body' }`, `404 { reason: 'mcp_key_not_found' }` (não existe ou é de outro usuário).

**Tools:**
| Tool | Entrada | Resultado |
|---|---|---|
| `list_saved_jobs` | — | `{ jobs: [{ id, company, title, deadline, remote, url, savedByAi }] }` |
| `save_job` | `{ url, company, title, seniority?, contract?, location?, remote?, stack?, deadline?, notes?, rawText? }` (os opcionais aceitam `null`; enums no JSON Schema) | `{ applicationId }`, `{ duplicate: true, applicationId }` ou `isError` com `{ reason: 'invalid_body' \| 'invalid_url' \| 'internal_error' }`. Entrada fora do schema do tool (enum inválido, campo obrigatório ausente) é recusada pelo próprio SDK, também com `isError` |

## 6. Backend
- `prisma/schema.prisma` + migration `mcp_keys`.
- `applications.service.ts`:
  - `create(userId, body, actor: Actor = { type: 'user', name: userId })`, usado no `insertEvent` inicial;
  - `list()` com o `savedByAi` do D10.
- `applications.module.ts`: exporta `ApplicationsService`.
- `common/errors.ts`: `McpKeyNotFoundError` (404, `mcp_key_not_found`) e `InvalidMcpKeyError` (401, `invalid_mcp_key`). O `DomainErrorFilter` já mapeia os dois.
- `api/src/mcp/`:
  - `mcp-keys.service.ts`: `list`, `create` (gera a chave, grava hash e `last4`, devolve o `secret`), `remove` (`deleteMany({ where: { id, userId } })`, `count === 0` → 404) e `authenticate(secret)` (busca pelo hash, atualiza `lastUsedAt`);
  - `mcp-key.guard.ts`: lê o header, chama `authenticate`, lança `InvalidMcpKeyError`;
  - `mcp-tools.ts`: `buildMcpServer({ userId, keyName }, applications, resolver)`;
  - `mcp.controller.ts`: `@AllowAnonymous()`, `@Post()` com `@UseGuards(McpKeyGuard)` e `@Req`/`@Res`, `@Get()` e `@Delete()` com 405. Fecha o transporte e o servidor no `res.on('close')`;
  - `mcp.schema.ts`: o shape do `save_job` (D4) e o `{ name }` da chave.
- `app.module.ts`: registra o `McpModule`.
- Verificar na implementação se o `@AllowAnonymous()` no controller cobre os três métodos e se o `handleRequest` aceita o corpo já parseado pelo body parser do módulo de auth.

## 7. Frontend
- `web/app/api/[...path]/route.ts`: se `path.length === 1 && path[0] === 'mcp'`, repassa também `authorization`.
- `web/lib/job-data.ts`: `ApplicationListItem.savedByAi: boolean`.
- `web/components/applications-table.tsx`: o ícone do D12 na linha e no card do mobile.
- `web/lib/mcp-keys.ts`: tipos `McpKey` e `McpKeysResponse` e o Zod do nome.
- `web/lib/labels.ts`: `mcpKeyErrorMessage`.
- `web/components/mcp-keys-card.tsx` (client): o card do D13, com react-hook-form + Zod no nome. Um 401 vai para `/login`.
- `web/app/(app)/settings/page.tsx`: card "Chaves do MCP" com `<Suspense>` próprio (`McpKeysSection`), entre a LLM e a senha. Se der erro, mostra a mensagem só no card.

## 8. Segurança (checklist)
- [ ] A chave aparece só na resposta do `POST /settings/mcp-keys`. Nunca é logada nem guardada, só o hash.
- [ ] `GET /settings/mcp-keys` não devolve o hash.
- [ ] O `userId` das tools vem só da linha da chave, nunca da entrada do tool.
- [ ] O BFF repassa `authorization` só em `/api/mcp`. As outras rotas continuam sem esse header.
- [ ] `/mcp` é a única rota nova fora do guard de sessão. `/settings/mcp-keys` continua no guard.
- [ ] A chave de outro usuário dá 404 no `DELETE`.
- [ ] O `save_job` não faz fetch nem chama a LLM (sem SSRF novo). A URL só passa pelo `JobSourceResolver`.
- [ ] Os limites de corpo continuam: 1 MB no BFF, 512 kb no Nest, `rawText` até 20k caracteres.

## 9. Ordem de implementação
1. Pré-requisito: decidir o destino de `fix/caddy-ip-cert` (terminar e fazer o merge antes, ou trazer o ajuste para esta feature) e criar `feature/mcp-server` a partir do `develop` atualizado.
2. Modelo e migration `mcp_keys`.
3. `create()` com o ator e `savedByAi` no `list()`.
4. Chaves: service, controller, erros.
5. Servidor MCP: dependência do SDK, guard, controller, tools.
6. BFF (`authorization` em `/api/mcp`).
7. Web: tipo `savedByAi` e o ícone na tabela; card em `/settings`.
8. Docs: PRD, CLAUDE.md ("Done so far" com o RF17).
9. Produção (D11), depois do merge em `main` e do deploy.

### Roteiro de teste manual
1. Em `/settings`, criar a chave "Claude Code". A chave aparece uma vez; depois de recarregar, a lista mostra nome, `…last4`, criação e "Nunca usada".
2. `curl -X POST localhost:3000/api/mcp` sem header → `401`. Com uma chave inventada → `401`. `GET /api/mcp` → `405`.
3. `claude mcp add --transport http shiori http://localhost:3000/api/mcp --header "Authorization: Bearer <chave>"`. Em `/mcp`, aparecem as duas tools.
4. Pedir ao Claude Code para salvar uma vaga (link + dados). A vaga aparece na tabela em "Salva", com o ícone de robô; a timeline mostra o robô e "Claude Code". `lastUsedAt` foi preenchido.
5. Salvar de novo a mesma vaga (com outro parâmetro de rastreamento na URL) → `duplicate: true` com o mesmo id; nenhuma linha nova.
6. `save_job` com `company: "   "` ou `deadline: "amanhã"` → `isError` com `invalid_body`; com `seniority: "staff"` → `isError` do SDK. URL `ftp://…` → `invalid_url`.
7. `list_saved_jobs`: só as salvas não expiradas, prazo mais próximo primeiro, as sem prazo no fim; a do passo 4 com `savedByAi: true`.
8. Mudar o status da vaga do passo 4 para "Aplicada": o ícone continua.
9. Com um segundo usuário, a chave dele só lista as vagas dele, e o `DELETE` da chave do primeiro dá 404.
10. Revogar a chave → a próxima chamada dá `401`; a vaga do passo 4 continua marcada.
11. Criar uma chave, trocar a senha em `/settings`: a chave some da lista e a próxima chamada com ela dá `401`.
12. Importar uma vaga pela UI: sem ícone, ator "Você" (o `create()` sem ator não mudou).
13. Produção: conector personalizado no claude.ai com a URL e a chave em "Request headers" (D11), listar e salvar uma vaga. Se o campo não aparecer, repetir os passos 3–4 com o Claude Code apontando para a URL de produção.

## 10. Evoluções futuras
- Mais tools: mudar status (pela `transition()`, ator `mcp`, com a proteção das decisões manuais), detalhes e timeline de uma vaga.
- OAuth (plugin oauth-provider do Better Auth), se algum cliente exigir.
- Mostrar o nome da chave no hover do ícone da tabela.

## 11. Mudanças no PRD e no CLAUDE.md
- PRD §6: `GET /settings/mcp-keys` devolve `serverUrl`; o `401` do `/mcp` tem `reason: 'invalid_mcp_key'`; o `405` leva `Allow: POST`; erros `404 mcp_key_not_found`; a coluna da lista do `GET /applications` inclui `savedByAi`; o resultado `isError` dos tools com `invalid_body`/`invalid_url`.
- PRD §10: a linha de `/settings` inclui as chaves do MCP; a lista de candidaturas tem o ícone "Salva via IA".
- CLAUDE.md: RF17 em "Done so far" (com o link para este plano); `mcp/` na lista de módulos; nas regras do BFF, o `authorization` só em `/api/mcp`; na seção de auth, o `/mcp` fora do guard de sessão e autenticado pela chave.
