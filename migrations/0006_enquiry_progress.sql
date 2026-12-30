-- Additive upgrade. Existing leads start unassigned.
ALTER TABLE enquiries ADD COLUMN consultant TEXT REFERENCES users(id);
CREATE INDEX enquiry_consultant ON enquiries(consultant,status);
CREATE TRIGGER protect_outcome BEFORE UPDATE OF status ON enquiries
WHEN OLD.status<>NEW.status AND (
 OLD.status IN ('cancelled','resolved','completed')
 OR (NEW.status='completed' AND OLD.status<>'confirmed')
 OR (NEW.status='confirmed' AND (OLD.status NOT IN ('quoted','held') OR NOT EXISTS(
   SELECT 1 FROM quotes WHERE rowid=(SELECT max(rowid) FROM quotes WHERE ref=OLD.reference) AND expires>unixepoch()
 )))
 OR (json_extract(OLD.request,'$.source')='General enquiry' AND NEW.status NOT IN ('reviewing','resolved'))
)
BEGIN SELECT RAISE(ABORT,'Invalid lead transition'); END;
