# WhatsApp na Belma Studio — integração e configuração

Guia do módulo **Redes Sociais → WhatsApp** do Bellman Studio (`/studio/social/whatsapp`).
A primeira parte é para você configurar a conta na Meta. A segunda é a documentação técnica.

> Informações da Meta conferidas em **01/12/2026** nas páginas oficiais citadas em cada seção. A Meta muda regras e preços (preços só no dia 1º de janeiro, abril, julho e outubro, com 1 mês de aviso). Antes de decidir, confira os links.

---

## Parte 1 — Para você: perguntas e passo a passo

### Como o módulo funciona, em uma frase

Você importa os contatos, escreve a mensagem com `{{nome}}`, confere a prévia de cada pessoa e envia de um destes jeitos:

| Modo | Como envia | Precisa da API da Meta? | Custo da Meta |
|---|---|---|---|
| **Envio assistido** | O Studio abre cada conversa no WhatsApp (link oficial `wa.me`) com o texto pronto. **Você** aperta enviar em cada uma e marca no Studio. | Não | Nenhum |
| **API oficial: modelo aprovado** | O Studio envia sozinho pela Cloud API, usando um modelo aprovado pela Meta. | Sim | Cobrado por mensagem entregue |
| **API oficial: texto livre** | Texto livre pela Cloud API, **só** para quem escreveu para o seu número nas últimas 24 horas. | Sim | Cobrado (ver custos) |

Para os seus ~60 contatos, o **envio assistido já funciona hoje**, sem configurar nada na Meta: são 60 cliques em "Abrir no WhatsApp" + "enviar". Para envio automático, siga o passo a passo abaixo.

---

### A. Preciso comprar um chip?

