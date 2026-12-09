-- Risk Engine OFICIAL-1 results (T04/T05, docs/sdd/09-risk-engine.md). Soft delete only (D-030). Idempotent.
-- Depends on 001: references `ingesta(id)` until claude-backend recreates it as `ingestion(id)` (NAMING.md §9);
-- at that point only the REFERENCES clauses below change.

-- Calibration snapshot of one edition and method: what a before/after comparison or a what-if must reuse
-- so scores stay on the same scale (R_ref, E_ref, max zone events, explanation reference, profile weights/cuts).
CREATE TABLE IF NOT EXISTS risk_calibration (
  ingestion_id uuid NOT NULL REFERENCES ingesta(id),
  method_id text NOT NULL,
  revision text NOT NULL,
  property_count integer NOT NULL CHECK (property_count > 0),
  r_ref double precision NOT NULL CHECK (r_ref >= 0),
  e_ref double precision NOT NULL CHECK (e_ref >= 0),
  max_zone_events double precision NOT NULL CHECK (max_zone_events >= 0),
  -- profileSnapshot(): w1, w2, rRef, eRef, maxEventosZona, cortes (what claude-plan needs).
  profile jsonb NOT NULL,
  -- Full engine Calibration (includes the per-hazard reference property used by the explanation).
  calibration jsonb NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (ingestion_id, method_id)
);

CREATE TABLE IF NOT EXISTS risk_result (
  ingestion_id uuid NOT NULL REFERENCES ingesta(id),
  method_id text NOT NULL,
  property_id text NOT NULL,
  revision text NOT NULL,
  -- 0..100, clipped: shown to users and defines the level.
  score double precision NOT NULL CHECK (score >= 0 AND score <= 100),
  -- 100·raw/R_ref without the cap: defines the rank (saturated properties do not tie).
  unclipped_score double precision NOT NULL CHECK (unclipped_score >= 0),
  -- R_raw = A·(w1·VF + w2·VS)·E, independent of the edition calibration.
  raw_score double precision NOT NULL CHECK (raw_score >= 0),
  reference_score double precision NOT NULL,
  level text NOT NULL CHECK (level IN ('low','medium','high','critical')),
  rank integer NOT NULL CHECK (rank >= 1),
  components jsonb NOT NULL,     -- {hazard, physicalVulnerability, socialVulnerability, exposure}
  contributions jsonb NOT NULL,  -- [{variable, component, contribution}]
  flags jsonb NOT NULL,          -- ["imputed_data", "new_construction_unvisited", "coordinates_corrected"]
  computed_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (ingestion_id, method_id, property_id),
  FOREIGN KEY (ingestion_id, method_id) REFERENCES risk_calibration (ingestion_id, method_id)
);
CREATE INDEX IF NOT EXISTS risk_result_rank_idx ON risk_result (ingestion_id, method_id, rank) WHERE deleted_at IS NULL;
