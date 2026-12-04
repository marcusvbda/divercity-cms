# Admin Interface

> Estado atual, verificado no código. Mudanças solicitadas ainda não implementadas entram em `## Mudanças pendentes` (seção abaixo da 2.12).

## 1. O que é

Interface administrativa do Divercity Park, em `/admin`: login, painel com navegação lateral, dashboard e telas de gestão do site e da operação do parque. Este spec cobre a casca (autenticação, roles, layout, navegação, dashboard, kit de componentes) e as telas que não têm spec própria (CMS, Horários, Valores, Passaportes, Clientes, Operação). As demais telas são só resumidas aqui, com link para o spec da feature.

## 2. Requisitos (estado atual)

### 2.1 Acesso e autenticação

- **Roles** (`UserRole`): `admin` e `operator`. Um usuário novo entra como `operator` (`User.role` default); usuários que já existiam foram preservados como `admin` (`prisma/backfill-user-roles.ts`). Não há UI para criar usuários nem para mudar a role (`prisma/reset-user-password.ts` e `prisma/backfill-user-roles.ts` são scripts).
- **Login** (`/admin/login`, `src/lib/auth.ts`): NextAuth com `CredentialsProvider` "Supabase" (`supabase.auth.signInWithPassword`), sessão JWT. No primeiro login faz `upsert` do `User` (id do Supabase, e-mail, nome de `user_metadata.name`) e traz a role do banco; guarda o `supabaseAccessToken` no JWT. A cada refresh da sessão revalida o token no Supabase (`getUser`; falha vira `token.error = "InvalidToken"`) e relê a role. Com sessão válida, `/admin/login` redireciona `operator` para `/admin/operacao` e `admin` para `/admin`.
- **Tela de login:** `AuthCard` "Entrar" / "Acesse o painel do Divercity Park"; E-mail e Senha (`loginSchema`: "Email obrigatório", "Email inválido", "Mínimo 6 caracteres"), campo de senha com mostrar/ocultar, link "Esqueci minha senha", botão "Entrar" / "Entrando..."; credencial recusada mostra "E-mail ou senha inválidos"; sucesso vai para `callbackUrl` (padrão `/admin`) por `window.location.href`. Página `noindex` ("Entrar — Admin Divercity").
- **Esqueci a senha** (`/admin/login/esqueci-senha`): e-mail → `supabaseBrowser.auth.resetPasswordForEmail` com retorno em `/admin/login/redefinir-senha`; sucesso "E-mail enviado" ("Verifique sua caixa de entrada e clique no link para redefinir sua senha. O link expira em 1 hora.") + "Voltar ao login"; erro "Não foi possível enviar o e-mail. Tente novamente."
- **Redefinir senha** (`/admin/login/redefinir-senha?code=`): troca o `code` por sessão (`exchangeCodeForSession`, uma vez, e limpa a URL); "Verificando link...", "Link inválido" / "Link inválido ou expirado." + "Solicitar novo link"; formulário "Nova senha" e "Confirmar nova senha" (`resetPasswordSchema`: mínimo 8 caracteres, uma maiúscula, um número, "As senhas não coincidem"); `auth.updateUser`; "Senha redefinida!" e redireciona ao login em 3 s; erro "Não foi possível redefinir a senha."
- **`proxy.ts`** (`withAuth`, matcher `/admin` e `/admin/:path*`): `/admin/login*` é público; as demais rotas exigem JWT com `supabaseAccessToken` cujo `exp` não expirou (senão redireciona a `/admin/login`). `operator` só acessa `/admin/login` e `/admin/operacao*`; qualquer outra rota sob `/admin` redireciona para `/admin/operacao`. O proxy não cobre `/api`.
- **Layout do painel** (`(panel)/layout.tsx`): sem sessão ou com `session.error`, redireciona a `/admin/login`; `SessionGuard` faz `signOut` quando a sessão passa a ter erro.
- **APIs** (`src/lib/authz.ts`): `requireRole([...])` devolve 401 `Não autenticado` / 403 `Acesso negado`. `getAuthenticatedSession` aceita também a sessão injetada pelo servidor MCP (`/api/mcp`, usuário `admin` via OAuth do Supabase; telas de consentimento em `/oauth/consent`). Rotas de `/api/admin/{customers,services,passport-types,hours,faqs,bot-config,contract-templates,contract-variables,contracts,parties}` exigem `admin`; `/api/tickets/operate*` aceitam `admin` e `operator`; as rotas do CMS (`content-types`, `content-components`, `component-field-values`, `component-instance-field-values`) só exigem sessão (qualquer role; ver "Pontos em aberto"). Server actions de Configurações: `updateFeature` e as de API tokens exigem `admin`; `updateSettings` e `revalidateCMS*` não conferem role.

