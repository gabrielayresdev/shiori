# Experimentos de candidatura: plano de implementação (RF14)

> Plano dos experimentos A/B de candidatura: comparar abordagens (ex.: currículo escrito à mão contra currículo gerado por IA) acompanhando o resultado completo de cada variante.
> Complementa o [PRD](PRD.md) (§3, §5, §6, §10). O RF14 nasceu na discussão de 01/12/2026; as mudanças que ele traz ao PRD estão em [Mudanças no PRD](#11-mudanças-no-prd-e-no-claudemd).

---

## 1. Escopo
**Dentro:**
- tabelas `experiments`, `variants` e `application_variants`;
- CRUD de experimentos: nome, hipótese, etapa opcional, ativo/encerrado e de 2 a 6 variantes definidas na criação;
- select de variante no formulário de status, para os experimentos ativos cuja etapa é o status escolhido;
- seção "Experimentos" na linha expandida, para atribuir, trocar ou remover a variante;
- página de resultados com o funil por variante.

**Fora:**
- sorteio automático de variante;
- teste estatístico;
- editar ou remover variantes, ou mudar a etapa, depois de criar o experimento (a etapa re-basearia os resultados do que já foi atribuído);
- filtro por variante na tabela de candidaturas;
- guardar o currículo de cada variante e integração com o RF13;
- clicar numa célula dos resultados para listar as vagas.

## 2. Decisões
| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Modelo | `experiments`, `variants` e `application_variants` com PK `(application_id, experiment_id)` | Uma vaga pode estar em vários experimentos (currículo e entrevista), com uma variante em cada |
| D2 | Integridade | A FK `(variant_id, experiment_id)` de `application_variants` aponta para `variants @@unique([id, experimentId])` | O banco impede atribuir a variante de outro experimento |
| D3 | Atribuição | Manual e opcional | Decisão do usuário. A tela de resultados avisa sobre o viés de seleção |
| D4 | Etapa | `stage` nullable, com valores em `applied`, `in_process` e `interview` (`EXPERIMENT_STAGES`). Só define onde o select aparece | Sem etapa, a atribuição fica só nos detalhes |
| D5 | Junto com o status | `TransitionSchema` ganha `assignments?: {experimentId, variantId}[]`. A `transition()` grava as atribuições na sua transação com `assignVariants(tx, …)` (`experiments/assignments.ts`, no padrão de `insertEvent`). Exige experimento do usuário, ativo e com a etapa **cruzada** pela mudança (`crossesStage`: alcança a etapa ou passa por cima dela, ex.: `applied → interview` cruza `in_process`) | Status e variante nunca ficam pela metade. A `transition()` continua sendo a única que escreve o status |
| D6 | Edição depois | `PUT/DELETE /applications/:id/experiments/:experimentId`. Vale também para experimento encerrado, sem checar a etapa | Corrige esquecimentos e permite marcar vagas antigas |
| D7 | Resultados no back | `GET /experiments/:id/results` devolve as vagas de cada variante com `{ id, company, title, status, stale, reachedStage }`. `reachedStage` é o maior rank entre os `events.toStatus` (`saved < applied < in_process < interview < offer`) | Decisão do usuário: o back tem um `rejected` só e o front agrega |
| D8 | Agregação no front | `entry` é a etapa do experimento, ou `applied` quando não há. **Base:** `reachedStage ≥ entry`; sem etapa, as vagas que não chegaram a `applied` são contadas à parte ("Não enviadas"). **Funil cumulativo:** teve resposta (passou de `entry` ou foi rejeitada), em processo, entrevista, oferta. **Situação atual** (exclusiva): sem resposta (em `entry` e `stale`), aguardando (em `entry`), avançou e segue ativa, oferta, rejeitada sem avançar (`reachedStage = entry`), rejeitada depois de avançar | Mostra o progresso geral da variante, com a rejeição separada só na apresentação |
| D9 | Amostra | Células `3/42 · 7%`. O aviso "Poucas respostas para concluir" aparece com menos de 10 vagas com resposta somando as variantes. Há uma nota fixa sobre o viés da escolha manual | Decisão do usuário |
| D10 | Ciclo de vida | Experimento encerrado sai dos selects de status, mas continua nos detalhes (se atribuído) e nos resultados. `DELETE` leva junto as variantes e as atribuições (cascade), com confirmação na UI | Encerrar ≠ ter os resultados prontos |
| D11 | Dono | Toda query filtra por `userId`. Experimento ou vaga de outro usuário dá 404 (`experiment_not_found` / `application_not_found`). Atribuição inválida (variante de outro experimento, experimento encerrado ou etapa diferente na transição) dá 422 `invalid_assignment` | Padrão do projeto |
| D12 | Telas | `/experiments` (lista + criar) e `/experiments/[id]` (resultados), com o link "Experimentos" no menu | Não disputa espaço com a home |

## 3. Fluxo
```
/experiments           → GET /experiments; formulário → POST /experiments
/experiments/[id]      → GET /experiments/:id/results → summarize() no client (D8)
                          encerrar/reabrir → PATCH; excluir → DELETE

Linha expandida (GET /applications/:id traz `experiments`)
  Mudar status para X  → select por experimento ativo com stage = X
                       → POST /applications/:id/transitions { to, note?, assignments? }
  Seção Experimentos   → PUT/DELETE /applications/:id/experiments/:experimentId
```

## 4. Modelo de dados
Migration nova `experiments`:

```prisma
model Experiment {
  id          Int      @id @default(autoincrement())
  userId      String   @map("user_id")
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  name        String
  hypothesis  String?
  stage       String?  // EXPERIMENT_STAGES, validated by Zod
  status      String   @default("active") // 'active' | 'closed'
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz
  variants    Variant[]
  assignments ApplicationVariant[]
  @@index([userId])
  @@map("experiments")
}
model Variant {
  id           Int        @id @default(autoincrement())
  experimentId Int        @map("experiment_id")
  experiment   Experiment @relation(fields: [experimentId], references: [id], onDelete: Cascade)
  name         String
  description  String?
  assignments  ApplicationVariant[]
  @@unique([id, experimentId])
  @@unique([experimentId, name])
  @@map("variants")
}
model ApplicationVariant {
  applicationId Int         @map("application_id")
  experimentId  Int         @map("experiment_id")
  variantId     Int         @map("variant_id")
  assignedAt    DateTime    @default(now()) @map("assigned_at") @db.Timestamptz
  application   Application @relation(fields: [applicationId], references: [id], onDelete: Cascade)
  experiment    Experiment  @relation(fields: [experimentId], references: [id], onDelete: Cascade)
  variant       Variant     @relation(fields: [variantId, experimentId], references: [id, experimentId], onDelete: Cascade)
  @@id([applicationId, experimentId])
  @@index([experimentId, variantId])
  @@map("application_variants")
}
```
`User` ganha `experiments Experiment[]`, e `Application` ganha `experimentVariants ApplicationVariant[]`.

## 5. API
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| `GET` | `/experiments` | — | `{ experiments: [{ id, name, hypothesis, stage, status, createdAt, variants: [{ id, name, description, count }] }] }`, ativos primeiro e os mais recentes primeiro |
| `POST` | `/experiments` | `{ name, hypothesis?, stage: stage \| null, variants: [{ name, description? }] }` (2–6 variantes, nomes únicos) | `201 { experiment }` |
| `PATCH` | `/experiments/:id` | strict `{ name?, hypothesis?, status? }` (etapa e variantes fixas) | `{ experiment }` |
| `DELETE` | `/experiments/:id` | — | `204` |
| `GET` | `/experiments/:id/results` | — | `{ experiment, variants: [{ id, name, description, applications: [{ id, company, title, status, stale, reachedStage }] }] }` |
| `PUT` | `/applications/:id/experiments/:experimentId` | `{ variantId }` | `{ assignment: { experimentId, variantId } }` |
| `DELETE` | `/applications/:id/experiments/:experimentId` | — | `204` (idempotente) |
| `POST` | `/applications/:id/transitions` | ganha `assignments?` (no máximo 20, `experimentId` sem repetir) | como hoje |
| `GET` | `/applications/:id` | — | ganha `experiments: [{ id, name, stage, status, variants: [{ id, name }], variantId }]`: os ativos mais os encerrados já atribuídos |

Erros: `400 { reason: 'invalid_body' }`, `404 { reason: 'experiment_not_found' | 'application_not_found' }`, `422 { reason: 'invalid_assignment' }`. Na transição, uma atribuição inválida desfaz a transação inteira: o status não muda.

## 6. Backend
- `api/src/experiments/`:
  - `experiment.constants.ts`: `EXPERIMENT_STAGES`, `EXPERIMENT_STATUSES`, `STAGE_RANK` e `reachedStage(statuses)`;
  - `experiments.schema.ts`: Zod dos corpos;
  - `assignments.ts`: `assignVariants(tx, …)`;
  - `experiments.service.ts`, `experiments.controller.ts` (`/experiments`) e `application-experiments.controller.ts` (`/applications/:id/experiments/…`);
  - `experiments.module.ts`.
- Reusar `text()` (`common/text.ts`), `RouteIdSchema` (`common/route-id.ts`), `ZodValidationPipe` e `flags()` (`applications/stale.ts`) para o `stale` dos resultados.
- `applications.service.ts`:
  - o `opts` da `transition()` ganha `assignments`, aplicado na mesma `$transaction` depois do `insertEvent`; se houver atribuições, exige `userId !== null`;
  - o `findOne` inclui `experiments`.
- `applications.schema.ts`: `assignments` no `TransitionSchema`. O controller repassa o campo.
- `common/errors.ts`: `ExperimentNotFoundError` (404) e `InvalidAssignmentError` (422). O `DomainErrorFilter` já mapeia os dois.
- Resultados: uma query em `applicationVariant` com a vaga e os `toStatus` dos seus eventos. O `reachedStage` é calculado em memória (a escala é pessoal).

## 7. Frontend
- `web/lib/experiments.ts`: tipos, Zod do formulário, `STAGE_RANK` e `summarize(applications, stage)` (D8).
- `web/lib/labels.ts`: `EXPERIMENT_STAGE_LABEL`, `EXPERIMENT_STATUS_LABEL` e `experimentErrorMessage`.
- `web/app/(app)/layout.tsx`: link "Experimentos".
- `web/app/(app)/experiments/page.tsx`: lista em cards (nome, etapa, status, contagem por variante) e o `experiment-form.tsx` (react-hook-form + `useFieldArray`, começando com as variantes A e B). Estado vazio: "Nenhum experimento ainda."
- `web/app/(app)/experiments/[id]/page.tsx` com `experiment-results.tsx`: cabeçalho, tabela de variantes × linhas do D8, avisos do D9 e as ações encerrar/reabrir e excluir (com confirmação). No mobile, a tabela rola na horizontal.
- `status-change-form.tsx`: recebe `experiments`. Quando o `to` escolhido tem experimentos ativos com `stage === to`, mostra um `Select` opcional por experimento.
- `application-experiments.tsx`: seção em `application-detail.tsx`, com um `Select` de variante por experimento que salva ao mudar.

## 8. Segurança (checklist)
- [ ] Toda query filtra pelo `userId` da sessão. Recurso de outro usuário dá 404.
- [ ] Variante e experimento são conferidos no servidor e pela FK composta (D2).
- [ ] Atribuição inválida na transição desfaz o status junto.
- [ ] Textos com `text()`: nome 1–100, hipótese 0–1000, variante 1–60, descrição 0–500.
- [ ] Nenhuma rota fica fora do guard global.

## 9. Ordem de implementação
Branch `feature/experiments` a partir de `develop`:
1. `feat(api): add experiments model and endpoints`;
2. `feat(web): add experiments pages and assignment`;
3. `docs: record experiment decisions for RF14` (este plano, PRD e `CLAUDE.md`).

### Roteiro de teste manual
1. `npm run db:migrate`, depois subir o db, a API e o web.
2. `/experiments` vazio. Criar "Currículo: manual vs IA" com etapa "Candidatura enviada" e as variantes A e B. Variante repetida ou só uma variante: erro no formulário e 400 na API.
3. Numa vaga `saved`, escolher "Candidatura enviada": aparece o select do experimento. Escolher B e salvar. Nos detalhes, a seção mostra B. Escolher outro status não mostra o select. Um experimento de etapa "Em processo" também aparece numa mudança `applied → interview` (etapa pulada).
4. Mudar outra vaga para `applied` sem escolher variante: a seção mostra "Nenhuma". Atribuir A pelos detalhes. Trocar para B e remover funcionam.
5. Criar um experimento com etapa "Entrevista": o select aparece só ao mudar para `interview`. A mesma vaga fica nos dois experimentos.
6. Resultados: levar vagas por caminhos diferentes (`applied → rejected`, `applied → interview → rejected`, `applied → in_process → offer`, uma vaga parada com `last_event_at` antigo via SQL) e conferir as linhas do funil, a separação das rejeitadas, "Sem resposta" e o aviso de amostra.
7. Encerrar o experimento: ele some do formulário de status, mas continua nos detalhes e nos resultados. Excluir: some tudo, e as vagas ficam intactas.
8. Pelo BFF: um segundo usuário recebe 404 nos experimentos e nas atribuições do primeiro. Uma transição com `variantId` de outro experimento, ou com experimento encerrado, dá 422 e o status **não** muda.
9. Mobile (DevTools) e `.githooks/checks.sh web api`.

## 10. Evoluções futuras
- Sorteio balanceado da variante.
- Filtro por variante na tabela de candidaturas.
- Clicar numa célula dos resultados para ver as vagas que ela conta.
- Ligar a variante de currículo a um arquivo e à avaliação do RF13.
- Teste estatístico (ex.: exato de Fisher) quando a amostra permitir.

## 11. Mudanças no PRD e no CLAUDE.md
- **PRD §2 "Dentro":** experimentos de candidatura.
- **PRD §3:** RF14.
- **PRD §5:** tabelas `experiments`, `variants`, `application_variants`.
- **PRD §6:** rotas de experimentos, `assignments` na transição e `experiments` no detalhe.
- **PRD §10:** telas `/experiments` e `/experiments/[id]`, o select no formulário de status e a seção nos detalhes.
- **CLAUDE.md:** `experiments/` na lista de módulos Nest, a regra de que atribuições feitas numa transição passam pela transação da `transition()`, e o RF14 em "Done so far", com link para este documento.
