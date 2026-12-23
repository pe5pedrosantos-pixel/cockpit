-- PE5 Artes dentro do cockpit: clientes, pessoas, marcas, peças, versões, recados, arquivos e avisos.
CREATE TABLE IF NOT EXISTS pa_clients (
  id text PRIMARY KEY,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#ffc43a',
  company_id integer REFERENCES companies(id) ON DELETE SET NULL,
  sort integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  notices boolean NOT NULL DEFAULT true,
  brand jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pa_people (
  id serial PRIMARY KEY,
  client_id text NOT NULL REFERENCES pa_clients(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text,
  is_active boolean NOT NULL DEFAULT true,
  session_version integer NOT NULL DEFAULT 1,
  link_hash text UNIQUE,
  link_expires_at timestamptz,
  failed integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pa_people_client_idx ON pa_people (client_id);
CREATE TABLE IF NOT EXISTS pa_pieces (
  id text PRIMARY KEY,
  client_id text NOT NULL REFERENCES pa_clients(id) ON DELETE CASCADE,
  title text NOT NULL,
  network text NOT NULL DEFAULT '',
  format text NOT NULL DEFAULT '',
  pillar text NOT NULL DEFAULT '',
  pub_date date,
  caption text NOT NULL DEFAULT '',
  cta text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'novo',
  briefing text NOT NULL DEFAULT '',
  published_link text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pa_pieces_client_idx ON pa_pieces (client_id, status);
CREATE TABLE IF NOT EXISTS pa_versions (
  id text PRIMARY KEY,
  piece_id text NOT NULL REFERENCES pa_pieces(id) ON DELETE CASCADE,
  n integer NOT NULL,
  media jsonb NOT NULL DEFAULT '[]',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  team_decision text,
  team_comment text,
  team_by text,
  team_at timestamptz,
  decision text,
  decided_by text,
  decided_person integer REFERENCES pa_people(id) ON DELETE SET NULL,
  decided_at timestamptz,
  UNIQUE (piece_id, n)
);
CREATE TABLE IF NOT EXISTS pa_comments (
  id serial PRIMARY KEY,
  piece_id text NOT NULL REFERENCES pa_pieces(id) ON DELETE CASCADE,
  version_id text REFERENCES pa_versions(id) ON DELETE SET NULL,
  person_id integer REFERENCES pa_people(id) ON DELETE SET NULL,
  author text NOT NULL,
  from_client boolean NOT NULL,
  internal boolean NOT NULL DEFAULT false,
  body text NOT NULL DEFAULT '',
  liked text NOT NULL DEFAULT '',
  audio_url text,
  audio_seconds integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pa_comments_piece_idx ON pa_comments (piece_id);
CREATE TABLE IF NOT EXISTS pa_files (
  id serial PRIMARY KEY,
  client_id text NOT NULL REFERENCES pa_clients(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'material',
  name text NOT NULL,
  url text NOT NULL,
  content_type text NOT NULL DEFAULT '',
  size integer,
  variant text,
  author text NOT NULL,
  from_client boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pa_files_client_idx ON pa_files (client_id);
CREATE TABLE IF NOT EXISTS pa_knowledge (
  id serial PRIMARY KEY,
  client_id text REFERENCES pa_clients(id) ON DELETE CASCADE,
  title text NOT NULL,
  kind text NOT NULL DEFAULT 'regras',
  body text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pa_notices (
  id serial PRIMARY KEY,
  client_id text NOT NULL REFERENCES pa_clients(id) ON DELETE CASCADE,
  person_id integer REFERENCES pa_people(id) ON DELETE SET NULL,
  email text NOT NULL,
  name text NOT NULL,
  kind text NOT NULL,
  dedupe text UNIQUE,
  subject text NOT NULL,
  pieces jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'na_fila',
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pa_notices_client_idx ON pa_notices (client_id, created_at);
ALTER TABLE pa_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_pieces ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_notices ENABLE ROW LEVEL SECURITY;