### 2.2 Casca do painel

- **Layout:** `SidebarProvider` com `Sidebar` recolhível em ícones (`collapsible="icon"`), `Header` fixo, conteúdo `px-4 py-6 sm:px-6`, `Toaster` (`sonner`, `richColors`, canto superior direito) e `Footer` ("©{ano} Divercity Park"). Tema do admin em `admin-theme.css` (fonte Geist, escopo `data-admin-theme`); só tema claro. Componentes de UI do admin em `src/components/admin/ui/` (shadcn base-vega).
- **Sidebar:** logo do CMS (`NavBar.Logo.url`, via `getContentType('NavBar')`) ou o ícone com "Divercity Park" se faltar; link da logo para `/admin`. Com a sidebar recolhida, grupos com filhos viram menu flutuante à direita. Itens (`nav-config.ts`):
  - `admin`: "Ver site" (`/`, nova aba, nunca fica ativo), Dashboard (`/admin`, exato), CMS (filhos "Cache" `/admin/cms` e um por tipo de conteúdo editável, `GET /api/admin/content-types?limit=100&sort=name&editable=true`, para `/admin/cms/component-types/{id}`), Clientes, Salão de Festas ("Agenda" `/admin/parties`, "Modelos de contrato" `/admin/contract-templates`, com badge do número de festas `pending`, `GET /api/admin/parties?status=pending&perPage=1`, `queryKey ['admin','parties','pending-count']`), Valores (`/admin/services`), Horários (`/admin/hours`), FAQs (`/admin/faqs`), Operação ("Visão geral", "Validar ticket", "Ingressos") e Configurações ("Integrações" `/admin/settings`, "Features", "API tokens", "Chat bot" `/admin/chat-bot`). Os dois dados da sidebar só são buscados para `admin` logado.
  - `operator`: só "Ver site" e Operação.
  - Item ativo: por `exact`, por prefixo (`activePath`) ou igualdade.
- **Header:** botão da sidebar + breadcrumb (só a partir de `sm`) montado dos segmentos da URL com rótulos de `SEGMENT_LABELS` (`admin` → Dashboard, `cms`, `component-types` → "Tipos de conteúdo" sem link, `customers` → Clientes, `services` → Valores, `passport-types` → Passaportes, `contract-templates`, `parties` → "Salão de Festas", `contracts`, `contract`, `operacao`, `validar`, `ingressos`, `settings`, `new` → Novo; segmento sem rótulo, como ids e `hours`/`faqs`/`chat-bot`, aparece cru) e `ProfileDropdown` (avatar com as 2 primeiras letras do nome, nome, e-mail e "Sair", que chama `signOut` com retorno ao login).

### 2.3 Dashboard

- `/admin` (só `admin`): "{Bom dia|Boa tarde|Boa noite}, {nome}!" pelo horário do navegador, data por extenso e o texto "Bem-vindo ao painel de administração do Divercity Park. Gerencie o conteúdo do site e controle o cache em um só lugar." Seção "Funcionalidades" com 2 cartões:
  - "Reservas de Festas": `GET /api/admin/parties?status=pending&perPage=1` (mesma query da sidebar); com pendentes, badge "N pendente(s)", texto "N reserva(s) nova(s) aguardando contato pelo WhatsApp." e link para `/admin/parties?status=pending`; sem pendentes, badge "Em dia", "Nenhuma reserva pendente no momento." e link para `/admin/parties`; "Carregando..." durante a carga.
  - "Gerenciador de Conteúdo": link para `/admin/cms`.

