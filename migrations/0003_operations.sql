ALTER TABLE enquiries ADD COLUMN language TEXT NOT NULL DEFAULT 'en' CHECK(language IN ('en','sw','fr'));
ALTER TABLE enquiries ADD COLUMN follow_up TEXT;
ALTER TABLE enquiries ADD COLUMN staff_note TEXT NOT NULL DEFAULT '';
CREATE INDEX due_follow_up ON enquiries(follow_up,status);
CREATE INDEX active_departures ON departures(trip,active,day);
CREATE TRIGGER protect_capacity BEFORE UPDATE OF capacity ON departures
WHEN NEW.capacity < COALESCE((SELECT sum(seats) FROM holds WHERE departure=OLD.id AND (state='confirmed' OR (state='held' AND expires>unixepoch()))),0)
BEGIN SELECT RAISE(ABORT,'No seats'); END;
CREATE TRIGGER verify_confirmation BEFORE UPDATE OF status ON enquiries
WHEN NEW.status='confirmed' AND EXISTS(SELECT 1 FROM holds WHERE ref=OLD.reference AND (state='released' OR (state='held' AND expires<=unixepoch())))
BEGIN SELECT RAISE(ABORT,'Hold expired'); END;
CREATE TRIGGER confirm_inventory AFTER UPDATE OF status ON enquiries
WHEN NEW.status='confirmed'
BEGIN UPDATE holds SET state='confirmed' WHERE ref=NEW.reference AND state='held'; END;
CREATE TABLE consent_history(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,entity TEXT NOT NULL,choice TEXT NOT NULL,recorded TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER consent_booking AFTER INSERT ON enquiries WHEN NEW.consent IS NOT NULL
BEGIN INSERT INTO consent_history(kind,entity,choice) VALUES('request',NEW.reference,'contact/privacy/cancellations-v1'); END;
CREATE TRIGGER subscription_new AFTER INSERT ON subscriptions
BEGIN INSERT INTO consent_history(kind,entity,choice) VALUES('newsletter',NEW.email,NEW.state); END;
CREATE TRIGGER subscription_update AFTER UPDATE OF state ON subscriptions
BEGIN INSERT INTO consent_history(kind,entity,choice) VALUES('newsletter',NEW.email,NEW.state); END;
