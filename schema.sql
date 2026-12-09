CREATE TABLE IF NOT EXISTS properties (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  location TEXT NOT NULL,
  property_type TEXT NOT NULL,
  property_condition TEXT NOT NULL DEFAULT 'Resale',
  media JSONB NOT NULL DEFAULT '[]'::jsonb,
  land_size TEXT NOT NULL DEFAULT '',
  area_value NUMERIC,
  area_unit TEXT DEFAULT 'sq.ft.',
  price NUMERIC,
  price_unit TEXT DEFAULT 'total',
  image_url TEXT,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','sold','archived')),
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS enquiries (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  requirement TEXT DEFAULT '',
  property_id BIGINT REFERENCES properties(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS properties_status_created_idx ON properties(status, created_at DESC);
CREATE INDEX IF NOT EXISTS enquiries_status_created_idx ON enquiries(status, created_at DESC);


CREATE TABLE IF NOT EXISTS owner_submissions (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  location TEXT NOT NULL,
  property_category TEXT NOT NULL,
  area_size TEXT NOT NULL,
  expected_rate TEXT NOT NULL,
  map_link TEXT DEFAULT '',
  media_links TEXT DEFAULT '',
  property_details TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewing','approved','rejected')),
  admin_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS owner_submissions_status_created_idx ON owner_submissions(status, created_at DESC);
