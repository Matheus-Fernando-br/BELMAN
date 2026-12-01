-- WhatsApp (Redes Sociais): contatos, modelos, campanhas e conexão com a Cloud API oficial da Meta.
-- Multiempresa: tudo pertence a uma entidade (Bellman, FINC, Obra Fácil… e, no futuro, empresas clientes),
-- com as mesmas regras de acesso do resto do Studio (studio.can_see_entity / can_write).
-- O token de acesso NÃO fica nestas tabelas: vai cifrado (AES-256-GCM) em studio_private.integration_secrets.
-- Migração só aditiva: não altera nem apaga nada que já existe.

-- ---------------------------------------------------------------- conexão (1 número por empresa)
create table if not exists public.whatsapp_connections (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null unique references public.entities (id) on delete cascade,
  status text not null default 'disconnected' check (status in ('disconnected', 'connected', 'error')),
  integration text not null default 'cloud_api' check (integration in ('cloud_api')),
  method text not null default 'manual' check (method in ('manual', 'embedded_signup')),
  waba_id text,
  phone_number_id text,
  display_phone_number text,
  verified_name text,
  business_name text,
  name_status text,
  quality_rating text,
  messaging_limit text,
  code_verification_status text,
  platform_type text,
  token_hint text,
  webhooks_subscribed boolean not null default false,
  last_checked_at timestamptz,
  last_error text,
  connected_at timestamptz,
  connected_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create unique index if not exists whatsapp_connections_phone_uidx on public.whatsapp_connections (phone_number_id) where phone_number_id is not null;

-- ---------------------------------------------------------------- configurações e limites (preparado para planos)
create table if not exists public.whatsapp_settings (
  entity_id uuid primary key references public.entities (id) on delete cascade,
  plan text not null default 'basico' check (plan in ('basico', 'profissional', 'empresarial')),
  max_contacts int not null default 1000 check (max_contacts > 0),
  monthly_send_limit int not null default 1000 check (monthly_send_limit >= 0),
  daily_send_limit int not null default 250 check (daily_send_limit >= 0),
  sends_per_minute int not null default 20 check (sends_per_minute between 1 and 80),
  default_country text not null default '55' check (default_country ~ '^[0-9]{1,3}$'),
  opt_out_keywords text[] not null default array['SAIR', 'PARAR', 'CANCELAR', 'STOP', 'DESCADASTRAR'],
  opt_out_footer text not null default 'Se não quiser mais receber mensagens, responda SAIR.',
  append_opt_out_footer boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- ---------------------------------------------------------------- contatos
create table if not exists public.whatsapp_contacts (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (phone ~ '^[1-9][0-9]{7,14}$'), -- E.164 sem o "+"
  company text check (company is null or char_length(company) <= 120),
  status text not null default 'ativo' check (status in ('ativo', 'descadastrado', 'bloqueado')),
  consent boolean not null default false,
  consent_at timestamptz,
  consent_source text check (consent_source is null or char_length(consent_source) <= 200),
  source text not null default 'manual' check (source in ('manual', 'importacao', 'whatsapp')),
  tags text[] not null default '{}',
  notes text check (notes is null or char_length(notes) <= 2000),
  last_inbound_at timestamptz, -- última mensagem recebida dele (abre a janela de 24 h)
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (entity_id, phone)
);
create index if not exists whatsapp_contacts_entity_idx on public.whatsapp_contacts (entity_id, status, name);

-- pedidos de descadastro (oposição): valem mesmo se o contato for apagado e reimportado
create table if not exists public.whatsapp_opt_outs (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id) on delete cascade,
  phone text not null check (phone ~ '^[1-9][0-9]{7,14}$'),
  source text not null default 'manual' check (source in ('manual', 'palavra_chave', 'importacao')),
  reason text check (reason is null or char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (entity_id, phone)
);

-- ---------------------------------------------------------------- modelos de texto do Studio (independentes das campanhas)
create table if not exists public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  category text not null default 'personalizada' check (category in ('convite', 'comunicado', 'aviso', 'divulgacao', 'cobranca', 'lembrete', 'personalizada')),
  body text not null check (char_length(body) between 1 and 4096),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- modelos aprovados na Meta (sincronizados da conta WhatsApp Business; só leitura no Studio)
create table if not exists public.whatsapp_meta_templates (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id) on delete cascade,
  meta_id text not null,
  name text not null,
  language text not null,
  category text not null,
  status text not null,
  parameter_format text not null default 'POSITIONAL',
  body text not null default '',
  components jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (entity_id, name, language)
);

-- ---------------------------------------------------------------- campanhas
create table if not exists public.whatsapp_campaigns (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  -- assistido: o Studio prepara e abre a conversa (wa.me); a pessoa aperta "enviar" no WhatsApp.
  -- api_modelo: envio pela Cloud API com modelo aprovado pela Meta (pode iniciar conversa).
  -- api_texto: texto livre pela Cloud API, só para quem escreveu nas últimas 24 h.
  mode text not null default 'assistido' check (mode in ('assistido', 'api_modelo', 'api_texto')),
  status text not null default 'rascunho' check (status in ('rascunho', 'em_preparacao', 'agendada', 'em_andamento', 'concluida', 'pausada', 'com_falhas')),
  body text not null default '' check (char_length(body) <= 4096), -- cópia do texto: editar o modelo não muda a campanha
  template_id uuid references public.whatsapp_templates (id) on delete set null,
  meta_template_id uuid references public.whatsapp_meta_templates (id) on delete set null,
  meta_template_name text,
  meta_template_language text,
  meta_template_category text,
  meta_template_body text,
  meta_parameter_format text,
  variable_map jsonb not null default '{}'::jsonb,
  contact_filter jsonb not null default '{}'::jsonb,
  selected_contact_ids uuid[] not null default '{}',
  scheduled_at timestamptz,
  prepared_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index if not exists whatsapp_campaigns_entity_idx on public.whatsapp_campaigns (entity_id, created_at desc);
create index if not exists whatsapp_campaigns_due_idx on public.whatsapp_campaigns (status, scheduled_at);

-- destinatários: uma linha por contato por campanha (impede envio duplicado)
create table if not exists public.whatsapp_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.whatsapp_campaigns (id) on delete cascade,
  entity_id uuid not null references public.entities (id) on delete cascade,
  contact_id uuid references public.whatsapp_contacts (id) on delete set null,
  name text not null,
  phone text not null,
  rendered_text text not null default '',
  params jsonb not null default '[]'::jsonb,
  status text not null default 'pendente' check (status in ('pendente', 'na_fila', 'enviando', 'enviada', 'entregue', 'lida', 'falhou', 'ignorada', 'enviada_manual')),
  skip_reason text,
  wamid text unique,
  error_code text,
  error_message text,
  attempts int not null default 0,
  queued_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz,
  opened_at timestamptz, -- modo assistido: quando a conversa foi aberta (NÃO significa enviada)
  manual_marked_at timestamptz,
  manual_marked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (campaign_id, phone)
);
create index if not exists whatsapp_recipients_campaign_idx on public.whatsapp_campaign_recipients (campaign_id, status);
create index if not exists whatsapp_recipients_queue_idx on public.whatsapp_campaign_recipients (status, queued_at) where status in ('na_fila', 'enviando');

-- mensagens (saída e entrada) para histórico e janela de 24 h
create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id) on delete cascade,
  contact_id uuid references public.whatsapp_contacts (id) on delete set null,
  recipient_id uuid references public.whatsapp_campaign_recipients (id) on delete set null,
  direction text not null check (direction in ('out', 'in')),
  phone text not null,
  wamid text unique,
  type text not null default 'text',
  body text,
  status text,
  pricing_category text,
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_messages_entity_idx on public.whatsapp_messages (entity_id, created_at desc);

