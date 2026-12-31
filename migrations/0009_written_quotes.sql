-- Keep legacy KES snapshots intact. Commercial terms belong to one immutable version.
CREATE TABLE quote_terms(
 quote_id TEXT PRIMARY KEY REFERENCES quotes(id),
 author TEXT NOT NULL REFERENCES users(id),
 previous TEXT REFERENCES quotes(id),
 document TEXT NOT NULL CHECK(json_valid(document))
);
CREATE TRIGGER terms_guard BEFORE INSERT ON quote_terms WHEN NOT EXISTS(
 SELECT 1 FROM quotes q JOIN enquiries e ON e.reference=q.ref
 WHERE q.id=NEW.quote_id AND e.consultant=NEW.author AND e.status IN ('new','reviewing','held','quoted')
 AND q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=q.ref)
 AND NEW.previous IS (SELECT id FROM quotes WHERE ref=q.ref AND rowid<q.rowid ORDER BY rowid DESC LIMIT 1)
 AND q.total=(SELECT sum(json_extract(value,'$.amount')) FROM json_each(q.items))
 AND q.expires>unixepoch() AND NOT EXISTS(SELECT 1 FROM holds WHERE ref=q.ref AND (state!='held' OR expires<=unixepoch()))
) BEGIN SELECT RAISE(ABORT,'Quote no longer available'); END;
CREATE TRIGGER fixed_terms BEFORE UPDATE ON quote_terms BEGIN SELECT RAISE(ABORT,'Immutable terms'); END;
CREATE TRIGGER keep_terms BEFORE DELETE ON quote_terms BEGIN SELECT RAISE(ABORT,'Immutable terms'); END;
CREATE TABLE quote_drafts(ref TEXT PRIMARY KEY REFERENCES enquiries(reference),author TEXT REFERENCES users(id), body TEXT NOT NULL CHECK(json_valid(body)),updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE quote_closures(quote_id TEXT PRIMARY KEY REFERENCES quotes(id),actor TEXT NOT NULL REFERENCES users(id), outcome TEXT CHECK(outcome IN ('declined','withdrawn')) NOT NULL,reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 500),created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER close_guard BEFORE INSERT ON quote_closures WHEN NOT EXISTS(
 SELECT 1 FROM quotes q JOIN enquiries e ON e.reference=q.ref
 WHERE q.id=NEW.quote_id AND q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=q.ref)
 AND e.status IN ('quoted','held') AND q.expires>unixepoch()
 AND ((NEW.outcome='declined' AND e.uid=NEW.actor) OR (NEW.outcome='withdrawn' AND e.consultant=NEW.actor))
 AND NOT EXISTS(SELECT 1 FROM quote_approvals WHERE quote_id=q.id)
) BEGIN SELECT RAISE(ABORT,'Quote no longer available'); END;
CREATE TRIGGER close_log AFTER INSERT ON quote_closures BEGIN
 INSERT INTO audit(actor,action,target) VALUES(NEW.actor,NEW.outcome,NEW.quote_id);
 UPDATE enquiries SET updated=CURRENT_TIMESTAMP WHERE reference=(SELECT ref FROM quotes WHERE id=NEW.quote_id);
END;
CREATE TRIGGER approval_closed BEFORE INSERT ON quote_approvals WHEN EXISTS(SELECT 1 FROM quote_closures WHERE quote_id=NEW.quote_id)
BEGIN SELECT RAISE(ABORT,'Quote no longer available'); END;
CREATE TRIGGER approval_fixed BEFORE UPDATE ON quote_approvals BEGIN SELECT RAISE(ABORT,'Immutable approval'); END;
CREATE TRIGGER approval_keep BEFORE DELETE ON quote_approvals BEGIN SELECT RAISE(ABORT,'Immutable approval'); END;
CREATE TABLE supplier_checks(quote_id TEXT PRIMARY KEY REFERENCES quotes(id),actor TEXT NOT NULL REFERENCES users(id),started TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER check_guard BEFORE INSERT ON supplier_checks WHEN NOT EXISTS(
 SELECT 1 FROM quotes q JOIN quote_approvals a ON a.quote_id=q.id JOIN enquiries e ON e.reference=q.ref
 WHERE q.id=NEW.quote_id AND q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=q.ref)
 AND e.status IN ('held','quoted') AND e.consultant=NEW.actor AND q.expires>unixepoch()
 AND NOT EXISTS(SELECT 1 FROM holds WHERE ref=q.ref AND (state!='held' OR expires<=unixepoch()))
) BEGIN SELECT RAISE(ABORT,'Quote no longer available'); END;
CREATE TRIGGER match_terms BEFORE UPDATE OF status ON enquiries WHEN NEW.status='confirmed' AND OLD.status!='confirmed' AND EXISTS(
 SELECT 1 FROM quote_terms t WHERE t.quote_id=NEW.confirmed_quote AND
 (json_extract(t.document,'$.finish') IS NOT NEW.travel_end OR json_extract(t.document,'$.start')<date('now','+3 hours') OR
 NOT EXISTS(SELECT 1 FROM supplier_checks WHERE quote_id=t.quote_id AND actor=OLD.consultant)))
