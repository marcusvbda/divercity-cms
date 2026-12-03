# Precificação

> Estado atual, descrito a partir do código. Este documento descreve o que o sistema faz hoje; o que o usuário quiser mudar entra em `## Mudanças pendentes`.

## 1. O que é

Tudo o que define, calcula e exibe preço no sistema, em quatro frentes:

1. **Ingressos antecipados** (compra online com Stripe): preços por `PassportType`, descontos e acompanhante gratuito/pago, calculados só no servidor.
2. **Orçamento de festas** (reserva pública do salão): preços por `Service`, calculados só no servidor.
3. **Vitrine de preços do site público** (seção "Preços" da home): os valores vêm de `PassportType` (os mesmos da compra antecipada); o CMS guarda só os textos e a organização dos cards.
4. **Valor do contrato de festa** (admin): valor do contrato de cada festa, sugerido a partir do orçamento do salão e editável.

Quem cadastra os preços: o `admin`, na tela "Valores" (`/admin/services`: aba "Salão de festas" = `Service`, aba "Passaportes" = `PassportType`) e, para os textos da vitrine, no CMS. Quem consome: o público (compra, orçamento, home), o admin (contrato) e a operação.

As regras de elegibilidade e fluxo da compra de ingressos (acompanhante gratuito, termo, limite de 1 acompanhante do grupo, checkout, Stripe, tickets) continuam em [`../ticket-in-advance/spec.md`](../ticket-in-advance/spec.md); a **precificação** dos ingressos é deste documento.

## 2. Requisitos (estado atual)

### 2.1 Ingressos: dados de preço

- **`PassportType`**: `key?` (único; passaporte fixo do sistema), `name`, `durationMinutes`, `weekdayChildPrice`, `weekendChildPrice`, `weekdayCompanionPrice`, `weekendCompanionPrice` (`Decimal(10,2)`), `active` (padrão `true`), `sort` (padrão 0). Os valores vêm do banco, cadastrados pelo admin; não há preço no código.
- **Passaportes fixos:** os que têm `key` (`passport_30min`, `passport_1h`, `passport_2h`, `passport_3h`; criados pela migration `20261009154537_passport_type_fixed_key` e pelo seed). Podem ter nome e preços editados, mas não podem ser excluídos, desativados nem ter a duração alterada (regras na seção 2.3).
- `TicketChild.unitPrice` e `TicketCompanion.unitPrice` (padrão 0) gravam o preço calculado no momento da compra; `TicketOrder.totalAmount` grava o total.
- Só passaportes `active` entram no cálculo; passaporte inexistente ou inativo é erro.

### 2.2 Ingressos: regras de cálculo (`priceOrder`, só no servidor)

Em `src/lib/ticket-pricing.ts`. O frontend nunca envia preço, idade nem desconto; o servidor recalcula tudo.

- **Dia da visita:** `visitDayType` = `weekday` ou `weekend`, **escolhido pelo comprador** na tela ("Segunda a quinta (exceto feriados)" / "Sexta a domingo e feriados"). O sistema não pede data da visita nem deriva o tipo de dia de uma data. Define qual dos preços é usado (semana ou fim de semana/feriado).
- **Criança:** preço de criança do passaporte escolhido para o dia. **Desconto de 50%** se tiver menos de 12 meses ou se `isPNE`; os descontos não se acumulam (continua 50%). A idade em meses é calculada no servidor a partir de `birthDate`, na data da compra.
- **Acompanhante gratuito vinculado a criança:** só para criança com menos de 60 meses e `hasCompanion = true`; preço `0`, sem passaporte.
- **Acompanhante do grupo (pago):** sem vínculo com criança; preço de acompanhante do passaporte escolhido para ele, para o dia. Máximo 1 por compra.
- **Total** = soma dos preços de crianças e acompanhantes. Valores trafegam como string com 2 casas (`toFixed(2)`).
- Violações de regra (`TicketPricingError`) voltam como HTTP 400 com mensagem em português.
- Não há cupom, taxa, parcelamento nem acréscimo; Stripe cobra o `total` calculado (itens de valor 0 ficam fora das linhas do Stripe).