-- eventos crus do webhook (auditoria e reprocessamento); só Sócio/Admin lê
create table if not exists public.whatsapp_webhook_events (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid references public.entities (id) on delete set null,
  phone_number_id text,
  dedupe_key text not null unique,
  payload jsonb not null,
  processed_at timestamptz,
  error text,
  received_at timestamptz not null default now()
);
create index if not exists whatsapp_webhook_events_entity_idx on public.whatsapp_webhook_events (entity_id, received_at desc);

-- ---------------------------------------------------------------- acesso (RLS)
do $$
declare t text;
begin
  -- leitura: membros que enxergam a empresa
  foreach t in array array['whatsapp_connections', 'whatsapp_settings', 'whatsapp_contacts', 'whatsapp_opt_outs', 'whatsapp_templates',
    'whatsapp_meta_templates', 'whatsapp_campaigns', 'whatsapp_campaign_recipients', 'whatsapp_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (studio.is_member() and studio.can_see_entity(entity_id))', t || '_read', t);
  end loop;
  -- escrita pelo navegador (via ações do servidor com a sessão do usuário): quem pode editar a empresa
  foreach t in array array['whatsapp_contacts', 'whatsapp_opt_outs', 'whatsapp_templates', 'whatsapp_campaigns'] loop
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (studio.can_write() and studio.can_see_entity(entity_id)) with check (studio.can_write() and studio.can_see_entity(entity_id))', t || '_write', t);
  end loop;
  -- conexão, limites, modelos da Meta, destinatários, mensagens e eventos: só o servidor grava
  -- (service role, depois de conferir a permissão), para ninguém forçar status ou envio pelo navegador.
  foreach t in array array['whatsapp_connections', 'whatsapp_settings', 'whatsapp_contacts', 'whatsapp_opt_outs', 'whatsapp_templates',
    'whatsapp_meta_templates', 'whatsapp_campaigns'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function studio.touch_updated_at()', t || '_touch', t);
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function studio.audit()', t || '_audit', t);
  end loop;
end $$;

-- destinatários mudam de status a cada evento da Meta: só carimbo de horário, sem auditoria linha a linha
drop trigger if exists whatsapp_campaign_recipients_touch on public.whatsapp_campaign_recipients;
create trigger whatsapp_campaign_recipients_touch before update on public.whatsapp_campaign_recipients for each row execute function studio.touch_updated_at();

alter table public.whatsapp_webhook_events enable row level security;
revoke all on public.whatsapp_webhook_events from anon, authenticated;
grant select on public.whatsapp_webhook_events to authenticated;
drop policy if exists whatsapp_webhook_events_read on public.whatsapp_webhook_events;
create policy whatsapp_webhook_events_read on public.whatsapp_webhook_events for select to authenticated
  using (studio.is_admin() and entity_id is not null and studio.can_see_entity(entity_id));

-- descadastro registrado → contato marcado como descadastrado e sem consentimento
create or replace function studio.whatsapp_apply_opt_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.whatsapp_contacts set status = 'descadastrado', consent = false
   where entity_id = new.entity_id and phone = new.phone and status <> 'descadastrado';
  -- pendências ainda não enviadas deste número deixam de ser enviadas
  update public.whatsapp_campaign_recipients set status = 'ignorada', skip_reason = 'Pediu para não receber mensagens'
   where entity_id = new.entity_id and phone = new.phone and status in ('pendente', 'na_fila');
  return new;
end $$;
revoke all on function studio.whatsapp_apply_opt_out() from public;
drop trigger if exists whatsapp_opt_outs_apply on public.whatsapp_opt_outs;
create trigger whatsapp_opt_outs_apply after insert on public.whatsapp_opt_outs for each row execute function studio.whatsapp_apply_opt_out();

-- contato novo (ou reimportado) que já pediu descadastro continua bloqueado
create or replace function studio.whatsapp_guard_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.whatsapp_opt_outs o where o.entity_id = new.entity_id and o.phone = new.phone) then
    new.status := 'descadastrado';
    new.consent := false;
  end if;
  return new;
end $$;
revoke all on function studio.whatsapp_guard_contact() from public;
drop trigger if exists whatsapp_contacts_guard on public.whatsapp_contacts;
create trigger whatsapp_contacts_guard before insert or update of phone, status, consent on public.whatsapp_contacts for each row execute function studio.whatsapp_guard_contact();