### 2.4 Kit de componentes e padrões de tela

- **Regras:** componentes do admin ficam em `src/components/admin/**` e não importam `@/components/ui/*` (exceção: `contract-preview`); dados com React Query (`useQuery`/`useMutation`), feedback por toast do `sonner`, textos em pt-BR.
- **`DataTable`** (`src/components/admin/data-table.tsx`): props `queryKey`, `endpoint`, `columns` (`key`, `header`, `sortable`, `render`), `filters` (`search`, `select`, `date`), `actions`, `onRowClick`, `defaultPerPage` (15). Chama `GET {endpoint}?page&perPage&sort&dir&{filtros}` e espera `{ data, pagination }`. Filtros `select`/`date` num bloco acima, buscas `search` numa barra com ícone; o estado inicial dos filtros vem da query string da URL, mas as mudanças não voltam para a URL; qualquer mudança de filtro, ordenação ou tamanho volta à página 1. Ordenação por clique no cabeçalho (alterna asc/desc, `aria-sort`); linhas por página 10/15/25/50; rodapé "Mostrando X–Y de N" / "Nenhum resultado", "Anterior"/"Próxima" e janela de 3 páginas com reticências; 5 skeletons ao carregar; vazio "Nenhum item encontrado".
- **`EventCalendar`** (`src/components/admin/calendar/`): visões Mês/Semana/Dia, atalhos de teclado M/W/D (ignorados em campos de texto), "Hoje", setas anterior/próximo, semana começando no domingo, locale pt-BR, botão de novo evento (`newEventHref`/`newEventLabel`), clique no evento navega (`getEventHref`). Usado na Agenda de festas.
- **`status-selects.tsx`:** `PartyStatusSelect` e `ContractStatusSelect` (ver [party-contracts](../party-contracts/spec.md)).
- **Editores:** `TipTapEditor` (modelos de contrato) e `MarkdownField` (campos do Chat bot).
- **Formulários:** `useState` ou `react-hook-form` + `zod` conforme a tela, `Field`/`FieldLabel`/`FieldError`, botão com estado "Salvando..."; páginas "Novo" e "Editar" redirecionam para a lista após salvar.

### 2.5 CMS (`/admin/cms`, só `admin`)

- **Cache** (`/admin/cms`, `CMSContent`): "Seções do CMS" / "Conteúdo carregado dinamicamente do banco de dados"; badge "N seções"; "Limpar todos" (`revalidateCMSCache`, tag `cms`; "Limpando...", "Todos limpos!", "Erro. Tente novamente."); alerta "Atenção" (alterações só aparecem no site depois de limpar o cache da seção); um cartão por `ContentType` (todos, inclusive os não editáveis) com iniciais, nome, tag `cms:{nome}`, botão de limpar só aquela seção (`revalidateCMSType`) e "Limpo às HH:mm:ss".
- **Tipo de conteúdo** (`/admin/cms/component-types/[id]`, 404 se o id for inválido ou inexistente): título com o nome do tipo e um cartão por componente (nome e "ID #n"); clicar abre um `Sheet` (50% da tela) que carrega `GET /api/admin/content-components/[id]` (skeletons; "Nenhum campo cadastrado.").
- **Edição dos campos** (`ComponentCards`): campos simples = um input por valor (`PUT /api/admin/component-field-values/[id]` com `{ value }`, que revalida `cms:{tipo}`); campos que referenciam instâncias (`General/Link`, `General/Cta` etc.) = linhas com um input por subcampo, "Adicionar" (`POST /api/admin/component-field-values` com `{ componentFieldId, templateComponentId, subFields }`), remover linha (`DELETE .../[id]`, apaga a instância) e editar subcampos (`PUT /api/admin/component-instance-field-values/[id]`). "Salvar" pede confirmação ("Confirmar" / "Cancelar") antes de gravar; toasts "Salvo com sucesso" / "Erro ao salvar". O site público só vê a mudança depois de limpar o cache. Não há upload de imagem (valores de imagem são URLs em texto).
- `GET /api/admin/content-types` (`page`, `limit` ≤ 100, `sort`, `order`, `filter` por nome, `editable`) e `PUT /api/admin/content-types/[id]` (renomear; 400/404/409) completam a API; a UI não usa o `PUT`. Detalhes do modelo EAV e de `getContentType` no `CLAUDE.md`.