### 2.3 Ingressos: API, cadastro e telas

- `GET /api/tickets/passport-types` (público): `{ data }` com os passaportes ativos (ordem `sort`, depois `durationMinutes`; campos `id`, `name`, `durationMinutes` e os 4 preços como string com 2 casas). Vem de `getActivePassportTypes` (`src/lib/passport-types.ts`), cacheado (`'use cache'`, tag `passport-types`, `cacheLife('max')`); as rotas de escrita do admin chamam `revalidateTag('passport-types', 'max')`.
- `POST /api/tickets/quote` (público): exige a feature `advance_purchase` ligada (senão 403 "Compra antecipada indisponível no momento."); recebe `visitDayType`, crianças e acompanhantes; devolve, por criança, `name`, `passportTypeId`, `passportTypeName`, `ageMonths`, `isPNE`, `hasCompanion` e `unitPrice`; por acompanhante, `name`, `isFree`, `passportTypeName` e `unitPrice`; e `total`. 400 em validação ou regra.
- Checkout `/compra-antecipada`: o seletor de passaporte (`PassportTypeCard`) mostra nome, duração e o preço de criança ou de acompanhante conforme o dia escolhido; o resumo (`CartSummaryPanel`) mostra o preço de cada criança e acompanhante ("Gratuito" para o vinculado) e o total em BRL. O valor vem do quote (`POST` por `useMutation`, debounce de 500 ms em `useTicketCart`); o botão "Pagar {total}" só habilita com o quote pronto. Detalhes de fluxo em `ticket-in-advance`.
- **Cadastro dos passaportes (admin, só `admin`):** aba "Passaportes" de `/admin/services` (`?tab=passaportes`; `/admin/passport-types` só redireciona para ela) e API `/api/admin/passport-types`: CRUD com nome, duração e os 4 preços (`>= 0`), ativo. Regras da API (`PUT`/`DELETE`): passaporte fixo não pode ser desativado (400 "Passaporte fixo não pode ser desativado."), nem ter a duração alterada (400 "A duração de um passaporte fixo não pode ser alterada.") nem ser excluído (403 "Este passaporte é fixo do sistema e não pode ser removido, apenas editado."); passaporte usado por criança ou acompanhante de uma compra não pode ser excluído (403, "Desative-o em vez disso."). Detalhes da tela em `admin-interface` (seção 2.8).

### 2.4 Festas: dados e regras de cálculo

Em `src/lib/party-budget.ts`.

- **`Service`**: `key` (opcional, único), `name`, `weekdayPrice`, `weekendPrice` (`Decimal(10,2)`). O orçamento usa três serviços pela `key`: `party_salon` (salão), `party_passport_package` (pacote de passaportes) e `party_passport_single` (passaporte avulso); são os serviços fixos do sistema (criados pelo seed; não podem ser excluídos, só editados). Sem a chave cadastrada, o cálculo falha com `Serviço "<key>" não cadastrado. Configure em /admin/services.` (HTTP 500).
- **Dia:** o preço de fim de semana vale para **sábado e domingo** na data da festa, no fuso `America/Sao_Paulo`; feriado **não** entra (diferente dos ingressos, onde o comprador escolhe).
- **Duração da festa:** 3 horas (`PARTY_DURATION_MS`), usada pelo fim padrão da reserva pública, pela checagem de horário e no rótulo "Salão (3 horas)". No admin, o fim padrão é 4 h (festa criada sem horário de término e eventos da agenda).
- **Disponibilidade** (`isSlotAvailable`): a data fica indisponível se já existe festa não cancelada no mesmo dia (UTC); o horário de término não é considerado. Regras de horário em [`../party-contracts/spec.md`](../party-contracts/spec.md) (2.3).
- **Pacote de passaportes:** tamanho fixo de 10 (`PASSPORT_PACKAGE_SIZE`; o rótulo do orçamento é "1x pacote de 10 passaportes"); o preço do pacote é o do serviço `party_passport_package`.
- **Cálculo** (`computeQuote`), conforme `paymentOption`:
  - `salon_only` ("Opção A — Somente salão"): total = preço do salão; os campos de passaporte ficam `null`.
  - `salon_and_passports` ("Opção B — Salão + adiantamento de passaportes"): total = salão + 1 pacote + `passportSingleCount` × preço do avulso. `passportSingleCount` é inteiro `>= 0` ("Passaportes avulsos extras").
