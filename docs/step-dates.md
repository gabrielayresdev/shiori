# Data da etapa — plano de implementação (RF18)

> Plano para registrar a data de cada etapa do processo (ex.: "realizar testes: até 25/01", "entrevista com o gestor: 23/12") e para editar o prazo da vaga depois da importação.
> Complementa o [PRD](PRD.md) (§3, §5, §6, §9, §10) e o [plano de detalhes e status](applications-detail.md). Decidido na discussão de 18/12/2026; as mudanças no PRD estão em [§11](#11-mudanças-no-prd-e-no-claudemd).

---

## 1. Escopo

**Problema:** hoje o único prazo é o da vaga (`applications.deadline`), gravado só na importação. Depois de aplicar, não há onde registrar quando é a próxima etapa, e a coluna "Prazo" deixa de ajudar.

**Dentro:**
- Uma data por evento, com horário opcional, definida ao mudar o status.
- Editar ou limpar a data de um evento já existente, sem mudar o status.
- A coluna "Prazo", o destaque de "em breve" e o filtro "prazo nos próximos 7 dias" passam a usar a data da etapa atual nas candidaturas em andamento.
- Editar ou limpar o prazo da vaga (`PATCH /applications/:id`, só o `deadline`).

**Fora:**
- Lembretes, notificações e integração com agenda.
- Um alerta novo de "etapa vencida": o "sem resposta" (`stale`) já cobre a candidatura parada.
- Eventos sem mudança de status (uma "atualização" solta na timeline).
- Editar outros campos da candidatura (notas, empresa…).
- Datas de etapa no MCP (`list_saved_jobs` continua só com as `saved` e o prazo da vaga).

---

## 2. Decisões tomadas

| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Modelo | `events.due_date date` e `events.due_time time(0)`, os dois nulos por padrão. Horário sem data é recusado (Zod, e um `check` no banco). O horário é a hora de parede em `America/Sao_Paulo` (`APP_TIME_ZONE`), sem conversão | Horário opcional sem cuidar de fuso: o "hoje" do app já é dessa zona. Data e hora separadas deixam "só data" sem um horário falso |
| D2 | Na mudança de status | `POST /applications/:id/transitions` aceita `dueDate?` e `dueTime?`. A `transition()` repassa os dois ao `insertEvent()`, na mesma transação | Um só caminho para criar o evento; nada muda na validação de transições |
| D3 | Editar sem mudar status | `PATCH /applications/:id/events/:eventId { dueDate, dueTime }`; `dueDate: null` limpa os dois. Só eventos com `from_status` (o inicial tem o prazo da vaga, ver D4). Não cria evento e não escreve `status` nem `last_event_at` | Não conta no gráfico, não muda a "última atualização" nem o "sem resposta". A regra da `transition()` continua valendo: ela é a única que escreve status |
| D4 | Prazo da vaga | `PATCH /applications/:id { deadline }`; o schema é `strict`, só esse campo | Corrige uma importação em que a LLM errou ou não achou o prazo. Abre o PATCH previsto em `applications-detail.md` §10 sem ampliar o escopo |
| D5 | Prazo exibido | Calculado na consulta, nunca gravado: `saved` → prazo da vaga; `applied`, `in_process`, `interview`, `offer` → data do evento mais recente (pode ser nula); `rejected` → nenhum. A lista devolve `deadline` (o da vaga, como hoje) e `step: { date, time } \| null` (o do evento mais recente, só nos status em andamento); a tela escolhe qual mostrar por um helper | Mesmo padrão de `stale`/`expired`; sem valor desnormalizado para ficar dessincronizado. `deadline` mantém o sentido que o MCP e o `expired` usam |
| D6 | Filtro "próximos 7 dias" | `deadlineWithin` filtra pelo prazo exibido (D5), entre hoje e hoje + N, por uma subconsulta SQL que devolve ids (mesmo padrão do `q`) | O Prisma não filtra pelo "evento mais recente". Um `LATERAL` com `limit 1` é barato com o índice `(application_id, created_at desc)` |
| D7 | Ordenação | A ordenação padrão do RF05 não muda. Clicar em "Prazo" ordena pelo prazo exibido (data e, no empate, horário; sem horário vem antes) | A pedida foi ver e filtrar; reordenar os grupos é outra discussão |
| D8 | Destaque | "Em breve" (até `DEADLINE_SOON_DAYS`) vale para qualquer status com prazo exibido. Prazo vencido: `saved` continua `expired`; nos demais a data aparece apagada, sem badge | Evita um terceiro alerta (ver Fora) |
| D9 | UI do formulário de status | Abaixo da anotação: "Data da etapa (opcional)" (`<input type="date">`) e "Horário (opcional)" (`<input type="time">`, desabilitado sem data). Ajuda: "Prazo de um teste, dia de uma entrevista…" | Mesmo padrão nativo do campo de prazo do `job-form`; funciona bem no mobile |
| D10 | UI da timeline | Cada evento com data mostra uma linha "📅 25/01/2027" ou "23/12/2026 às 14:00" (ícone `CalendarClock`). Em eventos com `from`, um botão de lápis abre a edição inline (data, horário, "Salvar", "Remover data", "Cancelar"). Depois de salvar: refetch do `GET /:id` + `router.refresh()` | Edição onde a data aparece; o refresh atualiza a coluna e o filtro da lista |
| D11 | UI do prazo da vaga | Nos detalhes, "Prazo da vaga" sempre aparece (com "—" se vazio) e tem o mesmo lápis com edição inline | Mesmo componente de edição de data (`DateEditor`), sem o horário |
| D12 | Datas aceitas | Qualquer data válida `YYYY-MM-DD` (passadas também, para registrar algo que já aconteceu); horário `HH:MM` 00:00–23:59 | Não há regra de negócio que proíba datas passadas |
| D13 | Concorrência | O PATCH é um `update` simples: vale a última escrita. O evento é procurado com `{ id, applicationId, application: { userId } }` | Não mexe em status, então o `updateMany` condicional da `transition()` não é necessário |
| D14 | Erros | `404 { reason: 'application_not_found' }` (candidatura inexistente ou de outro usuário), `404 { reason: 'event_not_found' }` (evento inexistente, de outra candidatura ou inicial), `400 { reason: 'invalid_body' }` | Mesmo padrão do D6 de `applications-detail.md` |

---

## 3. Fluxo

```
Mudar status (detalhes)
  select "Em processo" + anotação "Realizar testes" + data 25/01/2027
  → POST /api/applications/12/transitions { to, note, dueDate: '2027-01-25' }
  → transition(): valida, atualiza status/last_event_at, insertEvent(... dueDate)
  → refetch GET /applications/12 + router.refresh()
  → lista: coluna Prazo = 25/01/2027 (destaque "em breve" a partir de 18/01)

Corrigir a data (timeline)
  lápis no evento → data 27/01/2027, horário 10:00 → Salvar
  → PATCH /api/applications/12/events/40 { dueDate: '2027-01-27', dueTime: '10:00' }
  → updateMany events where { id: 40, applicationId: 12, fromStatus not null, application.userId }
  → refetch + router.refresh(); "última atualização" e gráfico não mudam

Corrigir o prazo da vaga (detalhes)
  lápis em "Prazo da vaga" → 30/12/2026 → Salvar
  → PATCH /api/applications/12 { deadline: '2026-12-30' }
```

---

## 4. Modelo de dados

Migration `add_event_due_date`:

```prisma
model Event {
  // ...
  // RF18: date of this step (test deadline, interview day). Wall-clock in
  // APP_TIME_ZONE; due_time needs due_date (check constraint in the migration).
  dueDate DateTime? @map("due_date") @db.Date
  dueTime DateTime? @map("due_time") @db.Time(0)
}
```

SQL adicionado à mão na migration gerada:

```sql
alter table events add constraint events_due_time_needs_date
  check (due_time is null or due_date is not null);
```

As linhas existentes ficam com `null`; não há backfill.

O Prisma lê `time` como `Date` em `1970-01-01T…Z`. A API converte com um `toTimeString()` (`HH:MM`, de `toISOString().slice(11, 16)`) e grava com `new Date(\`1970-01-01T${time}:00Z\`)`, igual ao que já faz com `@db.Date`.

---

## 5. API

### `POST /applications/:id/transitions` (muda)

```ts
{ to, note?, assignments?, dueDate?: 'YYYY-MM-DD', dueTime?: 'HH:MM' }
```

`dueTime` sem `dueDate` → `400 invalid_body`. A resposta `{ event }` e o evento da timeline ganham `dueDate: string | null` e `dueTime: string | null`.

### `PATCH /applications/:id/events/:eventId` (novo)

```ts
{ dueDate: 'YYYY-MM-DD' | null, dueTime?: 'HH:MM' | null }
```

- `dueDate: null` limpa a data e o horário (o `dueTime` enviado é ignorado).
- `dueTime` omitido com uma data → grava sem horário (`null`): o form manda o estado inteiro.
- → `200 { event }` (mesmos campos da timeline). Erros no D14.

### `PATCH /applications/:id` (novo)

```ts
{ deadline: 'YYYY-MM-DD' | null }   // strict: outro campo → 400
```

→ `200 { application: { id, deadline } }`. Erros: `404 application_not_found`, `400 invalid_body`.

### `GET /applications` (muda)

- Cada item ganha `step: { date: string, time: string | null } | null`: a data do evento mais recente, só para `applied`, `in_process`, `interview` e `offer`, e só se esse evento tiver data.
- `deadlineWithin` passa a filtrar pelo prazo exibido (D5/D6).

### `GET /applications/:id` (muda)

Os eventos ganham `dueDate` e `dueTime`.

---

## 6. Backend

### 6.1 Constantes e helpers

- `application.constants.ts`: `STEP_STATUSES = ['applied', 'in_process', 'interview', 'offer'] as const` (status em que o prazo exibido é o da etapa).
- `applications.service.ts`: `toTimeString(date: Date | null)` ao lado do `toDateString`; `fromDateString`/`fromTimeString` para gravar (hoje o `create()` monta o `Date` inline; passa a usar o helper).

### 6.2 Schemas (`applications.schema.ts`)

```ts
const DueTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

TransitionSchema = z.object({ ...hoje, dueDate: z.iso.date().optional(), dueTime: DueTime.optional() })
  .refine((b) => !b.dueTime || b.dueDate, { path: ['dueTime'] });

UpdateEventDueSchema = z.object({ dueDate: z.iso.date().nullable(), dueTime: DueTime.nullable().optional() }).strict();
UpdateApplicationSchema = z.object({ deadline: z.iso.date().nullable() }).strict();
EventIdSchema = RouteIdSchema;
```

### 6.3 Erros (`common/errors.ts`)

`EventNotFoundError` → `404 { reason: 'event_not_found' }` no filtro de exceções.

### 6.4 `transition()` e `insertEvent()`

- `NewEvent` ganha `dueDate?: Date` e `dueTime?: Date`.
- `transition(..., opts: { ..., dueDate?: string; dueTime?: string })` converte e repassa ao `insertEvent()`. A resposta inclui `dueDate`/`dueTime` formatados.
- `EVENT_SELECT` ganha `dueDate` e `dueTime`; `findOne()` formata os dois em cada evento.

### 6.5 `updateEventDue(userId, appId, eventId, body)`

```ts
const { count } = await this.prisma.event.updateMany({
  where: { id: eventId, applicationId: appId, fromStatus: { not: null }, application: { userId } },
  data: { dueDate, dueTime: dueDate ? dueTime : null },
});
```

Se `count = 0`: verifica se a candidatura é do usuário (`application_not_found`) ou não (`event_not_found`). Depois, lê e devolve o evento com `EVENT_SELECT`. Não toca em `applications`.

### 6.6 `updateDeadline(userId, appId, deadline)`

`updateMany({ where: { id, userId }, data: { deadline } })`; `count = 0` → `ApplicationNotFoundError`. Só o `deadline` (o schema é `strict`), nunca `status`/`last_event_at`.

### 6.7 `list()`

- O `select` só aceita um `events`, então o `savedByAi` passa para uma contagem filtrada, `_count: { select: { events: { where: SAVED_BY_AI_EVENT } } }`, e o `events` vira `{ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, select: { dueDate: true, dueTime: true } }`.
- `step` = evento mais recente com data e status em `STEP_STATUSES`, senão `null`.
- `deadlineWithin` sai do `where` do Prisma e vira `id: { in: await this.dueWithinIds(userId, from, to) }`:

```sql
select a.id from applications a
left join lateral (
  select e.due_date from events e
  where e.application_id = a.id
  order by e.created_at desc, e.id desc limit 1
) last on true
where a.user_id = $1 and (
  (a.status = 'saved' and a.deadline between $2 and $3)
  or (a.status in ('applied','in_process','interview','offer') and last.due_date between $2 and $3)
)
```

### 6.8 Controller

```ts
@Patch(':id')                     updateDeadline(...)
@Patch(':id/events/:eventId')     updateEventDue(...)
@Post(':id/transitions')          // repassa dueDate/dueTime
```

---

## 7. Frontend

### 7.1 Tipos e schemas (`web/lib/job-data.ts`)

- `TimelineEvent` ganha `dueDate: string | null`, `dueTime: string | null`.
- `ApplicationListItem` ganha `step: { date: string; time: string | null } | null`.
- `TransitionFormSchema` ganha `dueDate` (string vazia ou data) e `dueTime` (vazio ou `HH:MM`, ignorado sem data), com mensagens em português.
- `shownDeadline(app)` (em `web/lib/`): `saved` → `{ date: app.deadline, time: null }`, status de etapa → `app.step`, senão `null`. Usado pela célula, pelo card e pela ordenação da coluna.

### 7.2 Formatação (`web/lib/format.ts`)

`formatDue(date, time)` → `"25/01/2027"` ou `"23/12/2026 às 14:00"`.

### 7.3 `applications-table.tsx`

- `Deadline` usa `shownDeadline`. Destaque "em breve" para qualquer status; vencido em vermelho só em `saved` (como hoje), apagado nos demais (D8).
- O accessor da coluna "Prazo" ordena por `date` + `time`.

### 7.4 `status-change-form.tsx`

Os dois campos do D9; `reset` limpa os dois. O body só leva `dueDate`/`dueTime` quando preenchidos.

### 7.5 `components/date-editor.tsx` (novo, client)

Edição inline: `<input type="date">`, horário opcional (prop `withTime`), "Salvar", "Remover data" (quando há valor) e "Cancelar". Recebe `onSave(value | null)` e mostra o erro (labels em `transitionErrorMessage` ou num `dateEditErrorMessage` novo em `labels.ts`: `event_not_found`, `application_not_found`, `invalid_body`, `UPSTREAM_UNAVAILABLE`). 401 → `/login`.

### 7.6 `timeline.tsx`

A linha da data (D10) e o lápis nos eventos com `fromStatus`. A timeline passa a receber `applicationId` e `onChanged`; continua um componente que só renderiza, com o estado de edição num filho client.

### 7.7 `application-detail.tsx`

"Prazo da vaga" sempre visível nos detalhes, com o `DateEditor` (D11). Depois de salvar qualquer data: `reload()` + `router.refresh()`.

---

## 8. Segurança (checklist)

- Toda escrita é filtrada pelo `userId` da sessão (o evento pela relação `application.userId`); id alheio → 404.
- Os schemas dos PATCH são `strict`: não dá para mandar `status`, `lastEventAt` ou `userId` por eles.
- `status` e `last_event_at` continuam escritos só pela `transition()` e pelo `create()`.
- O SQL do `deadlineWithin` usa parâmetros (`Prisma.sql`), nunca concatenação.
- Nenhuma env nova, nenhum fetch externo.

---

## 9. Ordem de implementação

Branch `feature/step-dates` a partir de `develop`. Um commit por passo, cada um passando no `.githooks/checks.sh`:

1. `feat(api): add step dates to events and editable deadlines`: migration, schemas, `EventNotFoundError`, `transition()`/`insertEvent()`, os dois PATCH, `step` e o novo `deadlineWithin` na lista.
2. `feat(web): set and edit step dates`: tipos, `shownDeadline`, `formatDue`, coluna e card, campos no formulário de status, `DateEditor`, timeline e prazo da vaga nos detalhes.
3. `docs: add RF18 step dates`: este plano, PRD e CLAUDE.md (§11).

### Roteiro de teste manual (antes do "ready for main")

1. `saved → applied` sem data: nada muda em relação a hoje; a coluna Prazo da linha fica "—".
2. `applied → in_process` com nota "Realizar testes" e data daqui a 5 dias: a timeline mostra a data; a coluna Prazo mostra a data com o destaque de "em breve"; o filtro "próximos 7 dias" inclui a linha.
3. `in_process → interview` com data e horário 14:00: a timeline mostra "… às 14:00"; a coluna passa a ser a dessa etapa.
4. Editar pelo lápis a data do evento mais recente para daqui a 20 dias: a linha sai do filtro de 7 dias; "última atualização" e o gráfico de atividade não mudam; no banco, `last_event_at` igual ao de antes.
5. "Remover data": a coluna volta a "—".
6. Editar o "Prazo da vaga" de uma `saved` para ontem → badge "Expirada"; limpar → o badge some.
7. `rejected`: a coluna mostra "—" mesmo com data no último evento.
8. Pelo terminal, pelo BFF com o cookie: `dueTime` sem `dueDate` → 400; `PATCH /applications/:id { status: 'offer' }` → 400; PATCH no evento inicial → 404 `event_not_found`; evento de outra candidatura ou de outro usuário → 404; `dueTime: '24:00'` → 400.
9. Mobile (< 768 px): campos do formulário, card com o prazo exibido e edição inline na timeline.
10. Ordenar pela coluna Prazo: datas mais próximas primeiro, mistura de `saved` (prazo da vaga) e em andamento (etapa).

---

## 10. Evoluções futuras

- **Lembretes** de etapa (e-mail ou push), se a data na lista não bastar.
- **Ordenar o grupo das ativas** pela próxima etapa, em vez de só pelo tempo sem atualização.
- **Exportar para a agenda** (`.ics`) uma etapa com horário.
- **Datas de etapa no MCP**, junto das tools de status previstas no PRD §15.

---

## 11. Mudanças no PRD e no CLAUDE.md

Aplicar no último commit (§9, passo 3):

- **PRD §3:** novo `### RF18 — Data da etapa`, com o título e o texto na mesma edição (o hook `prd-issues.py` cria a issue na hora).
- **PRD §5:** `due_date` e `due_time` em `events`, com o `check`.
- **PRD §6:** `PATCH /applications/:id`, `PATCH /applications/:id/events/:eventId`, `dueDate`/`dueTime` no `POST /:id/transitions` e nos eventos, `step` e o novo sentido de `deadlineWithin` no `GET /applications`.
- **PRD §9:** `transition()` aceita `dueDate`/`dueTime`; editar a data de uma etapa não é uma transição.
- **PRD §10:** coluna Prazo pelo prazo exibido (D5), campos no formulário de status, data e lápis na timeline, prazo da vaga editável.
- **PRD RF05:** "prazo nos próximos 7 dias" passa a usar o prazo exibido.
- **`applications-detail.md` §10:** o PATCH sai das evoluções futuras (agora só o `deadline`; os outros campos continuam lá).
- **CLAUDE.md:** "Done so far" + RF18, apontando para este documento; na regra da `transition()`, registrar que `PATCH /applications/:id` (só `deadline`) e `PATCH /applications/:id/events/:eventId` (só `due_date`/`due_time`) nunca escrevem `status` nem `last_event_at`.