BEGIN SELECT RAISE(ABORT,'Missing booking evidence'); END;
CREATE TABLE quote_readers(quote_id TEXT REFERENCES quotes(id),email TEXT NOT NULL,PRIMARY KEY(quote_id,email));
CREATE VIEW quote_history AS SELECT q.*,row_number() OVER (PARTITION BY q.ref ORDER BY q.rowid) AS version,
 t.document,a.approved_at AS approved,c.outcome,c.reason,s.started
 FROM quotes q LEFT JOIN quote_terms t ON t.quote_id=q.id LEFT JOIN quote_approvals a ON a.quote_id=q.id
 LEFT JOIN quote_closures c ON c.quote_id=q.id LEFT JOIN supplier_checks s ON s.quote_id=q.id;
CREATE TRIGGER invoice_guard BEFORE INSERT ON invoices WHEN NOT EXISTS(
 SELECT 1 FROM quotes q JOIN enquiries e ON e.reference=q.ref WHERE q.id=NEW.quote AND q.ref=NEW.ref AND e.uid IS NOT NULL AND q.rowid=(SELECT max(rowid) FROM quotes WHERE ref=q.ref)
 AND NOT EXISTS(SELECT 1 FROM quote_closures WHERE quote_id=q.id)
 AND ((q.id=e.confirmed_quote AND e.status='confirmed') OR (e.status IN ('held','quoted') AND q.expires>unixepoch()
 AND NOT EXISTS(SELECT 1 FROM holds WHERE ref=q.ref AND (state!='held' OR expires<=unixepoch())))))
BEGIN SELECT RAISE(ABORT,'Missing booking evidence'); END;
ALTER TABLE departures ADD COLUMN start_time TEXT;
ALTER TABLE departures ADD COLUMN resources TEXT CHECK(resources IS NULL OR json_valid(resources));
CREATE TRIGGER resource_cap BEFORE UPDATE OF capacity,resources ON departures
WHEN NEW.resources IS NOT NULL AND NEW.capacity>(SELECT min(value) FROM json_each(NEW.resources))
BEGIN SELECT RAISE(ABORT,'No seats'); END;
CREATE TRIGGER initial_cap BEFORE INSERT ON departures
WHEN NEW.resources IS NOT NULL AND NEW.capacity>(SELECT min(value) FROM json_each(NEW.resources))
BEGIN SELECT RAISE(ABORT,'No seats'); END;
CREATE TABLE service_cases(id INTEGER PRIMARY KEY,ref TEXT NOT NULL REFERENCES enquiries(reference),author TEXT NOT NULL REFERENCES users(id),category TEXT NOT NULL CHECK(category IN ('change','complaint')),message_id INTEGER REFERENCES messages(id),created TEXT DEFAULT CURRENT_TIMESTAMP,closed_by TEXT REFERENCES users(id),closed TEXT);
CREATE INDEX service_open ON service_cases(ref,closed);
CREATE TRIGGER prevent_early_close BEFORE UPDATE OF status ON enquiries WHEN NEW.status='completed' AND EXISTS(SELECT 1 FROM service_cases WHERE ref=NEW.reference AND closed IS NULL)
BEGIN SELECT RAISE(ABORT,'Missing booking evidence'); END;
CREATE TRIGGER approval_activity AFTER INSERT ON quote_approvals BEGIN
 UPDATE enquiries SET updated=CURRENT_TIMESTAMP WHERE reference=(SELECT ref FROM quotes WHERE id=NEW.quote_id);
END;
CREATE TABLE lead_outcomes(ref TEXT PRIMARY KEY REFERENCES enquiries(reference),actor TEXT REFERENCES users(id),reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 500),created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE waiting_list(ref TEXT PRIMARY KEY REFERENCES enquiries(reference),departure TEXT REFERENCES departures(id),consent TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER wait_guard BEFORE INSERT ON waiting_list WHEN NOT EXISTS(
 SELECT 1 FROM departures d JOIN enquiries e ON e.reference=NEW.ref
 WHERE d.id=NEW.departure AND d.active=1 AND d.day>=date('now','+3 hours') AND json_extract(e.request,'$.trip')=d.trip
 AND json_extract(e.request,'$.waitlist')=d.day AND e.status='new'
 AND d.capacity<=coalesce((SELECT sum(seats) FROM holds WHERE departure=d.id AND (state='confirmed' OR (state='held' AND expires>unixepoch()))),0))
BEGIN SELECT RAISE(ABORT,'Changed departure'); END;
CREATE TRIGGER prevent_reopening BEFORE UPDATE OF status ON enquiries WHEN NEW.status<>OLD.status AND
 ((NEW.status='reviewing' AND OLD.status IN ('held','quoted')) OR (NEW.status='quoted' AND OLD.status NOT IN ('new','reviewing','held')))
BEGIN SELECT RAISE(ABORT,'Invalid lead transition'); END;
CREATE TRIGGER immutable_confirmation BEFORE UPDATE OF travel_end,supplier_reference,confirmed_quote ON enquiries
WHEN OLD.status IN ('confirmed','completed') AND (NEW.travel_end IS NOT OLD.travel_end OR NEW.supplier_reference IS NOT OLD.supplier_reference OR NEW.confirmed_quote IS NOT OLD.confirmed_quote)
BEGIN SELECT RAISE(ABORT,'Immutable confirmation'); END;
CREATE TRIGGER prevent_late_hold BEFORE INSERT ON holds WHEN EXISTS(
 SELECT 1 FROM departures WHERE id=NEW.departure AND start_time IS NOT NULL AND day||' '||start_time<=strftime('%Y-%m-%d %H:%M','now','+3 hours'))
BEGIN SELECT RAISE(ABORT,'Changed departure'); END;