- Os valores são `number` em JS (não `Decimal`) no cálculo; ao gravar vão para colunas `Decimal(10,2)`.
- Sem desconto, cupom ou taxa.

### 2.5 Festas: API e telas

- `GET /api/party-budget/quote?date=&paymentOption=&passportSingleCount=` (público; exige a feature `party_budget`, senão 403 "Orçamento de festa indisponível no momento."): valida os parâmetros (400 `Parâmetro "date" é obrigatório`/`inválido`, `"paymentOption" inválido`, `"passportSingleCount" deve ser um inteiro ≥ 0`) e devolve `available`, `salonPrice`, `passportPackagePrice`, `passportSinglePrice`, `passportSingleCount`, `total` e `breakdown` (linhas `{label, value}`: "Salão (3 horas)", "1x pacote de 10 passaportes", "{n}x passaporte avulso adicional"). Erro de cálculo: 500 com a mensagem. Não aplica as regras de horário (essas ficam em `/api/party-budget/availability` e na reserva).
- `POST /api/party-budget/reservations` (público; feature `party_budget`): recalcula o orçamento no servidor (`computeQuote`), ignorando qualquer valor do cliente, e grava em `Party`: `paymentOption`, `salonPrice`, `passportPackagePrice`, `passportSinglePrice`, `passportSingleCount` e `totalPrice`. Os preços ficam congelados na reserva; mudar o `Service` depois não altera festas já criadas. Antes de gravar valida as regras de horário (400), a disponibilidade do dia (409 "Data/horário indisponível — já existe uma festa agendada neste horário") e a existência de um modelo de contrato padrão (500). Cria o cliente por CPF (upsert), a festa `pending` e o contrato `draft`; resposta 201 `{ partyId }`.
- `OrcamentoWizard`: consulta o quote (React Query, `passportSingleCount: 0`) quando há data e mostra os preços do salão e, na Opção B, do pacote e dos avulsos; o total exibido é somado no cliente a partir desses preços e dos avulsos escolhidos (o servidor recalcula na reserva). Ao escolher a Opção B, os avulsos começam em `max(0, crianças − 10)` e podem ser ajustados. Durante o carregamento mostra "Calculando orçamento...", em erro a mensagem da API; data indisponível mostra aviso.
- **Cadastro dos serviços (admin, só `admin`):** aba "Salão de festas" de `/admin/services` e API `/api/admin/services`: CRUD com nome e os dois preços (`>= 0`); a `key` não é editável e só existe nos serviços do sistema; serviço com `key` não pode ser excluído (403). Detalhes da tela em `admin-interface` (seção 2.7).
- Os dados de preço da festa (`salonPrice`, `totalPrice` etc.) não são editáveis no admin da festa.

### 2.6 Vitrine de preços do site público