### 2.6 Horários (`/admin/hours`, só `admin`)

- **Lista:** "Horários de funcionamento" / "Horários de funcionamento exibidos no site e na API de conteúdo"; `DataTable` (`GET /api/admin/hours`, `search` por rótulo, `sort` `id`|`label`|`createdAt`, 15 por página); colunas "Rótulo" (com badge da `key` do sistema, se houver) e "Horário" (`{abertura}h às {fechamento}h`); ações editar e remover (só sem `key`, `confirm('Remover este horário?')`, toasts "Horário removido" / erro da API ou "Erro ao remover horário"); botão "Novo horário".
- **Formulário** (`HourForm`; "Novo horário" e edição): Rótulo (obrigatório), Abertura (inteiro 0 a 23) e Fechamento (inteiro 1 a 24, depois da abertura); mostra a "Chave do sistema" quando há `key`. Mensagens "Rótulo é obrigatório", "Informe um horário entre 0 e 23", "Informe um horário entre 1 e 24", "Fechamento deve ser depois da abertura". Toasts "Horário criado com sucesso" / "Erro ao criar horário", "Horário atualizado" / "Erro ao atualizar horário".
- **API:** `POST`/`PUT` validam com `BusinessHourSchema` (400 `flatten()`), 404 `Not found`; `DELETE` de horário com `key` → 403 "Este horário é utilizado pelo sistema e não pode ser removido, apenas editado."; toda gravação revalida a tag `business-hours`. Model `BusinessHour` (`key?` único, `label`, `opening`, `close`). Os horários alimentam o site e a API de conteúdo (`getBusinessHours`, cache `max`).

### 2.7 Valores (`/admin/services`, só `admin`)

- **Página** "Valores" / "Valores do salão de festas e dos passaportes", com abas "Salão de festas" e "Passaportes" (`?tab=passaportes` abre a segunda). Regras de cálculo e uso nas compras: [pricing](../pricing/spec.md).
- **Aba "Salão de festas"** (`Service`): "Valores usados no orçamento e na reserva de festas"; `DataTable` (`GET /api/admin/services`, `search` por nome, `sort` `name`|`createdAt`, 15 por página) com colunas Nome (badge `key`), "Dia de semana" e "Fim de semana" (BRL); ações editar e remover (só sem `key`; `confirm('Remover este serviço? Isso pode afetar cálculos que dependem dele.')`; toasts "Serviço removido" / erro da API / "Erro ao remover serviço"); botão "Novo serviço".
- **Formulário** (`ServiceForm`): "Nome do serviço" (obrigatório), "Valor dia de semana (R$)" e "Valor fim de semana (R$)" (≥ 0, passo 0,01; "Valor inválido"); mostra a "Chave do sistema" quando há `key`. `ServiceSchema` na API (400 `flatten()`). Serviços do sistema (`party_salon`, `party_passport_package`, `party_passport_single`) têm `key`: só editáveis; `DELETE` → 403 "Este serviço é utilizado pelo sistema e não pode ser removido, apenas editado." Model `Service` (`key?` único, `name`, `weekdayPrice`, `weekendPrice`, Decimal 10,2).

### 2.8 Passaportes (aba "Passaportes" de `/admin/services`; `/admin/passport-types/**`, só `admin`)