**Recomendado: sim, um número só para a empresa.** Motivos tirados da documentação oficial ([Números de telefone](https://developers.facebook.com/docs/whatsapp/cloud-api/phone-numbers)):

- O número precisa ser **seu**, ter código do país e DDD, e **conseguir receber SMS ou ligação** para a verificação (código de 6 dígitos). A Meta recomenda número de **celular**; fixo e VoIP podem ter problema para receber o SMS.
- **Um número que já está no WhatsApp (pessoal ou WhatsApp Business) não pode ser registrado na API "a não ser que seja apagado antes".** Ou seja: usar seu número pessoal significa apagar a conta do WhatsApp dele, com conversas e grupos. **Não faça isso com o seu número pessoal.**
- Ao registrar, você cria um **PIN de verificação em duas etapas** (6 dígitos). Guarde: ele é pedido para mudar o PIN ou remover o número.
- Excluir um número da API só é possível pelo Gerenciador do WhatsApp, e **números que enviaram mensagens pagas nos últimos 30 dias não podem ser excluídos**.

**Posso continuar usando o aplicativo WhatsApp Business no mesmo número?** Existe a **coexistência** (o mesmo número no aplicativo e na API), mas com condições ([documentação](https://developers.facebook.com/docs/whatsapp/embedded-signup/custom-flows/onboarding-business-app-users/)):

- Só é oferecida **por um parceiro aprovado da Meta (Solution Partner ou Tech Provider)**, pelo fluxo de cadastro incorporado (Embedded Signup). Hoje a Bellman não é parceira; então, **na prática, para você agora a coexistência não está disponível** pela Belma Studio. Ela fica disponível se você conectar por um parceiro, ou quando a Bellman for aprovada como Tech Provider.
- Exige o WhatsApp Business **versão 2.24.17 ou mais nova**.
- Limitações quando o número está nos dois: grupos não vão para a API; mensagens temporárias e de visualização única ficam desligadas; listas de transmissão ficam desligadas (as que existem viram só leitura); localização em tempo real desligada; chamadas, catálogo, pedidos e status não funcionam pela API; os aparelhos conectados são desconectados no cadastro (dá para reconectar; Windows e WearOS não são suportados); velocidade fixa de 20 mensagens por segundo; o histórico sincronizado vai até 6 meses.
- Os países e outros requisitos detalhados não ficaram claros na página que consultei. **Não conte com a coexistência sem confirmar com o parceiro.**

**Resumo:** compre um chip novo, coloque num celular qualquer só para receber o SMS de verificação, e **não** instale o WhatsApp nele antes do registro na API.

---

### B. Preciso criar uma conta empresarial?

| Item | O que é | Obrigatório? |
|---|---|---|
| **Conta do Facebook pessoal** | Login para entrar nas ferramentas da Meta. Ninguém vê seu perfil. | Sim (é o seu acesso) |
| **Portfólio empresarial da Meta** (Meta Business Portfolio, antigo Gerenciador de Negócios) | A "empresa" dentro da Meta. Tudo fica pendurado nela. | Sim |
| **Meta Business Suite** | Painel para Facebook/Instagram. Não é necessário para a API. | Não |
| **Meta for Developers** | Site onde você cria o **app** que dá acesso à API. | Sim |
| **App da Meta** (caso de uso "Conectar com clientes pelo WhatsApp") | O "programa" autorizado a usar a API. | Sim |
| **Conta do WhatsApp Business (WABA)** | A conta de mensagens dentro do portfólio. A Meta está renomeando como "conta de mensagens"; o ID continua o mesmo. | Sim (criada no passo do app) |
| **WhatsApp Business Platform / Cloud API** | O serviço da Meta que envia as mensagens (hospedado pela Meta). | Sim |
| **Verificação da empresa** | Envio de documentos da empresa (CNPJ etc.) para a Meta. | **Não para começar.** Serve para subir o limite de 250 para 2.000 pessoas/dia e registrar mais números (de 2 para 20). |
| **Forma de pagamento** | Cartão/meio de pagamento na Central de Cobrança. | Sim para enviar modelos (mensagens pagas) |

---

### C. Quanto custa?

Fontes: [Preços da WhatsApp Business Platform](https://developers.facebook.com/docs/whatsapp/pricing/) e a planilha oficial **"BRL list rates"** da mesma página (consultadas em 01/12/2026).

**Como é cobrado (desde 1º/07/2025):** por **mensagem entregue** (não por mensagem enviada, nem por conversa). Mensagens que as pessoas mandam para você **não são cobradas**.

**Tabela oficial para o Brasil, em vigor desde 1º/10/2026** (por mensagem entregue):

| Categoria | Para que serve | Preço em reais | Preço em dólar |
|---|---|---|---|
| **Marketing** | Divulgação, convites, promoções, novidades | **R$ 0,3217** | US$ 0,0625 |
| **Utilidade** | Aviso sobre algo que a pessoa já pediu/contratou (pedido, cobrança, agendamento) | **R$ 0,035** | US$ 0,0068 |
| **Autenticação** | Códigos de verificação | **R$ 0,035** | US$ 0,0068 |
| **Serviço** | Respostas dentro das 24 h depois que a pessoa escreveu | **R$ 0,035** depois da franquia | US$ 0,0068 |

- **Franquia gratuita:** cada número tem **1.000 mensagens de serviço por mês grátis** (não acumula para o mês seguinte). Desde 1º/10/2026 a Meta cobra o serviço acima disso, e também cobra **utilidade dentro da janela de 24 h** (antes era grátis).
- **Faixas de volume:** utilidade e autenticação ficam mais baratas em volume alto (a planilha "BRL volume tiers" tem os valores). Marketing não tem faixa.
- **Entrada grátis por anúncio:** se a pessoa chega por um anúncio "Clique para WhatsApp", as mensagens da empresa nessa janela são grátis.
- **Mensalidade, taxa de cadastro do número ou de hospedagem da Cloud API:** **a página de preços da Meta não menciona nenhuma**. O que é cobrado são as mensagens.
- **Faturamento no Brasil:** desde 1º/07/2026 dá para pagar em **reais**, com nota da **Facebook Brasil**. Contas novas no Brasil podem ser criadas em BRL; quem estiver em dólar precisa migrar até **30/06/2027** (depois disso, contas que não são em BRL deixam de entregar no Brasil). A moeda é definida na criação da conta e não muda depois.
- **Cartão:** sim, precisa cadastrar uma forma de pagamento na [Central de Cobrança](https://business.facebook.com/latest/billing_hub/). Sem forma de pagamento, só saem as mensagens de serviço dentro da franquia. **Não encontrei na documentação confirmação de modalidade pré-paga**; os meios aceitos aparecem na própria Central de Cobrança.
- **Acompanhar gastos:** Central de Cobrança (faturas), Gerenciador do WhatsApp (análises) e o próprio Studio (contagem de envios por dia e mês na Visão geral; o webhook informa a categoria cobrada de cada mensagem).

**Exemplo realista (60 contatos):**

| Situação | Conta |
|---|---|
| 60 convites (modelo de **marketing**) | 60 × R$ 0,3217 = **R$ 19,30** |
| 60 avisos (modelo de **utilidade**) | 60 × R$ 0,035 = **R$ 2,10** |
| Responder quem escreveu, até 1.000 respostas no mês | **R$ 0,00** (franquia) |
| **Envio assistido** (wa.me, você aperta enviar) | **R$ 0,00** na Meta (é o seu WhatsApp normal) |

**Obrigatório x opcional:**

- Obrigatório para a API: as mensagens de modelo entregues (tabela acima) e a forma de pagamento cadastrada.
- Opcional: verificação da empresa (grátis, aumenta limites), chip novo (custo da operadora), anúncios.
- **Fora da conta da Meta:** a hospedagem da Belma Studio (Vercel/Supabase) é cobrada à parte e não muda com o WhatsApp.

---

### D. Posso perder minha conta?

Pode, e **não existe risco zero**. Os riscos reais e como o Studio ajuda:

| Risco | O que acontece | Como evitar (e o que o Studio faz) |
|---|---|---|
| **Ferramentas não oficiais** (Baileys, Venom, WPPConnect, robôs no WhatsApp Web) | Banimento do número | O Studio usa **só** a API oficial ou o link oficial `wa.me`. Nunca automatiza o WhatsApp Web. |
| **Enviar sem consentimento** | Denúncias e bloqueios derrubam a qualidade do número | O Studio exige **consentimento registrado** para enviar pela API e guarda como ele foi obtido. |
| **Reclamações/bloqueios** | A qualidade cai (avaliada pelos últimos 7 dias: bloqueios, denúncias, silenciamentos, arquivamentos); modelos são pausados; limites caem | Mensagens relevantes, para quem pediu; o Studio mostra a qualidade do número e respeita "SAIR". |
| **Violação de política** | Bloqueio da conta (erro 368) | Siga a [Política do WhatsApp Business](https://business.whatsapp.com/policy). Sem conteúdo proibido. |
| **Migração de número** | Perder o WhatsApp do aparelho | O Studio **nunca** registra nem migra número. Você faz isso conscientemente, com um chip novo. |
| **Modelos recusados/pausados** | Campanha não sai | O Studio só deixa enviar com modelo **aprovado** e mostra o motivo das falhas em português. |
| **Limites de envio** | Empresa nova: até **250 pessoas por 24 h** fora da janela de atendimento | O Studio tem limite diário configurável (padrão 250) e envia devagar (20/minuto). O limite sobe para 2.000 com a verificação da empresa ou 2.000 entregas de boa qualidade em 30 dias, e depois automaticamente para 10 mil, 100 mil e ilimitado. |

**Regras de ouro:** número exclusivo; só contatos que autorizaram; poucas mensagens e úteis; botão "SAIR" sempre respeitado; comece pequeno (10–20 pessoas) e acompanhe a qualidade.

---

### E. Passo a passo: do chip ao primeiro envio de teste

> Nada aqui é feito pelo Studio sozinho. Onde houver algo irreversível, está marcado com ⚠️.
> **Nunca cole token, senha ou App Secret no chat**: o token vai no campo protegido da tela "Número conectado"; o App Secret e o token de verificação vão nas variáveis da Vercel.

**1. Prepare o número**
1. Compre um chip novo e coloque em qualquer celular.
2. Confirme que ele recebe SMS e ligação.
3. **Não** instale o WhatsApp nele (se instalar, terá que apagar a conta depois ⚠️).

**2. Crie o portfólio empresarial (se ainda não tiver)**
1. Acesse [business.facebook.com](https://business.facebook.com) com seu Facebook.
2. Crie o portfólio com o nome da empresa e o e-mail comercial.
3. Em Configurações → Informações da empresa, preencha CNPJ, endereço e site (ajuda na verificação depois).

**3. Crie o app no Meta for Developers**
1. Acesse [developers.facebook.com](https://developers.facebook.com) → **Meus apps** → **Criar app**.
2. Caso de uso: **"Conectar com clientes pelo WhatsApp"** (Connect with customers through WhatsApp).
3. Escolha o portfólio criado no passo 2.

**4. Configure o produto WhatsApp**
1. No app, abra **WhatsApp → Configuração da API** (API Setup / Start using the API).
2. A Meta cria (ou pede para escolher) a **conta do WhatsApp Business** e oferece um **número de teste** grátis. Anote o **ID da conta do WhatsApp Business** (WABA ID).
3. Com o número de teste dá para testar enviando só para até 5 números cadastrados por você (o Studio mostra o erro 131030 se tentar outro).

**5. Coloque o seu número na Cloud API** ⚠️
1. Ainda em Configuração da API → **Adicionar número de telefone**.
2. Preencha o **nome de exibição** (o nome que as pessoas veem; a Meta pode revisar), categoria e descrição.
3. Escolha receber o código por **SMS** ou **ligação**, e digite o código.
4. Crie o **PIN de 6 dígitos** da verificação em duas etapas e guarde num lugar seguro.
5. Anote o **ID do número de telefone** (Phone Number ID). É diferente do número em si.

**6. Gere o token permanente (usuário do sistema)**
1. Em [business.facebook.com/settings](https://business.facebook.com/settings) → **Usuários → Usuários do sistema** → **Adicionar** (função Admin).
2. **Atribuir ativos:** o **app** (controle total) e a **conta do WhatsApp** (controle total).
3. **Gerar token:** escolha o app, validade **"Nunca"** e as permissões `whatsapp_business_messaging`, `whatsapp_business_management` e `business_management`.
4. Copie o token **uma vez** e cole direto no Studio (próximo passo). Não salve em bloco de notas, e-mail ou chat.
5. Não use o token temporário da tela de Configuração da API: ele vence rápido.

**7. Configure o webhook (status de entrega e respostas)**
1. Invente um texto aleatório com pelo menos 16 caracteres para ser o **token de verificação**.
2. Na Vercel → projeto `bellman` → **Settings → Environment Variables**, crie (marcando **Sensitive**, ambiente **Production**):
   - `WHATSAPP_VERIFY_TOKEN` = o texto que você inventou;
   - `WHATSAPP_APP_SECRET` = **Chave secreta do app** (Meta for Developers → app → **Configurações do app → Básico → Chave secreta do app** → Mostrar).
3. Faça um novo deploy (Vercel → Deployments → Redeploy) para as variáveis valerem.
4. No app da Meta → **WhatsApp → Configuração** (Configuration) → **Webhook → Editar**:
   - URL de retorno: `https://bellman-tech.vercel.app/api/studio/whatsapp/webhook`
   - Verificar token: o mesmo texto do item 1.
   - Clique em **Verificar e salvar**. (O Studio responde à verificação da Meta.)
5. Em **Campos do webhook**, assine **`messages`**.

**8. Variáveis de ambiente (resumo)**

| Variável | Onde pegar | Obrigatória |
|---|---|---|
| `WHATSAPP_APP_SECRET` | App da Meta → Configurações → Básico | Para o webhook |
| `WHATSAPP_VERIFY_TOKEN` | Você inventa | Para o webhook |
| `WHATSAPP_GRAPH_VERSION` | Opcional (padrão `v27.0`) | Não |

O **token**, o **WABA ID** e o **Phone Number ID** **não** vão em variáveis: ficam no Studio, por empresa (o token cifrado no banco).

**9. Conecte no Studio e teste a conexão**
1. Studio → **Redes Sociais → WhatsApp → Bellman → Número conectado**.
2. Preencha **WABA ID**, **Phone Number ID** e o **token** → **Conectar WhatsApp**. O Studio só **lê** os dados do número para conferir.
3. Clique em **Testar conexão**: deve aparecer o número, o nome, a qualidade e o limite.
4. Clique em **Ativar recebimento de status** (inscreve o app nos webhooks da conta; não muda o número).

**10. Crie (ou sincronize) um modelo de mensagem**
1. Studio → **Modelos de mensagens → Modelos aprovados pela Meta → Criar um modelo e enviar para aprovação**.
2. Use variáveis numeradas: `Olá, {{1}}! Temos uma novidade para você.` e dê um exemplo para cada uma (`{{1}}` = João).
3. Categoria: **Marketing** para divulgação/convite, **Utilidade** para aviso de algo que a pessoa já tem com você.
4. Aguarde a aprovação (minutos a horas) e clique em **Sincronizar com a Meta**.

**11. Primeiro envio controlado**
1. Em **Contatos**, cadastre **só você** (seu número pessoal), marcando o consentimento.
2. Crie a campanha **"API oficial: modelo aprovado"**, escolha o modelo, ligue `{{1}}` a "Primeiro nome do contato" e confira a prévia.
3. **Validar e preparar** → digite **ENVIAR** → **Iniciar envio pela API**.
4. Confira no seu celular e no Studio (Enviada → Entregue → Lida).
5. Só depois envie para um grupo pequeno de contatos reais que autorizaram.

---

## Parte 2 — Documentação técnica

### Arquitetura

```
Navegador (Studio)                    Servidor (Vercel, Next.js)                     Meta
──────────────────                    ──────────────────────────                     ────
Telas WhatsApp ── server actions ──▶  actions.ts (confere permissão)
  · planilha lida no navegador          │  · contatos/modelos/campanhas: sessão do usuário (RLS)
  · prévia calculada no navegador       │  · conexão/fila/destinatários: service role
                                        ▼
                                      lib/whatsapp/engine.ts ── cloud.ts ──HTTPS──▶  Graph API v27.0
                                        ▲   (fila, limites, preparação)               /{phone}/messages
Supabase pg_cron (2 min) ─────────────▶ /api/studio/social/tick ─▶ whatsappTick()    /{waba}/message_templates
                                                                                       │
Meta ─── POST assinado ───────────────▶ /api/studio/whatsapp/webhook ─▶ processWebhook ◀┘
```

- **Multiempresa:** tudo pertence a uma **entidade** (Bellman, FINC, Obra Fácil; no futuro, empresas clientes). As regras de acesso são as mesmas do Studio (`studio.can_see_entity`, `studio.can_write`, `studio.is_admin`). Cada empresa tem o próprio número, contatos, modelos e campanhas; nada é compartilhado.
- **Token:** cifrado com AES-256-GCM (`shared/social/crypto.ts`) em `studio_private.integration_secrets` (`wa_tok_<entidade>`), acessível só pela service role. Nunca vai ao navegador nem a logs; a tela mostra só a dica (`token_hint`).
- **Fila:** o agendador que já roda a cada 2 min (pg_cron → `/api/studio/social/tick`) chama `whatsappTick()` em paralelo ao Instagram, isolado (erro em um não afeta o outro). Ao iniciar uma campanha, uma rodada roda na hora.
- **Sem envio duplicado:** 1 destinatário por número por campanha (`unique (campaign_id, phone)`); a rodada **reserva** cada linha (`na_fila → enviando`) antes de chamar a Meta; se cair no meio, a linha vira "falhou (verificar)" e **não é reenviada sozinha**.
- **Limites:** por empresa (`whatsapp_settings`): envios por dia e por mês (planos Básico/Profissional/Empresarial), envios por minuto e máximo de contatos.
- **Regras da Meta aplicadas antes de enviar:** número conectado e token válido; modelo **APPROVED**; consentimento registrado; descadastro respeitado; texto livre só com mensagem do contato nas últimas 24 h; nenhuma variável vazia.
- **Status:** só avançam (enviada → entregue → lida); "falhou" vem com o motivo (traduzido para os códigos mais comuns).
- **Plataformas:** `src/lib/social/platforms.ts` lista as redes; a tela de escolha se monta dessa lista. TikTok e YouTube já estão lá como "em breve" (escondidos).

### Pastas e arquivos

```
web/src/lib/social/platforms.ts                 cards da tela Redes Sociais (WhatsApp, Instagram, TikTok/YouTube em breve)
web/src/lib/whatsapp/
  phone.ts        telefones (E.164, regras do Brasil, link wa.me)
  render.ts       variáveis {{nome}}… e parâmetros de modelos da Meta
  sheet.ts        leitura de CSV e XLSX no navegador + detecção de colunas
  labels.ts       rótulos, planos e ordem dos status
  cloud.ts        cliente da Cloud API (servidor) + tradução de erros
  engine.ts       preparação, fila de envio, limites, webhook (servidor)
  server.ts       empresa da rota + conexão
  webhook-signature.ts   conferência do X-Hub-Signature-256
  __tests__/      testes
web/src/app/studio/(app)/social/
  page.tsx                    escolha da plataforma (novo)
  instagram/page.tsx          lista do Instagram (era a antiga /studio/social; sem mudança interna)
  [slug]/…                    Instagram por empresa (inalterado)
  whatsapp/page.tsx           escolha da empresa
  whatsapp/[slug]/            layout com as 7 abas, actions.ts, ui.tsx, Bubble.tsx
    page.tsx (Visão geral) · campanhas/ · contatos/ · modelos/ · numero/ · historico/ · configuracoes/
web/src/app/api/studio/whatsapp/webhook/route.ts
web/supabase/migrations/0016_whatsapp.sql
```

### Rotas

| Rota | O que é |
|---|---|
| `/studio/social` | Escolha: WhatsApp ou Instagram |
| `/studio/social/instagram` | Lista do Instagram (antiga tela de Redes Sociais) |
| `/studio/social/<empresa>/…` | Instagram por empresa (**endereços antigos mantidos**) |
| `/studio/social/whatsapp` | Escolha da empresa |
| `/studio/social/whatsapp/<empresa>` | Visão geral |
| `…/campanhas`, `…/campanhas/<id>` | Campanhas e a campanha (editor, prévia, envio, destinatários) |
| `…/contatos` | Contatos, importação, descadastros |
| `…/modelos` | Modelos do Studio e modelos aprovados pela Meta |
| `…/numero` | Conectar WhatsApp, testar, desconectar, webhook |
| `…/historico` | Histórico de envios |
| `…/configuracoes` | Plano, limites, país padrão, palavras de descadastro |

### Endpoints

| Método | Caminho | Uso |
|---|---|---|
| `GET` | `/api/studio/whatsapp/webhook` | Verificação da Meta (`hub.mode`, `hub.verify_token`, `hub.challenge`) |
| `POST` | `/api/studio/whatsapp/webhook` | Eventos da Meta (assinatura obrigatória com `WHATSAPP_APP_SECRET`; sem ela, 401). Responde 200 na hora e processa em seguida; eventos repetidos são ignorados. |
| `POST` | `/api/studio/social/tick` | Já existia (pg_cron). Agora também roda a fila do WhatsApp. |

Chamadas à Meta (todas no servidor): `GET /{phone-number-id}`, `GET /{waba-id}`, `GET /{waba-id}/phone_numbers`, `GET|POST /{waba-id}/message_templates`, `GET|POST /{waba-id}/subscribed_apps`, `POST /{phone-number-id}/messages`.

### Tabelas (migração `0016_whatsapp.sql`, só aditiva)

| Tabela | Conteúdo |
|---|---|
| `whatsapp_connections` | 1 por empresa: IDs, número, nome, qualidade, limite, status (sem o token) |
| `whatsapp_settings` | Plano e limites por empresa, país padrão, palavras de descadastro |
| `whatsapp_contacts` | Contatos (nome, telefone E.164, empresa, status, consentimento + origem do consentimento, origem, etiquetas, última mensagem recebida) |
| `whatsapp_opt_outs` | Pedidos de descadastro (continuam valendo se o contato for reimportado) |
| `whatsapp_templates` | Modelos do Studio (independentes: a campanha guarda a cópia do texto) |
| `whatsapp_meta_templates` | Modelos sincronizados da Meta (só leitura) |
| `whatsapp_campaigns` | Campanhas (modo, status, texto/modelo copiado, mapa de variáveis, filtro de contatos, agendamento) |
| `whatsapp_campaign_recipients` | Destinatário por campanha: texto final, parâmetros, status, `wamid`, erro, horários |
| `whatsapp_messages` | Mensagens enviadas e recebidas pela API |
| `whatsapp_webhook_events` | Eventos crus do webhook (dedupe por SHA-256 do corpo; leitura só Sócio/Admin) |

RLS em todas. Leitura: membro que enxerga a empresa. Escrita pelo navegador só em contatos, descadastros, modelos e campanhas (quem pode editar). Conexão, limites, modelos da Meta, destinatários, mensagens e eventos: só o servidor grava, depois de conferir a permissão. Gatilhos: descadastro marca o contato e cancela pendências; contato reimportado que já pediu descadastro continua bloqueado.

### Como testar

- `npm test` (Vitest): telefones, variáveis, CSV/XLSX, assinatura do webhook, formato exato do envio de modelo, classificação de erros, nome do segredo, lista de plataformas.
- Teste ponta a ponta local, sem tocar em produção: `supabase start` (aplica todas as migrações num banco local), um servidor falso da Graph API (variável `WHATSAPP_GRAPH_BASE=http://127.0.0.1:3200`, só para teste) e o Studio com `next start`. Assim foram testados conexão, importação, modelos, campanhas assistida e por API, webhook (assinatura, status, "SAIR", eventos repetidos), permissões e celular.
- Em produção, o primeiro envio deve ser só para o seu número (passo 11).

### Como publicar

1. A migração `0016_whatsapp.sql` já foi aplicada no Supabase.
2. Push na `main` → a Vercel publica.
3. Para a API: configure `WHATSAPP_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN` na Vercel (Sensitive) e faça redeploy; depois siga os passos 7, 9 e 10.

### Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "A Meta recusou o token" | Token temporário, vencido ou sem permissão | Gere o token do usuário do sistema com as 3 permissões e validade "Nunca" |
| "Este número não pertence a esta conta" | WABA ID e Phone Number ID trocados ou de contas diferentes | Copie os dois da mesma tela de Configuração da API |
| Número como `ON_PREMISE` ou não registrado (133010) | Número ainda não registrado na Cloud API | Faça o passo 5 |
| Webhook não verifica | Variáveis não configuradas ou sem redeploy; token diferente | Confira `WHATSAPP_VERIFY_TOKEN` e faça redeploy |
| Status não atualizam | App não inscrito na conta ou campo `messages` não assinado | "Ativar recebimento de status" e assine `messages` |
| 131030 | Envio com número de teste para número não cadastrado | Cadastre o destino na lista de teste ou use seu número real |
| 131047 | Texto livre fora das 24 h | Use um modelo aprovado |
| 132001 | Modelo não aprovado ou idioma diferente | Sincronize e escolha um modelo aprovado |
| 131049 / 131050 | Meta segurou marketing ou a pessoa pediu para não receber | Respeite; tente outro dia ou não envie |
| Campanha "Pausada" sozinha | Token recusado ou número desconectado | Veja "Número conectado"; conecte de novo e clique em Retomar |
| "Envio interrompido: confira…" | A rodada caiu no meio do envio | Confira no WhatsApp se saiu; se não, duplique a campanha só para esse contato |

### Cadastro em 1 clique (Embedded Signup): avaliação

É o caminho para outras empresas conectarem o próprio número sem copiar IDs e token (e o único que oferece coexistência). Requisitos oficiais: a Bellman precisa ser **Tech Provider** (ou Solution Partner), com **app aprovado em acesso avançado** para `whatsapp_business_management` e `whatsapp_business_messaging`, verificação da empresa e da Bellman; sem verificação, o limite é de 10 empresas novas a cada 7 dias (200 depois). O fluxo devolve WABA ID, Phone Number ID e um código trocado no servidor por um token da empresa cliente; depois registra o número, inscreve o app nos webhooks e, no caso de Tech Provider, a empresa cliente cadastra a própria forma de pagamento. **Atenção:** as versões v2 e v3 do Embedded Signup foram descontinuadas em 15/10/2026; usar v4/v5. A estrutura do Studio (conexão por empresa, campo `method = 'embedded_signup'`, token por empresa) já está pronta para receber esse botão quando a aprovação existir.
