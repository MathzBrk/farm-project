-- Up Migration
-- Forward-only: there is no Down section, and a migration already on main is never edited.
-- Write a new migration to change or undo an earlier one.

-- How a person gets into the app. These are not records of the farm: the developer creates
-- them by script, so they have no registered_by. Cancelling one is deleting it.

CREATE TABLE invitations (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL,
  user_id uuid NOT NULL,
  link_hash bytea NOT NULL, -- SHA-256; the link and the code are shown once and never stored
  code_hash bytea NOT NULL,
  link_used_at timestamptz, -- the link and the code work once each
  code_used_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invitations_link_hash_key UNIQUE (link_hash),
  CONSTRAINT invitations_code_hash_key UNIQUE (code_hash),
  CONSTRAINT invitations_user_id_fkey FOREIGN KEY (farm_id, user_id) REFERENCES memberships (farm_id, user_id)
);
CREATE INDEX invitations_farm_id_user_id_idx ON invitations (farm_id, user_id);

CREATE TABLE sessions (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL,
  user_id uuid NOT NULL,
  token_hash bytea NOT NULL, -- SHA-256; only the phone has the token
  last_used_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sessions_token_hash_key UNIQUE (token_hash),
  CONSTRAINT sessions_user_id_fkey FOREIGN KEY (farm_id, user_id) REFERENCES memberships (farm_id, user_id)
);
CREATE INDEX sessions_farm_id_user_id_idx ON sessions (farm_id, user_id);
