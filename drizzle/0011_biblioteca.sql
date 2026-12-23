-- Biblioteca: artes prontas guardadas e o histórico do que saiu em cada marca. Só a equipe vê.
ALTER TABLE pa_clients ADD COLUMN IF NOT EXISTS lines jsonb NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS pa_library (
  id serial PRIMARY KEY,
  client_id text NOT NULL REFERENCES pa_clients(id) ON DELETE CASCADE,
  title text NOT NULL,
  line text NOT NULL DEFAULT '',
  network text NOT NULL DEFAULT 'Instagram + LinkedIn',
  format text NOT NULL DEFAULT 'Post (imagem)',
  caption text NOT NULL DEFAULT '',
  cta text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  media jsonb NOT NULL DEFAULT '[]',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pa_library_client_idx ON pa_library (client_id);
CREATE TABLE IF NOT EXISTS pa_published (
  id serial PRIMARY KEY,
  client_id text NOT NULL REFERENCES pa_clients(id) ON DELETE CASCADE,
  date date NOT NULL,
  title text NOT NULL,
  line text NOT NULL DEFAULT '',
  format text NOT NULL DEFAULT '',
  url_instagram text,
  url_linkedin text,
  likes integer,
  comments integer,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pa_published_client_idx ON pa_published (client_id, date);
ALTER TABLE pa_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE pa_published ENABLE ROW LEVEL SECURITY;
