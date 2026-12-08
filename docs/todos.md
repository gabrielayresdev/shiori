# Lista de tarefas: plano de implementação (RF11)

> **RF16 mudou parte disto:** marcar uma tarefa conta no gráfico de atividade, então marcar e desmarcar chamam `router.refresh()` (D12), e remover uma tarefa feita só a esconde. Ver RF16 no PRD.

> Plano da lista de tarefas global na `/`, entre o gráfico de atividade e a tabela.
> Complementa o [PRD](PRD.md) (§3, §5, §6, §10). Onde este documento diverge do PRD, a divergência foi decidida na discussão de 30/11/2026 e está listada em [Mudanças no PRD](#11-mudanças-no-prd-e-no-claudemd). Principais mudanças: "Limpar concluídas" pede confirmação (D6) e esconde as feitas em vez de apagá-las (D5, revisto em 01/12/2026); o card tem altura máxima com rolagem (D10).

---

## 1. Escopo
**Dentro:**
- tabela `todos` e as rotas `GET /todos`, `POST /todos`, `PATCH /todos/:id`, `DELETE /todos/:id`, `POST /todos/hide-done`;
- card na `/` com input "Nova tarefa" (Enter adiciona), checkbox para marcar e desmarcar, botão de remover, as feitas riscadas no fim e "Limpar concluídas" com confirmação.

**Fora:** editar o título, ligar uma tarefa a uma candidatura, prazo, prioridade, reordenar arrastando, contar tarefas no gráfico de atividade.

## 2. Decisões
| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Módulo | `api/src/todos/` (module, controller, service, schema), registrado no `AppModule`. O service usa o `PrismaClient` direto. | Organização por feature, sem repository layer (`CLAUDE.md`). |
| D2 | Modelo | `Todo` como no PRD §5: `id` serial, `userId` com relação a `User` e `onDelete: Cascade`, `title`, `done` (default `false`), `createdAt` timestamptz, `@@index([userId])`. O limite de 1–200 caracteres fica no Zod, não no banco. | PRD §5. Mesmo padrão dos outros campos de texto. |
| D3 | Ordenação | `orderBy: [{ done: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }]` no `GET`. O client reaplica o mesmo comparador (`sortTodos` em `web/lib/todos.ts`) depois de cada mudança local. | Pendentes primeiro, cada grupo na ordem de criação. O `id` desempata tarefas criadas no mesmo instante. |
| D4 | Dono | Todas as queries filtram por `userId`. `PATCH` usa `updateMany({ where: { id, userId } })` e depois lê a linha; `DELETE /todos/:id` usa `deleteMany`. `count === 0` lança `TodoNotFoundError` (`404 { reason: 'todo_not_found' }`). | Uma tarefa de outro usuário dá 404 como se não existisse, sem consulta a mais. |
| D5 | Limpar concluídas | `POST /todos/hide-done` → `updateMany({ where: { userId, done: true, hiddenAt: null }, data: { hiddenAt: now } })` → `204`. O `GET` filtra `hiddenAt: null`. As escondidas não são apagadas. (Revisto em 01/12/2026: antes era `DELETE /todos?done=1` com `deleteMany`.) | Decisão do usuário: limpar só tira da vista, o histórico fica no banco. |
| D6 | Confirmação | "Limpar concluídas" troca, no lugar, para "Limpar N concluídas?" com "Limpar" e "Cancelar". O botão só aparece quando há alguma feita. | Decisão do usuário: a tela não tem como mostrar as escondidas de volta. |
| D7 | Sem edição | O `PATCH` aceita só `{ done: boolean }` (objeto estrito). | Decisão do usuário. Segue o PRD. |
| D8 | Otimismo | Marcar, remover e limpar mudam a lista local na hora e chamam o BFF. Em erro, voltam ao estado anterior e mostram a mensagem no card (um 404 é a exceção: remover já atingiu o objetivo e não mostra erro; marcar tira a tarefa da lista e mostra a mensagem). Só o último clique numa tarefa pode desfazer o seu estado. Criar espera a resposta (precisa do `id` real): o input fica desabilitado enquanto isso e é limpo no sucesso. Um 401 vai para `/login`. | PRD §10. Evita marcar uma tarefa sem `id` e bloqueia o Enter duplo. |
| D9 | Toggle idempotente | O client manda o `done` desejado, não "inverta". | Cliques rápidos: o último vale, sem corrida no servidor. |
| D10 | Tamanho do card | A lista fica numa área com `max-h-80` e `overflow-y-auto`. O input e as ações ficam fora dela, sempre visíveis. | Decisão do usuário: não empurra a tabela para baixo. |
| D11 | Carregamento na `/` | Um `<Suspense>` próprio (`TodosSection`) entre o do gráfico e o da lista, os três em paralelo. Se der erro, mostra uma mensagem curta só no card. | Mesmo padrão do RF10: uma falha não derruba a página. |
| D12 | Sem refresh | Nenhuma mudança chama `router.refresh()`. | PRD §10: as tarefas não afetam a tabela nem o gráfico. |
| D13 | Título | `text(1, 200)` (sanitiza NUL e surrogates, faz trim). No client, o input tem `maxLength={200}` e ignora o Enter se o título, depois do trim, estiver vazio. | Zod em toda fronteira. Mesma regra dos dois lados. |

## 3. Fluxo
```
/ (Server) ─┬─ <Suspense> ActivitySection (como hoje)
            ├─ <Suspense> TodosSection: apiFetch('/todos') → <TodoList initial={todos}>
            └─ <Suspense> ApplicationsList (como hoje)

TodoList (client, estado local)
  Enter no input  → POST   /api/todos            → insere a resposta, ordena
  checkbox        → PATCH  /api/todos/:id {done}  (otimista, rollback em erro)
  remover         → DELETE /api/todos/:id         (otimista, rollback em erro)
  limpar (confirm)→ POST   /api/todos/hide-done   (otimista, rollback em erro)
```

## 4. Modelo de dados
Migration nova `todos` (`npm run db:migrate -- --name todos`):

```prisma
model Todo {
  id        Int      @id @default(autoincrement())
  userId    String   @map("user_id")
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  // 1–200 characters, validated by Zod.
  title     String
  done      Boolean  @default(false)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz
  hiddenAt  DateTime? @map("hidden_at") @db.Timestamptz // migration todos_hidden_at (D5)

  @@index([userId])
  @@map("todos")
}
```
`User` ganha `todos Todo[]`.

## 5. API
| Método | Rota | Corpo / query | Resposta |
|---|---|---|---|
| `GET` | `/todos` | — | `{ todos: [{ id, title, done, createdAt }] }` na ordem do D3 |
| `POST` | `/todos` | `{ title }` | `201 { todo }` |
| `PATCH` | `/todos/:id` | `{ done }` | `{ todo }` |
| `DELETE` | `/todos/:id` | — | `204` |
| `POST` | `/todos/hide-done` | — | `204` (esconde as feitas, D5) |

Erros: `400 { reason: 'invalid_body' }` (corpo ou `:id` inválido), `404 { reason: 'todo_not_found' }` (não existe, é de outro usuário ou foi escondida). O BFF já cobre as rotas (`/api/todos…`).

## 6. Backend (`api/src/todos/`)
- `todos.schema.ts`: `CreateTodoSchema` (`{ title: text(1, 200) }`), `UpdateTodoSchema` (`z.strictObject({ done: z.boolean() })`), e `TodoIdSchema` (como `ApplicationIdSchema`). O helper `text()` sai de `applications.schema.ts` para `common/text.ts` para ser compartilhado.
- `todos.service.ts`: `list`, `create`, `setDone`, `remove`, `hideDone`, todos recebendo `userId`. `select` só com `id, title, done, createdAt`.
- `todos.controller.ts`: `@Controller('todos')`, fino, `@Session()` + `ZodValidationPipe`. `@HttpCode(204)` no `DELETE` e no `hide-done`.
- `common/errors.ts`: `TodoNotFoundError` (404, `todo_not_found`).

## 7. Frontend
- `web/lib/todos.ts`: tipo `Todo` e `sortTodos` (D3).
- `web/lib/labels.ts`: `TODO_ERROR_LABEL` / `todoErrorMessage` (`todo_not_found` → "Esta tarefa não existe mais. Recarregue a página.", `invalid_body` → "Tarefa inválida.", `UPSTREAM_UNAVAILABLE`, `PAYLOAD_TOO_LARGE` e o genérico) e `TODOS_LOAD_ERROR`.
- `web/components/todo-list.tsx` (client), dentro de um `Card` do shadcn com o título "Tarefas":
  - `Input` "Nova tarefa" no topo;
  - lista com `Checkbox` + título (riscado e `text-muted-foreground` quando feita) + botão de ícone "Remover tarefa" (`aria-label`), com `max-h-80 overflow-y-auto` (D10);
  - estado vazio: "Nenhuma tarefa.";
  - rodapé: "Limpar concluídas" com a confirmação inline do D6; mensagem de erro (`role="alert"`) abaixo.
- `web/app/(app)/page.tsx`: `TodosSection` com `<Suspense>` próprio entre o gráfico e a lista (D11).

## 8. Segurança (checklist)
- [ ] Toda query de `todos` filtra por `userId` da sessão; id de outro usuário dá 404.
- [ ] `POST /todos/hide-done` só preenche `hidden_at`, nunca apaga.
- [ ] `PATCH`/`DELETE /todos/:id` numa tarefa escondida dá 404 (nem reaparece pendente, nem é apagada).
- [ ] Título sanitizado e limitado a 200 caracteres no servidor.
- [ ] Nenhuma rota nova fora do guard global.

## 9. Ordem de implementação
Branch `feature/todos` a partir de `develop`. Um commit por passo, cada um passando no `.githooks/checks.sh`:
1. `feat(api): add todos model and endpoints`: schema Prisma + migration, `text()` em `common/text.ts`, módulo `todos/`, `TodoNotFoundError`, `AppModule`.
2. `feat(web): add todo list to the home page`: lib, labels, componente e página.
3. `docs: record todo list decisions for RF11`:
   - este plano;
   - PRD §3, §6 e §10 (ver §11);
   - `CLAUDE.md`: módulo `todos/` e RF11 em "Done so far".

### Roteiro de teste manual
1. `npm run db:migrate` e subir o db, a API e o web.
2. Usuário sem tarefas: o card aparece entre o gráfico e a tabela, com o input e "Nenhuma tarefa.". Não há "Limpar concluídas".
3. Criar "A", "B" e "C" com Enter: aparecem nessa ordem e o input é limpo. Enter com o input vazio ou só com espaços não faz nada. Um Enter duplo rápido cria uma tarefa só.
4. Marcar "A": vai para o fim, riscada. Desmarcar: volta para o topo (antes de "B"). Recarregar a página mantém a ordem.
5. Remover "B": some e não volta ao recarregar.
6. Marcar "A" e "C": "Limpar concluídas" → "Limpar 2 concluídas?". Cancelar não muda nada. Limpar tira as duas da lista, elas não voltam ao recarregar, e continuam no banco com `hidden_at` preenchido.
7. Criar umas 20 tarefas: o card rola por dentro e a tabela não desce mais.
8. Com a API parada, marcar uma tarefa: ela volta ao estado anterior e aparece o erro. Subir a API de novo.
9. Pelo BFF com o cookie:
   - `POST /api/todos` com `{ "title": "" }` ou 201 caracteres dá 400;
   - `PATCH /api/todos/1` com `{ "title": "x" }` dá 400;
   - `PATCH`/`DELETE /api/todos/:id` de uma tarefa escondida dá 404;
   - um segundo usuário recebe 404 no `PATCH`/`DELETE` de uma tarefa do primeiro e `todos: []` no `GET`.
10. Mudar um status de candidatura: o gráfico não conta as tarefas, e a lista de tarefas não é recarregada.
11. No mobile (DevTools), o card ocupa a largura e os botões têm área de toque suficiente.
12. Rodar `.githooks/checks.sh web api`.

## 10. Evoluções futuras
- Editar o título inline.
- Ligar uma tarefa a uma candidatura (aparecendo também na linha expandida).
- Prazo e lembrete.

## 11. Mudanças no PRD e no CLAUDE.md
- **PRD §3 RF11:** "Limpar concluídas" pede confirmação e só aparece quando há tarefas feitas; o card tem altura máxima e rola por dentro.
- **PRD §5 e §6 (01/12/2026):** coluna `hidden_at`; "Limpar concluídas" virou `POST /todos/hide-done`, que esconde em vez de apagar.
- **PRD §10 "Lista de tarefas":** criar espera a resposta do servidor; marcar, remover e limpar são otimistas, com rollback em erro (D8).
- **CLAUDE.md:** `todos/` na lista de módulos Nest. "Done so far" ganha RF11, com link para `docs/todos.md`.