- Seção `Precos` (`#precos`) da home. Os cards de valor vêm de `getActivePassportTypes()` (os mesmos passaportes ativos da compra antecipada, mesma ordem), passados por `src/app/page.tsx` ao componente; o CMS (ContentType `PriceSection`) fornece `Section` (badge, title, subtitle) e `Content` (`prices[]` = grupos com `title`, `subtitle`, `color`, `dayType`; `disclaimers[]`, renderizados em Markdown).
- Cada grupo de `prices` usa os preços de `weekday` ou de `weekend` conforme seu `dayType` (campo do template `General/Price`, migration `20261024130000_price_day_type`); sem `dayType`, o primeiro grupo é `weekday` e os demais `weekend`. Cada card mostra o nome do passaporte, o preço de criança (`R$45` ou `R$45,50`) e "Acompanhante R$…". A vitrine mostra o preço cheio, sem os descontos de 50%.
- Alterar o preço de um passaporte no admin altera a vitrine (e a compra antecipada); título, subtítulo, cor e rótulo de dia de cada grupo e os disclaimers continuam no CMS. Os serviços de festa (`Service`) não aparecem na vitrine; a seção `Festas` da home não mostra preço.
- Edição dos textos pelo admin do CMS (campos de texto de uma linha). Leitura cacheada (`'use cache'`, tag `cms:PriceSection`); os passaportes têm a tag própria `passport-types`.

### 2.7 Valor do contrato de festa (admin)

- `Contract.value` (`Decimal(10,2)`) é o valor do contrato, separado de `Party.totalPrice`. No formulário de nova festa e na aba "Contrato", o campo "Valor do contrato" vem preenchido com `salonPrice` do `GET /api/party-budget/quote` (`salon_only`, para a data e hora da festa) até o admin digitar outro valor; se o quote falha, o campo fica vazio com o aviso "Não foi possível obter o valor do salão; informe o valor."
- Abaixo do campo aparece o valor **por extenso** (ex.: "mil e duzentos reais"), gerado por `currencyToWordsPtBR` (`src/lib/currency-words.ts`, até 999 bilhões; "um real", "centavos", "de reais" em milhões exatos). Nos modelos de contrato, a variável `{{contrato_valor}}` sai em BRL (`R$ 1.200,00`) e `{{contrato_valor_extenso}}` com o texto por extenso; vazias se não há valor.
- Status de pagamento, parcial e escolha do cliente: [`../party-contracts/spec.md`](../party-contracts/spec.md) (2.5 e 2.7).

### 2.8 Invariantes

- O preço cobrado e gravado é sempre o calculado no servidor; o cliente só envia escolhas (passaporte, dia, contagens).
- Preços dos ingressos vêm de `PassportType`; os da festa vêm de `Service` por `key`; a vitrine do site usa `PassportType` para os valores.
- Passaportes e serviços com `key` não podem ser excluídos; passaportes fixos também não podem ser desativados nem ter a duração alterada.

## 3. Anexos e referências

- Compra de ingressos (fluxo, regras de elegibilidade, Stripe, tickets): [`../ticket-in-advance/spec.md`](../ticket-in-advance/spec.md).
- Telas admin de Valores (serviços) e Passaportes: [`../admin-interface/spec.md`](../admin-interface/spec.md) (seções 2.7 e 2.8).
- Contrato e pagamento da festa: [`../party-contracts/spec.md`](../party-contracts/spec.md).

## 4. Pontos em aberto

- Feriado: ingressos dependem da escolha do comprador ("Sexta a domingo e feriados"); o preço da festa só considera sábado e domingo, embora as regras de horário da festa (`party-schedule.ts`) já usem a lista de feriados `FERIADOS` do bot (`party-holidays.ts`). Uma festa num feriado de dia de semana usa o horário de domingo/feriado, mas o preço de dia de semana (parece inconsistência; confirmar com o cliente).
- Conteúdo não verificável pelo código: valores cadastrados em `PassportType` e `Service` (o seed cria os iniciais), quais passaportes e serviços existem no banco de produção (o backfill de `key` da migration só marca passaportes já existentes com 30, 60, 120 e 180 min) e o conteúdo do CMS `PriceSection` (`prices` com `dayType`, `disclaimers`).
- Desconto de 50% por idade e PNE, limites de 12 e 60 meses, tamanho do pacote (10) e duração da festa (3 h; 4 h como fim padrão no admin) são constantes no código, não configuráveis pelo admin.
- A vitrine mostra o preço cheio; o desconto de 50% (menos de 12 meses ou PNE) só aparece no resumo da compra.
- O total do `OrcamentoWizard` é calculado no cliente; só a reserva recalcula no servidor.
