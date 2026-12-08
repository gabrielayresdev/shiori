# Gráfico de atividade: plano de implementação (RF10)

> **RF16 mudou parte disto:** tarefas concluídas (`todos.done_at`) também contam (D1), os rótulos dizem "atividades" em vez de "atualizações" (D7, D9, D11, D12) e a lista do dia mostra as tarefas junto. Ver RF16 no PRD.

> Plano do gráfico de atividade no estilo do GitHub, no topo da `/`.
> Complementa o [PRD](PRD.md) (§3, §6, §10). Onde este documento diverge do PRD, a divergência foi decidida na discussão de 30/11/2026 e está listada em [Mudanças no PRD](#11-mudanças-no-prd-e-no-claudemd). Principais mudanças: salvar uma vaga não conta como atividade (D1); clicar num dia mostra os eventos dele (D8, D9); o hover mostra um tooltip com a contagem (D7).

---

## 1. Escopo
**Dentro:**
- `GET /activity` (contagem por dia) e `GET /activity/:date` (eventos de um dia);
- grid de 7 × 52 com 5 níveis de verde, tooltip no hover e lista do dia no clique;
- total do período, rótulos de meses e dias, legenda;
- scroll horizontal no mobile, abrindo no fim.

**Fora:** seguir os filtros da tabela, escolher outro período, streaks e estatísticas, dia selecionado na URL, anotação na lista do dia.

## 2. Decisões
| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | O que conta | Só as mudanças de status: eventos com `from_status is not null`. O evento inicial de quando a vaga é salva fica de fora do gráfico e da lista. | Decisão do usuário. |
| D2 | Janela | 52 colunas de domingo a sábado. A última é a semana atual, sem os dias futuros. `to` = hoje em SP (`todayInAppTz`), `from` = domingo da semana de `to` menos 51 semanas. | "52 semanas até hoje" do PRD. "Hoje" vem do relógio da API, não do `current_date` do banco. |
| D3 | Contrato do resumo | `GET /activity` → `{ from, to, days: [{ date, count }] }`, datas `YYYY-MM-DD`, só os dias com count > 0. | O front preenche os vazios sem recalcular a janela, e nada depende do relógio do client. |
| D4 | Contrato do dia | `GET /activity/:date` → `{ events: [{ id, createdAt, fromStatus, toStatus, application: { id, company, title } }] }`, do mais recente ao mais antigo. `:date` é validado com `z.iso.date()` → `400 { reason: 'invalid_body' }`. Um dia fora da janela não é erro, só lista vazia. | Busca sob demanda: o resumo fica leve, e a rota passa pelo BFF existente. |
| D5 | Queries | As duas com `$queryRaw` em template (parametrizado), com a data local em SQL: `(e.created_at at time zone ${APP_TIME_ZONE})::date`, `join applications a ... where a.user_id = ${userId}`, `count(*)::int`, `to_char(..., 'YYYY-MM-DD')`. | O Prisma `groupBy` não agrupa por expressão. Assim o fuso é igual no resumo e no dia, e não presumo offset de SP no Node. Testado no Postgres de dev. |
| D6 | Módulo | `api/src/activity/` (module, controller, service, schema), registrado no `AppModule`. Reusa `APP_TIME_ZONE`, `todayInAppTz` e `addDays` de `applications/stale.ts`. | Organização por feature (`CLAUDE.md`). |
| D7 | Tooltip | Um só, próprio: o wrapper é `relative` (fora do container que rola) e o tooltip é `absolute` e `pointer-events-none`, posicionado pelo `getBoundingClientRect` da célula menos o do wrapper. Aparece no `pointerenter` com `pointerType === 'mouse'` e no focus de teclado. Some no `pointerleave` e no scroll. O texto é "3 atualizações em 12 de nov." ("Nenhuma atualização em …" no zero). | Como no GitHub. 364 tooltips do shadcn seriam pesados, e o do base-ui não abre com toque. |
| D8 | Clique | Seleciona o dia: borda de destaque na célula e lista abaixo do gráfico. Clicar no mesmo dia, ou num dia com 0, limpa a seleção. No mobile, o toque faz o mesmo. | Escolha do usuário. |
| D9 | Lista do dia | Título "12 de nov. · 3 atualizações". Cada item: hora (`HH:mm` em SP), um link "Empresa — Cargo" (`applicationHref(id)`) e "Aplicada → Entrevista" com `STATUS_LABEL`. Mostra loading, erro com "Tentar de novo", e 401 vai para `/login`. | Escolha do usuário. A anotação já está na timeline. |
| D10 | Níveis e cores | `activityLevel(count)` com 0 → 0, 1 → 1, 2–3 → 2, 4–6 → 3, 7+ → 4, em `web/lib/activity.ts`. Variáveis `--activity-0..4` em `globals.css` (`:root` e `.dark`, um verde em oklch, com o 0 ≈ `--muted`), expostas no `@theme inline` como `--color-activity-N`. | Faixas fixas do PRD, com variáveis do tema para claro e escuro. |
| D11 | Rótulos | Meses (`Intl` pt-BR `month: 'short'`) acima da coluna em que o mês muda, pulando o primeiro rótulo se ficar a menos de 3 colunas do seguinte. "Seg", "Qua" e "Sex" à esquerda. "Menos ▢▢▢▢▢ Mais" embaixo, à direita. Total acima: "N atualizações no último ano" (singular com 1). | Modelo aceito na descoberta. |
| D12 | Estado vazio | O gráfico sempre aparece, todo cinza, com "0 atualizações no último ano". | Decisão do usuário. |
| D13 | Carregamento na `/` | Um `<Suspense>` próprio (`ActivitySection`) acima do da lista, os dois em paralelo. Se der erro, mostra uma mensagem curta e a lista continua. | Uma falha não derruba a página. |
| D14 | Atualização | Não precisa de código novo: a transição já chama `router.refresh()` e salvar uma vaga faz navegação completa. Uma lista do dia aberta é recarregada quando a contagem do dia muda (o `key` inclui a contagem). | Mínimo. Sem isso, o título e a lista divergiriam (achado da revisão). |

## 3. Fluxo
```
/ (Server) ─┬─ <Suspense> ActivitySection: apiFetch('/activity') → <ActivityChart summary>
            └─ <Suspense> ApplicationsList (como hoje)

ActivityChart (client)
  hover (mouse) / focus  → tooltip "N atualizações em d de mmm."
  click / toque           → selected = date (ou null se repetir ou se count = 0)
      └─ <ActivityDay key={date}>: fetch('/api/activity/' + date)
            ├─ 200 → lista (hora · Empresa — Cargo · De → Para)
            ├─ 401 → router.push('/login')
            └─ erro → mensagem + "Tentar de novo"
```

## 4. Modelo de dados
Nada muda: não há migration. Usa `events` (`created_at`, `from_status`) com join em `applications` (`user_id`). O índice único `(user_id, source, external_id)` serve para o filtro por usuário, e o volume é pequeno.

## 5. API
**`GET /activity`** (`ActivityService.summary(userId, now)`):
```sql
select to_char(d, 'YYYY-MM-DD') as date, count(*)::int as count
from (select (e.created_at at time zone ${tz})::date as d
      from events e join applications a on a.id = e.application_id
      where a.user_id = ${userId} and e.from_status is not null) x
where d between ${from}::date and ${to}::date
group by d order by d
```
`from` e `to` vão como strings `YYYY-MM-DD` (de `todayInAppTz(now).toISOString().slice(0, 10)`) para evitar conversão de fuso no driver.

**`GET /activity/:date`** (`ActivityService.day(userId, date)`):
```sql
select e.id, e.created_at as "createdAt", e.from_status as "fromStatus", e.to_status as "toStatus",
       a.id as "applicationId", a.company, a.title
from events e join applications a on a.id = e.application_id
where a.user_id = ${userId} and e.from_status is not null
  and (e.created_at at time zone ${tz})::date = ${date}::date
order by e.created_at desc, e.id desc
```
Depois converte para `{ ..., application: { id, company, title } }`. Não devolve `metadata`, `note` nem ator.

## 6. Backend (`api/src/activity/`)
- `activity.schema.ts`: `ActivityDateSchema = z.iso.date()`.
- `activity.service.ts`: `summary` e `day` como no §5. `PrismaClient` injetado (o `PrismaModule` é global).
- `activity.controller.ts`: `@Controller('activity')` com `@Get()` e `@Get(':date')`, `@Session()` e `ZodValidationPipe` no param, como `ApplicationIdSchema` em `applications.controller.ts`. Controller fino.
- `activity.module.ts`, mais o import em `api/src/app.module.ts`.
- Nenhum erro de domínio novo: o caso de dia vazio é uma lista vazia.

## 7. Frontend
- **`web/lib/activity.ts`**:
  - tipos `ActivitySummary` e `ActivityDayEvent` (usam `Status` de `job-data.ts`);
  - `activityLevel(count)`;
  - `buildWeeks(summary)`: colunas de 7 dias de `from` a `to`, com `null` nos dias futuros da última coluna;
  - `monthLabels(weeks)`;
  - formatadores (`Intl` com `timeZone: 'UTC'` para datas `YYYY-MM-DD`, "12 de nov."; hora com `APP_TIME_ZONE`);
  - `updatesLabel(n)` para o singular e o plural.
- **`web/components/activity-chart.tsx`** (client):
  - wrapper `relative`, tooltip, container `overflow-x-auto` com `useEffect` que faz `scrollLeft = scrollWidth` no mount;
  - grid `grid-flow-col grid-rows-7` com células `button` de cerca de 11 px e gap de 3 px, cada uma com `aria-label`;
  - estado `hover` e `selected`, mais legenda e total.
- **`web/components/activity-day.tsx`** (client): a lista do dia, com o mesmo padrão de fetch, flag `active` e 401 de `application-detail.tsx`. O erro usa `transitionErrorMessage` (ou um label novo `ACTIVITY_DAY_ERROR` em `web/lib/labels.ts`).
- **`web/app/globals.css`**: `--activity-0..4` em `:root` e `.dark`, mais o mapeamento no `@theme inline`.
- **`web/app/(app)/page.tsx`**: `ActivitySection` (Server) entre o cabeçalho e a lista, com `<Suspense fallback>` próprio. Em erro: "Não foi possível carregar a atividade."

## 8. Segurança (checklist)
- Toda query filtra por `a.user_id` da sessão. `$queryRaw` em template, nunca `Unsafe`.
- `:date` validado com Zod antes de chegar ao SQL.
- Rotas cobertas pelo guard global e pelo BFF, sem rota pública nova. Nada de env nova, segredo ou fetch externo.

## 9. Ordem de implementação
Branch `feature/activity-chart` a partir de `develop` (o `docs/PRD.md` modificado vai junto). Um commit por passo, cada um passando no `.githooks/checks.sh`:
1. `feat(api): add activity summary and day endpoints`: o módulo `activity/` e o `AppModule`.
2. `feat(web): add activity chart to the home page`: lib, componentes, CSS e página.
3. `docs: record activity chart decisions for RF10`:
   - este plano;
   - PRD §3, §6 e §10 (ver §11);
   - `CLAUDE.md`: módulo `activity/` e RF10 em "Done so far".

### Roteiro de teste manual
1. Subir o db, a API (`npm run start:dev`) e o web (`npm run dev`).
2. Usuário novo: o gráfico aparece todo cinza, com "0 atualizações no último ano". A última coluna termina em hoje e as semanas recentes ficam visíveis.
3. Importar uma vaga: o gráfico não muda. `saved → applied`: hoje fica no nível 1. Mais uma transição: nível 2, total de 2.
4. Hover em hoje mostra "2 atualizações em 30 de nov.". O clique lista as 2 mudanças (hora, vaga, De → Para), sem o "Salva". O link leva à linha na tabela. Clicar de novo fecha. Clicar num dia vazio não abre nada.
5. No banco, mover `created_at` de eventos e conferir:
   - 7 eventos num dia dão o nível 4;
   - um evento às `02:00Z` cai no dia anterior;
   - um evento de 400 dias atrás não conta.
6. Pelo BFF com o cookie:
   - `/api/activity` tem o formato do D3;
   - `/api/activity/2026-13-01` dá 400;
   - um segundo usuário recebe `days: []` e lista vazia para o dia do primeiro.
7. No modo escuro, os níveis ficam distinguíveis. No mobile (DevTools), o gráfico rola, abre no fim, e o toque abre a lista sem tooltip.
8. Mudar um status pela linha expandida: a célula de hoje se atualiza sem recarregar a página.
9. Rodar `.githooks/checks.sh web api`.

## 10. Evoluções futuras
- Escolher o ano ou o período e mostrar streaks.
- Opção de contar também as vagas salvas.

## 11. Mudanças no PRD e no CLAUDE.md
- **PRD §3 RF10:**
  - **Atividade** = mudanças de status no dia; salvar uma vaga não conta;
  - o hover mostra um tooltip com a contagem;
  - o clique, ou o toque no mobile, mostra abaixo os eventos do dia (hora, vaga, mudança) com link, e clicar de novo fecha.

  Remover "Clicar não faz nada".
- **PRD §6:** `GET /activity` → `{ from, to, days }` com `from_status is not null`. Nova linha `GET /activity/:date` (D4).
- **PRD §10 "Gráfico de atividade":** tooltip próprio, lista do dia buscada sob demanda pelo BFF, rótulos e legenda (D7–D11).
- **CLAUDE.md:** `activity/` na lista de módulos Nest. "Done so far" ganha RF10, com link para `docs/activity-chart.md`.
