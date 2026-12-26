-- Up Migration
-- Forward-only: there is no Down section, and a migration already on main is never edited.
-- Write a new migration to change or undo an earlier one.

-- Ids are UUIDv7 generated on the phone, so they have no default.
-- Every farm-scoped table except memberships repeats these columns:
--   registered_by / registered_at  who recorded it and when, by the phone's clock
--   created_at                     when it reached the server
--   voided_at / voided_by          "undo": the row stays but no longer counts
-- and its foreign keys include farm_id, so a record never points to another farm.

CREATE TABLE farms (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  cover_photo_key text, -- path in R2, set after the upload; null: the app's default picture
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The only table besides farms without farm_id: a person may belong to many farms.
CREATE TABLE users (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  farm_id uuid NOT NULL REFERENCES farms (id),
  user_id uuid NOT NULL REFERENCES users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (farm_id, user_id)
);
