-- Up Migration
-- Forward-only: there is no Down section, and a migration already on main is never edited.
-- Write a new migration to change or undo an earlier one.

-- What the server answered to each operation of the sync, so one sent again does not run again.
-- It is not a record of the family, so it has no registered_by. The phone makes the id, and the
-- key includes the farm: two farms never share an outcome.
CREATE TABLE processed_operations (
  farm_id uuid NOT NULL REFERENCES farms (id),
  id uuid NOT NULL,
  outcome jsonb NOT NULL, -- applied with its warnings, or rejected with its code; no personal data
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT processed_operations_pkey PRIMARY KEY (farm_id, id),
  -- A CHECK accepts NULL, which is what an outcome without a status gives.
  CONSTRAINT processed_operations_outcome_check
    CHECK (outcome->>'status' IS NOT NULL AND outcome->>'status' IN ('applied', 'rejected'))
);
