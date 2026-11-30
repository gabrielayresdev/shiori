---
name: refine-task
description: Fase de descoberta do Shiori, antes do planejamento. Escolhe a próxima tarefa (RF do PRD, issue ou ideia solta), refina o escopo com o usuário, levanta o estado atual da codebase, compara abordagens e mapeia edge cases, riscos e restrições, terminando num resumo de decisões pronto para o plano. Use quando o usuário quiser decidir o que fazer a seguir, discutir/refinar uma tarefa ou card (mesmo vago ou não escrito), explorar como implementar um RF, ou disser "vamos pensar na próxima tarefa", "refinar", "discovery", "o que falta". Não escreve código.
---

# Refinar tarefa (descoberta → planejamento)

Objetivo: sair de uma tarefa possivelmente vaga ("fazer o RF06", "card sem descrição", "melhorar a importação") para um **entendimento compartilhado e decidido** do que fazer e de como fazer, com o usuário. O produto final é um resumo de descoberta que alimenta a fase de planejamento. **Esta skill não escreve código nem cria branch**; no máximo roda experimentos descartáveis no scratchpad.

Converse em português. O usuário decide escopo e trade-offs; você traz fatos da codebase, hipóteses e recomendações. Princípio que pesa em toda decisão: **pragmático e mínimo** (o projeto não pode roubar tempo de se candidatar a vagas).

## Fase 0 — Escolher a tarefa

Pule se o usuário já disse qual é.

1. Levante o que existe:
   - "Project status" do `CLAUDE.md` (o que já foi feito).
   - RFs do `docs/PRD.md` §3 ainda não feitos, e o "Fora" do §2 e §15 (evoluções futuras).
   - Seções "Fora" / "Evoluções futuras" dos planos em `docs/*.md`.
   - Issues abertas do GitHub (`gh` não está instalado; use curl com o token de issues, conforme a memória `github-issues-token`; nunca exiba o token).
   - `git log --oneline -20` e branches abertas, para ver trabalho em andamento.
2. Apresente uma lista curta de candidatas (3–6), cada uma com: o que é, de qual RF/issue vem, dependências (ex.: RF07 precisa de `transition()`), e tamanho aproximado. Recomende uma ordem, com o motivo.
3. O usuário escolhe. Se escolher várias, refine **uma por vez**.

## Fase 1 — Entender a tarefa

1. Leia **inteiras** as seções do PRD ligadas à tarefa (requisito em §3 e as seções técnicas: modelo §5, API §6, status §9, frontend §10 etc.) e os docs de decisão em `docs/` que tocam o assunto. Decisões registradas lá (D1, D2…) valem mais que o PRD quando divergem.
2. Reescreva a tarefa com suas palavras: **problema** (o que o usuário ganha), **dentro**, **fora**.
3. Liste o que está **ambíguo ou faltando**: requisito que admite duas leituras, comportamento não especificado (erro, estado vazio, permissão), conflito entre PRD, docs e `CLAUDE.md`, ou dependência de algo que ainda não existe.
4. Não pergunte nada ainda que a codebase possa responder: isso é a Fase 2.

## Fase 2 — Situação atual da codebase

Leia o código de verdade (não só grep) nos pontos que a tarefa toca, em `api/` e `web/`:

- O que já existe e pode ser **reaproveitado** (ex.: `insertEvent()` que a `transition()` deve reusar, `apiFetch`, label maps em `web/lib/labels.ts`, schema `JobData` duplicado).
- O que existe só **parcialmente** ou como solução provisória que a tarefa deve substituir (ex.: "lista mínima" substituída pela tabela).
- Schema Prisma e migrations afetadas; contratos de API que o front já consome.
- **Divergências** entre o código e o PRD/docs (registre; não corrija aqui).

Resuma em poucos bullets com `arquivo:linha`. Se algo for fato verificável barato (formato real de uma página, comportamento de uma lib, um SQL), **teste** no scratchpad em vez de supor, como foi feito com o Readability na importação.

## Fase 3 — Abordagens

Para cada decisão relevante (não para trivialidades), levante 2–3 hipóteses com trade-offs concretos e **recomende uma**. Filtre todas pelas regras do `CLAUDE.md`:

- Abstração só com mais de uma implementação real; nada de repository layer, CQRS, `IFooService`, `LlmService` genérico.
- `status`/`last_event_at` só via `transition()`; `stale`/`expired` calculados na query, nunca salvos.
- Fetch de URL do usuário só via `common/safe-fetch.ts`; importação sempre pela LLM; fetchers só produzem texto, `GenericFetcher` por último.
- Dedup por `(user_id, source, external_id)`; o servidor recalcula, nunca confia no client.
- BFF: o browser só fala com o Next; Server Components chamam a API com o cookie.
- Zod em toda fronteira; erros tipados mapeados no filtro único; backend devolve códigos, nunca texto (exceto `events.note`).

Descarte em uma linha o que viola essas regras ou o princípio de mínimo, sem detalhar.

## Fase 4 — Edge cases, problemas e restrições

Percorra a lista e mantenha só o que se aplica, cada item com a resposta proposta:

- **Dados:** campos nulos/vazios, limites de tamanho, datas e fuso (`deadline`, `STALE_AFTER_DAYS`), migração de linhas existentes, unicidade e concorrência (dois saves, duplo clique).
- **Multiusuário:** toda query filtra por `userId`; ID de outro usuário dá 404, não 403.
- **Estados e transições:** transições inválidas, ator não-`user` sobre `rejected`/`offer`, eventos sem `from`.
- **Erros externos:** LLM fora, chave inválida, timeout, site bloqueando, página vazia/SPA; quais `reason` o front já trata (PRD §6).
- **Segurança:** SSRF, segredos em log, chave de API voltando ao front, payload grande no BFF (1 MB), CSRF/origin.
- **UI:** estado vazio, loading, erro, textos em português, mobile, URL compartilhável dos filtros.
- **Operação:** variável de env nova (validar no boot, adicionar ao `*.example`), migration em produção, imagem Docker.
- **Fora de escopo explícito:** o que fica para depois, para não crescer no meio do trabalho.

## Fase 5 — Discutir e decidir

1. Mostre ao usuário um resumo enxuto das Fases 1–4: entendimento, estado atual, recomendações e pontos abertos.
2. Pergunte só o que é decisão dele de fato (escopo, trade-off de produto, prioridade). Use `AskUserQuestion` com a recomendação como primeira opção; no máximo 4 perguntas por rodada. O que tem default óbvio, decida e informe.
3. Itere até não restar pergunta que mude o plano. Se uma resposta abrir dúvida nova, volte à fase correspondente.

## Saída — handoff para o planejamento

Termine com um **resumo de descoberta** no chat, nesta forma:

```markdown
## <Tarefa> (RFxx / issue #n)

**Problema:** …
**Dentro:** … **Fora:** …

### Estado atual
- … (`arquivo:linha`)

### Decisões
| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | … | … | … |

### Edge cases e riscos
- … → como será tratado

### Mudanças no PRD e no CLAUDE.md
- …

### Em aberto
- … (só o que não bloqueia o plano)
```

A tabela de decisões segue o formato de `docs/job-import.md` §2, para virar a seção de decisões do plano. Depois do resumo, pergunte se pode seguir para a fase de planejamento (plano em `docs/<feature>.md`: escopo, decisões, fluxo, modelo de dados, API, backend, frontend, segurança, ordem de implementação com roteiro de teste manual, evoluções futuras, mudanças no PRD). Não comece a implementar.
