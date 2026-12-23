# Detalhes, timeline e mudança de status — plano de implementação (RF06 + RF07)

> Plano da linha expansível da lista (detalhes + timeline) e da mudança de status pela `transition()`.
> Complementa o [PRD](PRD.md) (§3, §6, §9, §10) e as issues #2 (RF07) e #3 (RF06). Onde este documento diverge do PRD, a divergência foi decidida na discussão de 29/11/2026 e está listada em [Mudanças no PRD](#11-mudanças-no-prd-e-no-claudemd).

---

## 1. Escopo

**Dentro:**
- **RF07**: `TRANSITIONS`, `transition()` (única escrita de `status`/`last_event_at`/`applied_at`) e `POST /applications/:id/transitions`.
- **RF06**: `GET /applications/:id` (detalhes, texto da vaga e eventos); linha expansível na tabela e card expansível no mobile; timeline; ação de mudar status com anotação.
- A tela para ler o texto salvo da vaga (`raw.text`), prevista no D1 de [job-import.md](job-import.md).

**Fora:**
- `PATCH /applications/:id` (editar campos): nenhum RF exige ainda. O RF18 abriu esse PATCH só para o `deadline` ([step-dates.md](step-dates.md)).
- Desfazer uma transição (ver [§10](#10-evoluções-futuras)).
- O "ver detalhes" do `metadata` na timeline (hoje ele só guarda `{ source }`). O `metadata` nem é enviado ao front.
- Mudar o status sem expandir a linha.
- Atores não-`user` de verdade: só a regra de proteção fica pronta.

---

## 2. Decisões tomadas

| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Dados da linha expandida | `GET /applications/:id` ao expandir → `{ application, events }`, com os eventos do mais recente ao mais antigo. Substitui o `GET /applications/:id/events` do PRD §6 | Uma chamada por expansão; a lista continua leve; o texto da vaga (até 20k) fica fora da lista |
| D2 | Atualizar depois de uma transição | `router.refresh()` para a lista + refetch do `GET /:id` para a área expandida. A linha pode mudar de grupo ou sumir, se sair do filtro ativo | Ordem, filtros e flags sempre vêm do servidor, sem estado duplicado no client |
| D3 | UI da ação | Select só com as transições válidas a partir do status atual + anotação opcional + botão "Salvar" | Não existe desfazer; o passo de confirmação evita clique errado |
| D4 | Expansão | Várias linhas abertas ao mesmo tempo (padrão do TanStack); estado por id, que se mantém no `router.refresh()` | Ajuda a comparar vagas |
| D5 | Concorrência | Na transação: lê a candidatura, valida e faz `updateMany where { id, status: from, lastEventAt: <lido> }`. Se `count = 0`, lança `InvalidTransitionError` e a transação é desfeita. O `lastEventAt` cobre `interview → interview`, em que o status não muda | Duplo clique ou duas abas não geram dois eventos, sem SQL cru nem lock explícito |
| D6 | Erros | `404 { reason: 'application_not_found' }` (inexistente ou de outro usuário), `422 { reason: 'invalid_transition' }`, `400 { reason: 'invalid_body' }` (corpo ou `:id` inválido) | Mesmo padrão de códigos; não colide com o `not_found` do `/extract` |
| D7 | `applied_at` | Hoje em `America/Sao_Paulo` (`todayInAppTz`) ao entrar em `applied` | `applied` só é alcançável a partir de `saved`, então é gravado uma vez |
| D8 | Proteção de decisão manual | Um ator não-`user` saindo de `rejected`/`offer` recebe `invalid_transition` se o último evento que levou ao status atual tem `actor_type = 'user'` | Regra do PRD §9; no MVP só há o ator `user`, mas a regra fica pronta |
| D9 | Nota | Opcional, até 10000 caracteres, `sanitizeText` + trim; vazia vira `null` | Mesmo padrão do `CreateApplicationSchema` |
| D10 | Ator na timeline | `actor_type = 'user'` aparece como "Você" (a candidatura é sempre do próprio usuário); os outros mostram o `actor_name`. Ícone de pessoa ou de robô | PRD §10 |
| D11 | `TRANSITIONS` | Em `api/src/applications/application.constants.ts`, espelhado em `web/lib/job-data.ts` só para montar o select | Mesmo esquema do `STATUSES`; quem decide é o servidor |
| D12 | `interview → interview` | No select aparece como "Nova entrevista" | Deixa claro que repetir o status é intencional |
| D13 | Layout visível | A área expandida só é montada no layout visível (tabela a partir de `md`, card abaixo), por um `useMediaQuery(TABLE_MIN_WIDTH)` | Tabela e cards renderizam a mesma candidatura; sem isso, cada expansão faria dois fetches |
| D14 | Mesmo instante | `transition()` e `create()` usam um único `now` do relógio da API para `last_event_at` e `events.created_at` | A "última atualização" da lista bate com o evento mais recente da timeline |

---

## 3. Fluxo

```
Clique na linha (ou no chevron)
  └─ expande → <ApplicationDetail id> monta no layout visível
        └─ GET /api/applications/:id  (BFF → Nest)
              ├─ 200 → detalhes | texto da vaga | ação de status | timeline
              ├─ 404 → "Candidatura não encontrada" (removida em outra aba)
              └─ erro → mensagem + "Tentar de novo"

Mudar status: escolhe "para" + nota → Salvar (desabilitado enquanto envia)
  └─ POST /api/applications/:id/transitions { to, note? }
        ├─ 201 → refetch do GET /:id + router.refresh()
        ├─ 422 invalid_transition → mensagem + refetch (o status mudou em outro lugar)
        ├─ 404 → mensagem
        └─ 401 → /login
```

---

## 4. Modelo de dados

Nenhuma migration. As colunas (`status`, `applied_at`, `last_event_at`, `raw`) e o índice `events (application_id, created_at desc)` já existem desde o RF04.

---

## 5. API

### `GET /applications/:id`

`:id` validado por Zod: inteiro, 1 a 2 147 483 647 (o `int4` do Postgres; acima disso o Prisma lançaria um erro e responderia 500). Inválido → `400 invalid_body`. Filtra por `userId` → `404 application_not_found`.

```jsonc
{
  "application": {
    "id": 12, "company": "…", "title": "…", "status": "applied",
    "seniority": "mid", "contract": "clt", "location": "São Paulo, SP", "remote": "hybrid",
    "stack": ["TypeScript", "React"],
    "deadline": "2026-12-10",          // YYYY-MM-DD ou null
    "appliedAt": "2026-11-29",         // YYYY-MM-DD ou null
    "notes": "…",                      // ou null
    "url": "https://…",
    "rawText": "…",                    // raw.text ou null
    "createdAt": "…", "lastEventAt": "…",
    "stale": false, "expired": false
  },
  "events": [
    { "id": 30, "fromStatus": "saved", "toStatus": "applied",
      "actorType": "user", "actorName": "<user id>", "note": "…", "createdAt": "…" }
  ]
}
```

Sem `metadata`, `source`, `externalId` nem `userId`.

### `POST /applications/:id/transitions`

Corpo `{ to: Status, note?: string }` (D9). Ator `{ type: 'user', name: session.user.id }`.

| Status | Quando |
|---|---|
| `201 { event }` | Transição feita (mesmo formato de evento do `GET /:id`) |
| `400 { reason: 'invalid_body' }` | Corpo ou `:id` inválido |
| `404 { reason: 'application_not_found' }` | Não existe ou é de outro usuário |
| `422 { reason: 'invalid_transition' }` | Fora do `TRANSITIONS`, status mudou no meio (D5) ou decisão manual protegida (D8) |

---

## 6. Backend

### 6.1 Constantes

`application.constants.ts` ganha o mapa do PRD §9:

```ts
export const TRANSITIONS: Record<Status, readonly Status[]> = {
  saved: ['applied', 'rejected'],
  applied: ['in_process', 'interview', 'offer', 'rejected'],
  in_process: ['interview', 'offer', 'rejected'],
  interview: ['in_process', 'interview', 'offer', 'rejected'],
  offer: ['rejected'],
  rejected: ['in_process'],
};
// Statuses a non-user actor can't leave when the user set them (PRD §9).
export const MANUAL_DECISIONS: readonly Status[] = ['rejected', 'offer'];
```

### 6.2 Erros novos (`common/errors.ts`)

- `ApplicationNotFoundError`: 404, `application_not_found`.
- `InvalidTransitionError`: 422, `invalid_transition`. A mensagem (só para log) diz `from → to` e o motivo.

### 6.3 `transition()` (`ApplicationsService`)

Um método do service, sem classe nova (só há uma implementação):

```ts
type Actor = { type: ActorType; name: string };

transition(
  appId: number,
  to: Status,
  actor: Actor,
  opts: { note?: string; metadata?: Prisma.InputJsonValue; userId: string | null },
): Promise<Event>
```

`opts.userId` restringe a busca ao dono e é obrigatório: `null` (sem filtro) só para atores de sistema que já têm um id confiável, e precisa ser escrito explicitamente. Numa `$transaction`:

1. `findFirst({ where: { id: appId, userId }, select: { status, lastEventAt } })` → `null` → `ApplicationNotFoundError`.
2. `to` fora de `TRANSITIONS[from]` → `InvalidTransitionError`.
3. Se `actor.type !== 'user'` e `from` está em `MANUAL_DECISIONS`: busca o último evento com `toStatus = from`; se o `actorType` dele for `user` → `InvalidTransitionError` (D8).
4. `now = new Date()`; `updateMany({ where: { id: appId, status: from, lastEventAt }, data: { status: to, lastEventAt: now, appliedAt: to === 'applied' ? todayInAppTz(now) : undefined } })`. Com `count === 0` → `InvalidTransitionError` (D5).
5. `insertEvent(tx, { applicationId, fromStatus: from, toStatus: to, actorType, actorName, note, metadata, createdAt: now })`. O `NewEvent` de `events.ts` ganha o `createdAt?` opcional (D14).

Atualizar o comentário de `events.ts` ("later, by transition()") e o do `schema.prisma` no campo `status`, se preciso.

### 6.4 Detalhe (`ApplicationsService.findOne(userId, id)`)

`findFirst({ where: { id, userId }, select: {…, events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: {…sem metadata} } } })`. Converte `deadline`/`appliedAt` para `YYYY-MM-DD` (mesma conversão da lista: extrair um helper `toDateString` em vez de repetir), `rawText = raw?.text ?? null` (ler com um type guard: `raw` é `Json`) e soma `flags(row, now)`.

O desempate por `id` cobre eventos gravados no mesmo milissegundo.

### 6.5 Controller e schemas

- `applications.schema.ts`: `ApplicationIdSchema` (para o `@Param('id')`) e `TransitionSchema { to: z.enum(STATUSES), note: text(0, 10000).optional() → null se vazia }`.
- `applications.controller.ts`: `@Get(':id')` e `@Post(':id/transitions')`, finos, com `ZodValidationPipe` no `@Param('id')` e no `@Body`. O `POST` devolve `{ event }` (status 201, o padrão do Nest para `@Post`).

---

## 7. Frontend

### 7.1 Tipos e labels

- `web/lib/job-data.ts`: `TRANSITIONS` espelhado (comentário "Mirrors …, change both"), `ApplicationDetail`, `TimelineEvent`, `ActorType`, `MAX_TRANSITION_NOTE = 10000`.
- `web/lib/labels.ts`:
  - `TRANSITION_OPTION_LABEL(from, to)`: `STATUS_LABEL[to]`, ou "Nova entrevista" para `interview → interview` (D12);
  - `TRANSITION_ERROR_LABEL` + `transitionErrorMessage()`, com o mesmo formato do `extractErrorMessage`: `invalid_transition` ("Essa mudança não é permitida a partir do status atual. Os dados foram atualizados."), `application_not_found`, `invalid_body`, `UPSTREAM_UNAVAILABLE`, `PAYLOAD_TOO_LARGE`;
  - `USER_ACTOR_LABEL = 'Você'`.
- `web/lib/use-media-query.ts`: um `useSyncExternalStore` sobre `matchMedia` (D13). No servidor, o snapshot é `false`; nada expandido é renderizado no SSR, então não há diferença na hidratação.

### 7.2 Tabela (`applications-table.tsx`)

- Adicionar `rowExpandingFeature` às `features` e `getRowCanExpand: () => true` no `useTable`. Não é preciso `createExpandedRowModel` (não há sub-linhas).
- Nova primeira coluna com um botão chevron (`aria-expanded`, `aria-label` "Mostrar detalhes"/"Ocultar detalhes"), que chama `row.getToggleExpandedHandler()`.
- O clique na linha inteira também alterna (`onClick` no `<TableRow>`, `cursor-pointer`). Controles internos (link externo, chevron) chamam `stopPropagation`, para não alternar duas vezes nem expandir ao abrir a vaga.
- `renderRow` devolve um fragmento: a linha + um `<TableRow>` com um `<TableCell colSpan={columns.length}>` contendo `<ApplicationDetail>` quando `row.getIsExpanded()` e o layout é a tabela (D13).
- O card (`ApplicationCard`) recebe `expanded` e `onToggle` do mesmo `row` (o estado é o mesmo da tabela). Um botão "Detalhes" (chevron) no card alterna, e o `<ApplicationDetail>` aparece empilhado abaixo, quando o layout é o de cards.

### 7.3 `components/application-detail.tsx` (client)

- Busca `GET /api/applications/:id` ao montar, com estados de loading, erro (com "Tentar de novo") e 404. No 401, faz `router.push('/login')`, como nos outros forms.
- Layout: `grid md:grid-cols-[1fr_1fr]` (no mobile, empilhado).
  - **Esquerda, detalhes** (`<dl>`): senioridade, contrato, local, modelo, stack (badges `outline`), prazo, aplicada em, link da vaga e notas (`whitespace-pre-wrap`). Campos vazios ficam ocultos; sem nada, mostra "Sem detalhes".
  - **Texto da vaga:** `<details><summary>Descrição da vaga</summary>…</details>`, com `whitespace-pre-wrap`, `max-h` e scroll. Só aparece se houver `rawText`. É texto puro, renderizado pelo React, sem `dangerouslySetInnerHTML`.
  - **Ação:** `<StatusChangeForm>` (§7.4). Omitida se não houver transição possível (não acontece com o mapa atual, mas o componente não supõe isso).
  - **Direita, timeline:** `<Timeline events now>`.
- `now` = `Date.now()` no momento em que o fetch termina (o componente só renderiza no client).

### 7.4 `components/status-change-form.tsx`

- `react-hook-form` + Zod: `{ to: z.enum(STATUSES), note: z.string().trim().max(10000, '…') }`. O select usa o `Select` do shadcn já usado no `job-form.tsx`, com as opções de `TRANSITIONS[current]`; não há valor inicial, e "Salvar" fica desabilitado até escolher.
- Envio: `fetch('/api/applications/:id/transitions', { method: 'POST', … })`; botão desabilitado enquanto envia. No sucesso: limpa o form, chama `onChanged()` (refetch do detalhe) e `router.refresh()` (D2). No erro: `transitionErrorMessage()`; no `invalid_transition`, também chama `onChanged()`, para a tela mostrar o status atual.

### 7.5 `components/timeline.tsx`

Lista vertical (`<ol>`) com linha e marcador por item: badge do status (`STATUS_BADGE_CLASS`), `<time title={formatDateTime}>` com `relativeTime`, ícone (`User` do lucide para `user`, `Bot` para os outros), "Você" ou `actorName`, e a nota em `whitespace-pre-wrap`. O evento inicial (sem `from`) aparece como "Salva".

---

## 8. Segurança (checklist)

- [ ] `GET /:id` e `POST /:id/transitions` filtram por `userId`; a candidatura de outro usuário responde 404, nunca 403.
- [ ] Nada além da `transition()` escreve `status`, `last_event_at` ou `applied_at` (conferir com `grep -rn "status:\|lastEventAt\|appliedAt" api/src`).
- [ ] `:id` e corpo validados por Zod; a nota passa pelo `sanitizeText`.
- [ ] O texto da vaga e as notas são renderizados como texto, sem HTML.
- [ ] O `GET /:id` não devolve `metadata`, `userId` nem `externalId`.
- [ ] O `POST` passa pelo BFF (cookie + `origin`); nenhuma rota nova no Next além do catch-all.

---

## 9. Ordem de implementação

Branch `feature/applications-detail` a partir de `develop`. Um commit por passo, cada um passando no `.githooks/checks.sh`:

1. `feat(api): add status transitions and application detail`: `TRANSITIONS`, erros, `transition()`, `createdAt` no `insertEvent`, `GET /applications/:id`, `POST /applications/:id/transitions`.
2. `feat(web): expand application rows with details, timeline and status change`: tipos, `useMediaQuery`, tabela/card expansíveis, `ApplicationDetail`, `Timeline`, `StatusChangeForm`, labels.
3. `docs: record detail and transition decisions`: este plano, PRD, CLAUDE.md (§11) e um comentário nas issues #2 e #3 com o D1.

(Os passos de API e de web foram agrupados: cada metade sozinha é pequena, e o form de status não faz sentido sem a área expandida.)

### Roteiro de teste manual (antes do "ready for main")

1. Expandir uma linha `saved`: detalhes, "Descrição da vaga" (se houver texto) e timeline com "Salva · Você".
2. `saved → applied` com nota: o badge muda, "última atualização" vira "agora", a timeline mostra o evento com a nota no topo; no banco, `applied_at` = hoje (SP) e `last_event_at` = `events.created_at`.
3. `applied → interview → interview` ("Nova entrevista") → `offer` → `rejected` → `in_process`: o select só oferece as opções do mapa em cada passo.
4. Pelo terminal, pelo BFF com o cookie: `POST {to:'offer'}` numa `saved` → 422 e nada gravado; id de outro usuário → 404; `id=abc` e `id=99999999999` → 400; nota com 2001 caracteres → 400.
5. Duas abas na mesma candidatura: mudar o status em uma e tentar outra transição já inválida na segunda → 422, e a área se atualiza.
6. Com o filtro `status=saved` ativo, mudar uma para `applied` → a linha some da lista.
7. Uma `applied` marcada como "Sem resposta" (ajustar o `last_event_at` no banco) → depois de uma transição, o badge some.
8. Mobile (< 768 px): o card expande com detalhes, ação e timeline empilhados; o DevTools mostra um só fetch por expansão.
9. Clicar no link externo da linha abre a vaga sem expandir.

---

## 10. Evoluções futuras

- **Desfazer a última transição:** hoje um clique errado (ex.: `saved → rejected`) não tem volta. Uma opção é um evento compensatório feito pela `transition()` com uma flag `undo`, permitido só para o último evento do próprio usuário e dentro de alguns minutos.
- **Editar os outros campos** (`PATCH /applications/:id`, que desde o RF18 aceita só o `deadline`; ver [step-dates.md](step-dates.md)), começando pelas notas, que hoje só são escritas na importação.
- **"Ver detalhes" do `metadata`** na timeline, quando houver automações gravando algo útil nele.
- **Mudança rápida de status** direto da linha, sem expandir, se o uso mostrar que faz falta.

---

## 11. Mudanças no PRD e no CLAUDE.md

Aplicar no último commit (§9, passo 3):

- **PRD §6:** `GET /applications/:id/events` vira `GET /applications/:id` com `{ application, events }` (D1); erros do `POST /:id/transitions` (D6) e a resposta `{ event }`.
- **PRD §10, lista:** detalhes e eventos carregados ao expandir pelo `GET /:id` (D1); texto da vaga recolhível; ação com select + nota + Salvar (D3); "ver detalhes" do `metadata` fora do MVP.
- **PRD §9:** nota de que `last_event_at` e `events.created_at` usam o mesmo instante (D14) e de que a concorrência é resolvida pelo `updateMany` condicional (D5).
- **CLAUDE.md:** "Done so far" + RF06–RF07, apontando para este documento; na regra da `transition()`, "which `transition()` will reuse" passa a "which `transition()` also uses".
- **Issue #3:** comentar a decisão D1 (o checklist pede que ela seja registrada).