- **Lista** (`PassportTypesTab`): "Valores por duração, usados na compra antecipada e na vitrine do site"; `DataTable` (`GET /api/admin/passport-types`, `search` por nome, 50 por página por padrão na API, ordem `sort` e depois `durationMinutes`) com Nome (badge "Fixo" se tem `key`, "Inativo" se `active = false`), Duração (min) e os quatro valores (criança segunda a quinta, criança sexta a domingo e feriados, acompanhante segunda a quinta, acompanhante sexta a domingo e feriados); ações editar e remover (só sem `key`); toasts "Tipo de passaporte removido" / erro da API / "Erro ao remover tipo de passaporte"; botão "Novo passaporte".
- **Formulário** (`PassportTypeForm`): Nome ("Ex: 2 Horas"), Duração (minutos), os quatro valores (R$, ≥ 0; "Nome é obrigatório", "Valor inválido") e checkbox "Ativo (disponível para compra no site)". Em passaporte fixo, duração e "Ativo" ficam desabilitados.
- **API:** `PassportTypeSchema` (400 `flatten()`); `PUT` de passaporte fixo recusa desativar ("Passaporte fixo não pode ser desativado.", 400) e mudar a duração ("A duração de um passaporte fixo não pode ser alterada.", 400); `DELETE`: fixo → 403 "Este passaporte é fixo do sistema e não pode ser removido, apenas editado."; já usado por criança ou acompanhante de uma compra → 403 "Este tipo de passaporte já foi usado em compras e não pode ser removido. Desative-o em vez disso." Toda gravação revalida a tag `passport-types`. Model `PassportType` (`id` cuid, `key?`, `name`, `durationMinutes`, quatro preços, `active`, `sort`).

### 2.9 Festas e contratos

- Agenda (`/admin/parties`: lista e calendário), nova festa, detalhe com abas "Dados" e "Contrato", cancelar/excluir, status (inclui "Realizada", aplicada automaticamente depois do dia da festa), pagamento (com valor por extenso), pendências (flag na lista e aviso no detalhe), decoração, nomes dos convidados (com link para o cliente preencher e a "Lista de entrada" para imprimir), "Respostas do cliente", link e PDF do contrato: descritos em [party-contracts](../party-contracts/spec.md) (2.4 e 2.5). As rotas `/api/admin/{parties,contracts}/**` exigem `admin`.

### 2.10 Modelos de contrato e Clientes

- **Modelos de contrato** (`/admin/contract-templates/**`): lista, formulário com `TipTapEditor`, variáveis e rótulos — [party-contracts](../party-contracts/spec.md) (2.6).
- **Clientes** (`/admin/customers/**`): lista, formulário e detalhe — [party-contracts](../party-contracts/spec.md) (2.9). Na lista, "Remover este cliente?" chama `DELETE /api/admin/customers/[id]` (`admin`), que não trata erro: cliente com festa gera falha de FK (500) e a UI mostra o toast "Cliente removido" mesmo assim (ver "Pontos em aberto").

### 2.11 Operação (`/admin/operacao/**`, roles `admin` e `operator`)

- Entrada e saída do parque por ticket (`TicketPass`: um por criança e por acompanhante). Fluxo de compra, regras e e-mails: [ticket-in-advance](../ticket-in-advance/spec.md) (2.9 e 2.10); este spec só lista as telas.
- **Visão geral** (`/admin/operacao`, server component com `connection()`): "Visão geral" / "Resumo rápido da operação do parque hoje", botão "Validar ticket" e 4 contadores de tickets: "No parque agora" (`checked_in`), "Aguardando entrada" (`not_used` de pedidos `paid`), "Check-ins hoje" e "Check-outs hoje" (por `checkedInAt`/`checkedOutAt` desde 00:00 do servidor); cartão "Como usar".
- **Validar ticket** (`/admin/operacao/validar`): "Operação — Entrada e Saída"; campo "Código do ticket" (maiúsculas, até 12 caracteres, "XYZ123") + "Buscar", e "Leitor de QR Code" ("Ativar câmera" / "Fechar câmera", `QrScanner` carregado só no cliente); ambos levam a `/admin/operacao/validar/[shortCode]`.
- **Tela do ticket** (`/admin/operacao/validar/[shortCode]`): `GET /api/tickets/operate/[shortCode]` (404 "Ticket não encontrado. Confira o código."); mostra titular, passaporte, status ("Aguardando entrada", "Em uso no parque", "Finalizado"), valor, tempo contratado, telefone, "Outros tickets desta compra", contador ao vivo (1 s) e `refetchInterval` enquanto em uso; check-in (`POST .../check-in`, `window.confirm`, toast "Check-in realizado com sucesso") e check-out (card "Confirmar check-out" com tempo contratado/utilizado/extra; `POST .../check-out`; toast "Check-out realizado com sucesso"; "Saída registrada com tempo excedente — confira o valor extra a cobrar no caixa." ou "Saída registrada dentro do tempo contratado. Nada a cobrar."). Erros 409 da API aparecem como toast (compra não paga/cancelada, check-in já feito, ticket finalizado, sem check-in em andamento). O check-out grava `overtimeMinutes = max(0, round(minutos decorridos) − tempo contratado)`.
- **Ingressos** (`/admin/operacao/ingressos`, `GET /api/tickets/operate`): lista por compra com filtros de busca ("Buscar por nome, telefone, e-mail ou código..."), pagamento e status de ticket, tempo restante ao vivo, "Nenhum item encontrado" e botão de tentar de novo no erro.

