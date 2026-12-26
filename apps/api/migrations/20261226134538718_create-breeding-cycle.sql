-- Up Migration
-- Forward-only: there is no Down section, and a migration already on main is never edited.
-- Write a new migration to change or undo an earlier one.

CREATE TABLE inseminations (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  animal_id uuid NOT NULL, -- the cow
  father_name text, -- the semen's sire, as the family calls it; null: not written down
  occurred_on date NOT NULL,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT inseminations_farm_id_animal_id_id_key UNIQUE (farm_id, animal_id, id),
  CONSTRAINT inseminations_animal_id_fkey FOREIGN KEY (farm_id, animal_id) REFERENCES animals (farm_id, id),
  CONSTRAINT inseminations_father_name_check CHECK (father_name <> '' AND father_name = btrim(father_name)),
  CONSTRAINT inseminations_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT inseminations_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT inseminations_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

-- "Already pregnant" asks for the insemination date and records both rows.
CREATE TABLE pregnancies (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  animal_id uuid NOT NULL, -- the cow
  insemination_id uuid NOT NULL,
  confirmed_on date NOT NULL,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT pregnancies_farm_id_animal_id_id_key UNIQUE (farm_id, animal_id, id),
  CONSTRAINT pregnancies_insemination_id_fkey FOREIGN KEY (farm_id, animal_id, insemination_id)
    REFERENCES inseminations (farm_id, animal_id, id),
  CONSTRAINT pregnancies_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT pregnancies_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT pregnancies_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

CREATE TABLE pregnancy_losses (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  animal_id uuid NOT NULL, -- the cow
  pregnancy_id uuid NOT NULL,
  occurred_on date NOT NULL,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT pregnancy_losses_pregnancy_id_fkey FOREIGN KEY (farm_id, animal_id, pregnancy_id)
    REFERENCES pregnancies (farm_id, animal_id, id),
  CONSTRAINT pregnancy_losses_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT pregnancy_losses_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT pregnancy_losses_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

CREATE UNIQUE INDEX pregnancy_losses_farm_id_pregnancy_id_key ON pregnancy_losses (farm_id, pregnancy_id)
  WHERE voided_at IS NULL;
-- The unique index above skips voided rows; this one serves every farm-scoped query.
CREATE INDEX pregnancy_losses_farm_id_pregnancy_id_idx ON pregnancy_losses (farm_id, pregnancy_id);

-- Live calves are animals that point here (twins: two animals). A stillborn calf is only counted.
-- insemination_id, not pregnancy_id: the notebook may lack the pregnancy confirmation.
CREATE TABLE calvings (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  animal_id uuid NOT NULL, -- the cow
  insemination_id uuid, -- null: unknown
  occurred_on date NOT NULL,
  stillborn_count smallint NOT NULL DEFAULT 0,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT calvings_farm_id_animal_id_id_key UNIQUE (farm_id, animal_id, id),
  CONSTRAINT calvings_animal_id_fkey FOREIGN KEY (farm_id, animal_id) REFERENCES animals (farm_id, id),
  CONSTRAINT calvings_insemination_id_fkey FOREIGN KEY (farm_id, animal_id, insemination_id)
    REFERENCES inseminations (farm_id, animal_id, id),
  CONSTRAINT calvings_stillborn_count_check CHECK (stillborn_count >= 0),
  CONSTRAINT calvings_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT calvings_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT calvings_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

CREATE TABLE weanings (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  calf_id uuid NOT NULL, -- the calf, not the cow
  occurred_on date NOT NULL,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT weanings_calf_id_fkey FOREIGN KEY (farm_id, calf_id) REFERENCES animals (farm_id, id),
  CONSTRAINT weanings_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT weanings_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT weanings_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

CREATE UNIQUE INDEX weanings_farm_id_calf_id_key ON weanings (farm_id, calf_id)
  WHERE voided_at IS NULL;
-- The unique index above skips voided rows; this one serves every farm-scoped query.
CREATE INDEX weanings_farm_id_calf_id_idx ON weanings (farm_id, calf_id);

-- Checked at commit, so an animal may arrive before its calving, as long as both are in
-- the same transaction.
-- The calf's mother must be the cow that calved.
ALTER TABLE animals ADD CONSTRAINT animals_calving_id_fkey
  FOREIGN KEY (farm_id, mother_id, calving_id) REFERENCES calvings (farm_id, animal_id, id)
  DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX animals_farm_id_mother_id_calving_id_idx ON animals (farm_id, mother_id, calving_id);
