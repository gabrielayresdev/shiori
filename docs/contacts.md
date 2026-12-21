# Contatos de recrutadores: decisões de implementação (RF12)

> Complementa o [PRD](PRD.md) (§3 RF12, §5 `contacts`, §6, §8 e §10). Aqui ficam só as decisões que o PRD não fixa.

| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Módulo | Contatos ficam em `api/src/applications/` (`contacts.schema.ts`, `contacts.service.ts`, `contacts.controller.ts`), como no PRD §4. O controller não tem prefixo e declara `applications/:id/contacts` e `contacts/:id`. | Os contatos não existem sem a candidatura. |
| D2 | Limites | Nome e cargo até 200 caracteres, email até 254, LinkedIn até 2048, nota até 2000. No máximo 20 contatos no `POST /applications`. Espelhados em `web/lib/contacts.ts`. | Mesmo padrão dos outros campos de texto (`text()` do `common/text.ts`). |
| D3 | LinkedIn | `normalizeLinkedinUrl`: aceita sem esquema (`linkedin.com/in/x` vira `https://…`), exige `https:`, host `linkedin.com` ou subdomínio, sem usuário, senha nem porta. O front reaplica o `https://` antes de virar link. | O link abre numa nova aba: nunca pode ser outro site nem `javascript:`. |
| D4 | Campos vazios | No `POST`, um campo ausente ou `''` vira `null`. No `PATCH`, ausente mantém, `null` ou `''` limpa. O formulário manda sempre todos os campos. | Um formulário só, para criar e editar. |
| D5 | Regra de identidade | `POST`: `refine` no Zod. `PATCH`: no service, sobre a linha mesclada com o patch, numa transação; falha dá `400 { reason: 'invalid_body' }` (`InvalidContactError`). | PRD §5. |
| D6 | Extração | A LLM devolve `name`, `role`, `email` e `linkedinUrl` (sem nota). `ValidatedJobExtractor` limpa: email inválido e URL fora do LinkedIn viram `null`, contatos sem identidade e repetidos saem, corta em 5. Não há retry por contato inválido. | PRD §8: um contato ruim não derruba a extração, e o usuário revisa. |
| D7 | MCP | O `save_job` não aceita contatos; o `POST /applications` trata `contacts` ausente como lista vazia. | RF17 deixa contatos de fora. |
| D8 | UI na linha expandida | Lista com nome (ou email), cargo, `mailto:`, LinkedIn em nova aba e nota. "Editar" troca o item pelo mini-formulário; "Remover" pede confirmação inline. Um contato aberto por vez. Toda mudança recarrega os detalhes (`GET /applications/:id`), sem `router.refresh()`. Um 404 ao remover conta como já removido. | Contatos não mudam a lista nem o gráfico (não são mudança de status). |
| D9 | Formulário de revisão | `useFieldArray` com o mesmo `ContactFieldset` da linha expandida, um card por contato com botão de remover e "Adicionar contato". | Uma lista editável, como pede o RF12. |
