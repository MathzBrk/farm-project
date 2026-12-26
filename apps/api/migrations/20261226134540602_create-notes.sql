-- Up Migration
-- Forward-only: there is no Down section, and a migration already on main is never edited.
-- Write a new migration to change or undo an earlier one.

-- Full text search: notes are indexed twice, with Portuguese stemming and without accents.
-- The stemmer needs accents ("vacinação" and "vacina" share a stem), and people often
-- type without them ("vacinacao"), so a search runs both configurations.
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TEXT SEARCH CONFIGURATION portuguese_unaccent (COPY = portuguese);
ALTER TEXT SEARCH CONFIGURATION portuguese_unaccent
  ALTER MAPPING FOR hword, hword_part, word WITH unaccent, portuguese_stem;

CREATE TABLE notes (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  animal_id uuid, -- null: a note about the farm
  body text NOT NULL,
  noted_on date NOT NULL,
  search tsvector GENERATED ALWAYS AS (
    to_tsvector('portuguese', body) || to_tsvector('portuguese_unaccent', body)
  ) STORED,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT notes_animal_id_fkey FOREIGN KEY (farm_id, animal_id) REFERENCES animals (farm_id, id),
  CONSTRAINT notes_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT notes_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT notes_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

CREATE INDEX notes_farm_id_animal_id_idx ON notes (farm_id, animal_id);
CREATE INDEX notes_search_idx ON notes USING gin (search);
