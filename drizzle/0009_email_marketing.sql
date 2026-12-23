-- E-mail marketing por marca. Idempotente.
CREATE TABLE IF NOT EXISTS em_brands (
  id serial PRIMARY KEY,
  public_id text NOT NULL UNIQUE,
  company_id integer REFERENCES companies(id) ON DELETE SET NULL,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  color text NOT NULL DEFAULT '#6a2be0',
  logo_url text,
  -- resend | sendgrid | rd | null (a decidir)
  provider text,
  -- cifrados com chave derivada do AUTH_SECRET; nunca voltam para a tela
  api_key_enc text,
  api_key_hint text,
  webhook_id text,
  webhook_secret_enc text,
  domain text,
  domain_id text,
  domain_status text,
  domain_records jsonb,
  from_name text,
  from_local text,
  reply_to text,
  footer_address text,
  footer_reason text,
  daily_limit integer NOT NULL DEFAULT 100,
  tested_at timestamp,
  paused boolean NOT NULL DEFAULT false,
  pause_reason text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS em_contacts (
  id serial PRIMARY KEY,
  brand_id integer NOT NULL REFERENCES em_brands(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  phone text,
  organization text,
  job_title text,
  area text,
  seniority text,
  uf text,
  city text,
  relation text,
  source text,
  -- como a pessoa entrou na base (cliente, cadastro, evento, indicacao...)
  consent text NOT NULL,
  -- ativo | descadastrado | devolvido | reclamou
  status text NOT NULL DEFAULT 'ativo',
  status_at timestamp,
  tags text[] NOT NULL DEFAULT '{}',
  notes text,
  last_sent_at timestamp,
  last_opened_at timestamp,
  last_clicked_at timestamp,
  created_by text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (brand_id, email)
);
CREATE INDEX IF NOT EXISTS em_contacts_status_idx ON em_contacts (brand_id, status);
CREATE TABLE IF NOT EXISTS em_segments (
  id serial PRIMARY KEY,
  brand_id integer NOT NULL REFERENCES em_brands(id) ON DELETE CASCADE,
  name text NOT NULL,
  rules jsonb NOT NULL DEFAULT '[]',
  created_by text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS em_campaigns (
  id serial PRIMARY KEY,
  brand_id integer NOT NULL REFERENCES em_brands(id) ON DELETE CASCADE,
  title text NOT NULL,
  subject text NOT NULL DEFAULT '',
  preheader text NOT NULL DEFAULT '',
  blocks jsonb NOT NULL DEFAULT '[]',
  segment_id integer REFERENCES em_segments(id) ON DELETE SET NULL,
  -- nome do público na hora do envio
  audience text,
  -- rascunho | enviando | agendada | enviada | parada | cancelada
  status text NOT NULL DEFAULT 'rascunho',
  status_note text,
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_by text,
  approved_by text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS em_campaigns_brand_idx ON em_campaigns (brand_id, status);
CREATE TABLE IF NOT EXISTS em_sends (
  id serial PRIMARY KEY,
  brand_id integer NOT NULL REFERENCES em_brands(id) ON DELETE CASCADE,
  campaign_id integer NOT NULL REFERENCES em_campaigns(id) ON DELETE CASCADE,
  contact_id integer REFERENCES em_contacts(id) ON DELETE SET NULL,
  email text NOT NULL,
  token text NOT NULL UNIQUE,
  -- fila | enviando | agendado | enviado | entregue | devolvido | reclamou | falhou | cancelado
  status text NOT NULL DEFAULT 'fila',
  batch_key text,
  claimed_at timestamptz,
  provider_id text,
  error text,
  sent_at timestamptz,
  delivered_at timestamptz,
  opened_at timestamptz,
  open_count integer NOT NULL DEFAULT 0,
  clicked_at timestamptz,
  click_count integer NOT NULL DEFAULT 0,
  unsubscribed_at timestamptz,
  UNIQUE (campaign_id, email)
);
CREATE INDEX IF NOT EXISTS em_sends_campaign_idx ON em_sends (campaign_id, status);
CREATE INDEX IF NOT EXISTS em_sends_contact_idx ON em_sends (contact_id);
CREATE INDEX IF NOT EXISTS em_sends_sent_idx ON em_sends (brand_id, sent_at);
CREATE TABLE IF NOT EXISTS em_events (
  id serial PRIMARY KEY,
  event_id text NOT NULL,
  brand_id integer NOT NULL REFERENCES em_brands(id) ON DELETE CASCADE,
  send_id integer REFERENCES em_sends(id) ON DELETE CASCADE,
  type text NOT NULL,
  url text,
  at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, event_id)
);
CREATE INDEX IF NOT EXISTS em_events_send_idx ON em_events (send_id, type);
-- o cockpit fala direto com o banco; a API pública do Supabase não enxerga estas tabelas
ALTER TABLE em_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE em_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE em_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE em_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE em_sends ENABLE ROW LEVEL SECURITY;
ALTER TABLE em_events ENABLE ROW LEVEL SECURITY;
INSERT INTO em_brands (public_id, company_id, name, slug, color, provider, from_name, from_local, reply_to, footer_reason)
SELECT replace(gen_random_uuid()::text, '-', ''), (SELECT id FROM companies WHERE slug = 'pedro-santos'),
  'Pedro Santos', 'pedro-santos', '#FF5C39', 'resend', 'Pedro Santos', 'pedro', 'comercial@pe5antos.com',
  'Você recebe este e-mail porque comprou o livro ou se cadastrou com o Pedro Santos.'
WHERE NOT EXISTS (SELECT 1 FROM em_brands WHERE slug = 'pedro-santos');
