CREATE TABLE snapshots (
  snapshot_id text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  date_label date NOT NULL,
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  imported_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (snapshot_id, version),
  CHECK (body->>'id' IS NOT NULL AND body->>'id' = snapshot_id),
  CHECK (body->>'version' IS NOT NULL AND (body->>'version')::integer = version),
  CHECK (body->>'date' IS NOT NULL AND (body->>'date')::date = date_label)
);
CREATE INDEX snapshots_date_version ON snapshots (date_label DESC, version DESC, snapshot_id);

CREATE FUNCTION reject_snapshot_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'snapshots are immutable; import a new version' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER snapshots_immutable BEFORE UPDATE OR DELETE ON snapshots
FOR EACH ROW EXECUTE FUNCTION reject_snapshot_mutation();