### 2.12 Outras telas do admin

- **FAQs** (`/admin/faqs`): [faqs](../faqs/spec.md).
- **Chat bot** (`/admin/chat-bot`, menu Configurações): [bot-config](../bot-config/spec.md).
- **Configurações** (`/admin/settings`: abas Google, Instagram e Stripe, rotulada "Integrações" no menu; `/admin/settings/features`; `/admin/settings/api-tokens`): [site-settings](../site-settings/spec.md) e [content-api](../content-api/spec.md).

## 3. Anexos e referências

- Template AdminCN (repositório): https://github.com/shadcnstudio/shadcn-nextjs-admincn-admin-template-free
- Template AdminCN (página/demo): https://shadcnstudio.com/templates/admin-dashboard/admincn-free

## 4. Pontos em aberto

Itens abaixo vieram do levantamento do código. São **possíveis bugs ou lacunas**, não comportamento esperado. Servem de insumo para a refatoração.

**Segurança**

- APIs do CMS (`content-types`, `content-components`, `component-field-values`, `component-instance-field-values`) e as actions `revalidateCMS*` aceitam qualquer role autenticada (um `operator` consegue editar o CMS chamando a API).
- `updateSettings` (settings) não checa sessão nem role e não valida chaves. `settings/page.tsx` envia ao client os valores dos segredos (Stripe, Google, Instagram), guardados em texto puro.
- Webhook `/api/webhooks/docusign` sem validação de assinatura; `void`/`declined` cancelam o contrato mas não a festa.
- `[id]/contract/page.tsx` injeta `contract.body` e `fieldValues` via `dangerouslySetInnerHTML` sem sanitizar.
- `LoginForm` usa `callbackUrl` sem validar (possível redirecionamento externo).

**Casca e navegação**

- `SiteHeader`: `/admin` casa por prefixo com todas as rotas, então Clientes, Festas, Operação etc. mostram "Dashboard"; há dois `<h1>` em algumas telas.
- `nav-main`: o item "Ver site" (`/`) fica sempre ativo; itens usam `<a>` (recarrega a página).
- `nav-secondary.tsx` e três formulários de login/senha em `src/components/` (`login-form`, `esqueci-senha-form`, `redefinir-senha-form`) não são importados em lugar nenhum.
- Dashboard promete "controle o cache" mas não tem controle de cache; erro na contagem de festas aparece como "Em dia".
- `console.log("[DEBUG] …")` esquecido em `ForgotPasswordForm`.
- A query de pendentes da sidebar dispara antes da sessão carregar, inclusive para `operator`.
- Texto do erro de câmera diz "campo manual abaixo", mas o campo está acima.
- Cores `text-gray-*` fixas em Dashboard e Settings em vez de tokens do tema.
- Não há UI para criar usuários nem promover roles.

**Listagens e erros**

