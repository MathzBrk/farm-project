-- Up Migration
-- Forward-only: there is no Down section, and a migration already on main is never edited.
-- Write a new migration to change or undo an earlier one.

-- calving_id is null for animals whose birth was not recorded in the app.
CREATE TABLE animals (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  name text,
  ear_tag text,
  sex text NOT NULL,
  breed text,
  born_on date,
  mother_id uuid,
  calving_id uuid,
  father_name text, -- only when no insemination tells the father; otherwise it lives there
  cover_photo_id uuid,
  -- leaving the farm (at most once; undo sets these back to null)
  left_on date,
  exit_reason text,
  sale_price numeric(12, 2),
  buyer text,
  death_cause text,
  exit_registered_by uuid,
  exit_registered_at timestamptz,
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT animals_farm_id_id_key UNIQUE (farm_id, id),
  CONSTRAINT animals_mother_id_fkey FOREIGN KEY (farm_id, mother_id) REFERENCES animals (farm_id, id),
  CONSTRAINT animals_exit_registered_by_fkey FOREIGN KEY (farm_id, exit_registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT animals_sex_check CHECK (sex IN ('F', 'M')),
  CONSTRAINT animals_ear_tag_check CHECK (ear_tag <> '' AND ear_tag = btrim(ear_tag)),
  CONSTRAINT animals_mother_id_check CHECK (mother_id <> id),
  CONSTRAINT animals_calving_id_check CHECK (calving_id IS NULL OR mother_id IS NOT NULL),
  CONSTRAINT animals_father_name_check CHECK (father_name <> '' AND father_name = btrim(father_name)),
  CONSTRAINT animals_exit_reason_check CHECK (exit_reason IN ('sold', 'died')),
  CONSTRAINT animals_exit_check CHECK (num_nonnulls(left_on, exit_reason, exit_registered_by, exit_registered_at) IN (0, 4)),
  CONSTRAINT animals_left_on_check CHECK (left_on >= born_on),
  CONSTRAINT animals_sale_check CHECK (num_nonnulls(sale_price, buyer) = 0 OR exit_reason IS NOT DISTINCT FROM 'sold'),
  CONSTRAINT animals_sale_price_check CHECK (sale_price >= 0),
  CONSTRAINT animals_death_check CHECK (death_cause IS NULL OR exit_reason IS NOT DISTINCT FROM 'died'),
  CONSTRAINT animals_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT animals_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT animals_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

-- An ear tag is free again once the animal leaves the farm.
CREATE UNIQUE INDEX animals_farm_id_ear_tag_key ON animals (farm_id, ear_tag)
  WHERE ear_tag IS NOT NULL AND left_on IS NULL AND voided_at IS NULL;

CREATE TABLE animal_photos (
  id uuid PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES farms (id),
  animal_id uuid NOT NULL,
  storage_key text NOT NULL,
  taken_on date NOT NULL,
  uploaded_at timestamptz, -- null while the file is only on the phone
  registered_by uuid NOT NULL,
  registered_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid,
  CONSTRAINT animal_photos_farm_id_animal_id_id_key UNIQUE (farm_id, animal_id, id),
  CONSTRAINT animal_photos_storage_key_key UNIQUE (storage_key),
  CONSTRAINT animal_photos_animal_id_fkey FOREIGN KEY (farm_id, animal_id) REFERENCES animals (farm_id, id),
  CONSTRAINT animal_photos_registered_by_fkey FOREIGN KEY (farm_id, registered_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT animal_photos_voided_by_fkey FOREIGN KEY (farm_id, voided_by) REFERENCES memberships (farm_id, user_id),
  CONSTRAINT animal_photos_voided_check CHECK ((voided_at IS NULL) = (voided_by IS NULL))
);

-- Checked at commit, so an animal may arrive before its cover photo, as long as both are in
-- the same transaction.
-- The cover must be a photo of this animal.
ALTER TABLE animals ADD CONSTRAINT animals_cover_photo_id_fkey
  FOREIGN KEY (farm_id, id, cover_photo_id) REFERENCES animal_photos (farm_id, animal_id, id)
  DEFERRABLE INITIALLY DEFERRED;
