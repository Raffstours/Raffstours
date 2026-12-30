-- Preserve previous leads and quote snapshots. Only new transitions require evidence.
ALTER TABLE enquiries ADD COLUMN retry_key TEXT;
CREATE UNIQUE INDEX enquiry_retry ON enquiries(retry_key) WHERE retry_key IS NOT NULL;
ALTER TABLE enquiries ADD COLUMN supplier_reference TEXT;
ALTER TABLE enquiries ADD COLUMN travel_end TEXT;
ALTER TABLE enquiries ADD COLUMN confirmed_quote TEXT REFERENCES quotes(id);
CREATE TABLE quote_approvals (
 quote_id TEXT PRIMARY KEY REFERENCES quotes(id),
 customer TEXT NOT NULL REFERENCES users(id),
 approved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER validate_approval BEFORE INSERT ON quote_approvals
WHEN NOT EXISTS (
 SELECT 1 FROM quotes q JOIN enquiries e ON q.ref=e.reference
 WHERE q.id=NEW.quote_id AND e.uid=NEW.customer AND e.status IN ('held','quoted')
 AND q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=e.reference)
 AND q.expires>unixepoch()
 AND NOT EXISTS(SELECT 1 FROM holds WHERE ref=e.reference AND (state!='held' OR expires<=unixepoch()))
)
BEGIN SELECT RAISE(ABORT,'Quote no longer available'); END;
CREATE TRIGGER approval_audit AFTER INSERT ON quote_approvals
BEGIN INSERT INTO audit(actor,action,target) VALUES(NEW.customer,'approve_quote',NEW.quote_id); END;
CREATE TRIGGER booking_evidence BEFORE UPDATE OF status ON enquiries
WHEN OLD.status<>NEW.status AND (
 (NEW.status='confirmed' AND (
  OLD.consultant IS NULL OR length(trim(coalesce(NEW.supplier_reference,'')))<3
  OR coalesce(date(NEW.travel_end),'')<date('now','+3 hours')
  OR NEW.travel_end < coalesce(json_extract(OLD.request,'$.date'),'')
  OR NOT EXISTS (
   SELECT 1 FROM quotes q JOIN quote_approvals a ON q.id=a.quote_id
    WHERE q.id=NEW.confirmed_quote AND q.ref=OLD.reference AND a.customer=OLD.uid
    AND q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=OLD.reference)
    AND q.expires>unixepoch()
  )))
 OR (NEW.status='completed' AND (OLD.confirmed_quote IS NULL OR OLD.travel_end IS NULL OR OLD.travel_end>date('now','+3 hours')))
 OR (OLD.status='confirmed' AND NEW.status NOT IN ('cancelled','completed'))
 OR (NEW.status='resolved' AND coalesce(json_extract(OLD.request,'$.source'),'')!='General enquiry')
)
BEGIN SELECT RAISE(ABORT,'Missing booking evidence'); END;