- `DataTable`: sem estado de erro (401/403/500 viram "Nenhum item encontrado"), busca sem debounce, filtros não vão para a URL. Telas de detalhe da Operação tratam qualquer erro como "Compra não encontrada".
- `page`, `perPage`, `status`, `dir` não são validados nas APIs (valores inválidos geram 500).
- Erros Zod chegam como objeto; `parties/[id]` (editar) passa esse objeto ao `toast.error` (`parties/new` já trata `error` em texto e o erro de `contract`).
- DELETE de clientes, serviços e modelos não trata erro no front (toast de sucesso mesmo com falha); cliente ou modelo em uso gera 500 por FK; apagar o modelo padrão deixa a reserva pública sem modelo.
- DELETE de passaporte checa só crianças, não acompanhantes.
- Busca de cliente por CPF com pontuação não encontra (banco guarda só dígitos).

**CMS**

- `POST`/`DELETE` de `component-field-values` e `PUT` de `component-instance-field-values` não chamam `revalidateTag`; só o `PUT` de valor simples revalida.
- `SimpleFieldEditor` e `InstanceFieldEditor` não checam `res.ok` (mostram "Salvo com sucesso" mesmo com erro) e não ressincronizam após salvar (linhas novas podem duplicar).
- Campo `multiple` sem nenhuma instância não mostra input nem "Adicionar".
- Erro no GET do componente deixa o Sheet em branco, sem mensagem.
- `getContentType` faz `JSON.parse` sem `try/catch` e retorna `any`.
- A visão geral lista tipos não editáveis; a sidebar não.
- `PUT /api/admin/content-types/[id]` (renomear tipo) existe sem uso na UI.
- Não há upload de imagem (regra do projeto manda imagens no Supabase Storage).

**Festas e contratos**

- Resolvido: o `PUT /api/admin/parties/[id]` usa `UpdatePartySchema` (sem `status`) e não altera mais o status; a troca de status é feita por `PATCH /api/admin/parties/[id]/status`.
- Fuso: o form envia hora como UTC (`…Z`) mas lê em hora local; em UTC-3 a hora desloca 3 h a cada edição. Filtro de data da API usa UTC.
- Conflito de data: a regra agora é uma festa por dia (`isSlotAvailable`, dia UTC), usada em `POST` e `PUT` (só se o dia mudou) e no formulário (consulta `GET /api/admin/parties?date=`); há também regras de horário (`src/lib/party-schedule.ts`). Restam: duração padrão 4 h (admin) vs 3 h (público) e ausência de constraint no banco. Detalhes em [`party-contracts`](../party-contracts/spec.md).
- Dropdown de modelos no `PartyForm` traz só os 15 primeiros; calendário usa as 100 primeiras festas, sem filtro de mês.
- `festa_status` sai em inglês no contrato (`contract-variables` agora lista nomes fixos e os valores monetários e datas já saem formatados).
- Trocar o modelo pelo formulário da festa não altera o corpo do contrato (só "Aplicar modelo" na aba "Contrato", `POST /api/admin/contracts/[id]/apply-template`, copia o corpo). Editar um modelo altera contratos `in_review` já enviados ao DocuSign.
- `mark-sent` e `toggle-link` não checam o status do contrato.
- `/admin/parties/contracts` não tem link de acesso.
- Rota de contratos do cliente exige e-mail, mas e-mail é opcional no cadastro e na reserva pública.

**Operação**

- "Check-ins hoje" e "Check-outs hoje" usam o fuso do servidor; "No parque agora" conta compras, não pessoas.
- "Extra (minutos iniciados)" na tela usa `ceil` dos segundos e o servidor grava `round` dos minutos.
- Rótulo "Telefone / WhatsApp" mostra só `guardianPhone`.
- Check-in usa `window.confirm`; check-out usa card de confirmação.
- QR lido não tem validação de formato antes de navegar.
- Cada linha `checked_in` da lista cria um `setInterval` próprio.
- Datas: `formatDateOnly` em UTC, `formatTime` no fuso do navegador.

**Em andamento fora desta feature**

- Os specs [`pricing`](../pricing/spec.md) e [`ticket-in-advance`](../ticket-in-advance/spec.md) descrevem Valores, Passaportes e Operação do lado da regra de negócio; este spec descreve as telas. Se um mudar, reconciliar o outro com `/update-feature-spec`.
- Não verificado: tempo de expiração do access token (config do Supabase).
