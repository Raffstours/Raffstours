-- New grants complement legacy staff roles without rewriting the users table.
CREATE TABLE staff_grants(
 uid TEXT PRIMARY KEY REFERENCES users(id), duty TEXT NOT NULL CHECK(duty IN ('agent','editor','operations','support','finance')),
 issuer TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL, accepted TEXT, CHECK(uid<>issuer)
);
CREATE VIEW principals AS SELECT u.id,u.email,u.code,u.last_step,CASE WHEN u.role='traveller' THEN coalesce(g.duty,u.role) ELSE u.role END AS role
 FROM users u LEFT JOIN staff_grants g ON g.uid=u.id AND g.accepted IS NOT NULL;
CREATE TRIGGER invite_guard BEFORE INSERT ON staff_grants WHEN
 NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.issuer AND role='admin') OR
 NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.uid AND role='traveller') OR NEW.accepted IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'Invalid invitation'); END;
CREATE TRIGGER grant_guard BEFORE UPDATE ON staff_grants WHEN
 NEW.uid<>OLD.uid OR NEW.duty<>OLD.duty OR OLD.accepted IS NOT NULL OR OLD.expires<=unixepoch() OR
 NOT EXISTS(SELECT 1 FROM users WHERE id=OLD.issuer AND role='admin')
 BEGIN SELECT RAISE(ABORT,'Invalid invitation'); END;
CREATE TRIGGER grant_rotate AFTER UPDATE ON staff_grants BEGIN
 DELETE FROM sessions WHERE uid=NEW.uid;
 DELETE FROM challenges WHERE email=(SELECT email FROM users WHERE id=NEW.uid);
 INSERT INTO audit(actor,action,target) VALUES(NEW.uid,'Accepted staff invitation',NEW.duty);
END;
CREATE TRIGGER remove_access AFTER DELETE ON staff_grants BEGIN
 DELETE FROM sessions WHERE uid=OLD.uid;
 DELETE FROM challenges WHERE email=(SELECT email FROM users WHERE id=OLD.uid);
END;
CREATE TRIGGER role_rotate AFTER UPDATE OF role ON users WHEN NEW.role<>OLD.role BEGIN
 DELETE FROM sessions WHERE uid=OLD.id;
 DELETE FROM challenges WHERE email=OLD.email;
 DELETE FROM staff_grants WHERE uid=OLD.id;
END;
CREATE TRIGGER signed_in AFTER INSERT ON sessions BEGIN
 INSERT INTO audit(actor,action,target) VALUES(NEW.uid,'Sign in',CASE NEW.mfa WHEN 1 THEN 'Staff MFA' ELSE 'Email' END);
END;
CREATE TRIGGER signed_out AFTER DELETE ON sessions WHEN OLD.expires>unixepoch() BEGIN
 INSERT INTO audit(actor,action,target) VALUES(OLD.uid,'Session ended','Account');
END;
CREATE TABLE traveller_profiles(uid TEXT PRIMARY KEY REFERENCES users(id),display_name TEXT NOT NULL,zone TEXT NOT NULL,updates INTEGER NOT NULL,reminders INTEGER NOT NULL,updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE privacy_requests(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES users(id),created TEXT DEFAULT CURRENT_TIMESTAMP,reviewed TEXT,reviewer TEXT REFERENCES users(id),outcome TEXT);
CREATE UNIQUE INDEX pending_privacy ON privacy_requests(uid) WHERE reviewed IS NULL;
CREATE TABLE timeline(id INTEGER PRIMARY KEY,ref TEXT NOT NULL REFERENCES enquiries(reference),label TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX by_trip ON timeline(ref,id);
INSERT INTO timeline(ref,label,created) SELECT reference,'Request received',created FROM enquiries;
CREATE TRIGGER new_trip AFTER INSERT ON enquiries BEGIN INSERT INTO timeline(ref,label) VALUES(NEW.reference,'Request received'); END;
CREATE TRIGGER track_trip AFTER UPDATE OF status ON enquiries WHEN OLD.status<>NEW.status BEGIN INSERT INTO timeline(ref,label) VALUES(NEW.reference,NEW.status); END;
CREATE TRIGGER track_terms AFTER INSERT ON quote_terms BEGIN INSERT INTO timeline(ref,label) SELECT ref,CASE WHEN NEW.previous IS NULL THEN 'New quote' ELSE 'Revised quote' END FROM quotes WHERE id=NEW.quote_id; END;
CREATE TRIGGER track_approval AFTER INSERT ON quote_approvals BEGIN INSERT INTO timeline(ref,label) SELECT ref,'Quote approved' FROM quotes WHERE id=NEW.quote_id; END;
CREATE TRIGGER track_close AFTER INSERT ON quote_closures BEGIN INSERT INTO timeline(ref,label) SELECT ref,CASE NEW.outcome WHEN 'declined' THEN 'Quote declined' ELSE 'Quote withdrawn' END FROM quotes WHERE id=NEW.quote_id; END;
CREATE TRIGGER track_checks AFTER INSERT ON supplier_checks BEGIN INSERT INTO timeline(ref,label) SELECT ref,'Checking availability' FROM quotes WHERE id=NEW.quote_id; END;
CREATE TRIGGER track_case AFTER INSERT ON service_cases BEGIN INSERT INTO timeline(ref,label) VALUES(NEW.ref,'Case opened'); END;
CREATE TRIGGER track_resolution AFTER UPDATE OF closed ON service_cases WHEN NEW.closed IS NOT NULL BEGIN INSERT INTO timeline(ref,label) VALUES(NEW.ref,'Case resolved'); END;
ALTER TABLE service_cases ADD COLUMN handler TEXT REFERENCES users(id);
ALTER TABLE service_cases ADD COLUMN resolution TEXT;
CREATE TABLE dispatch(ref TEXT PRIMARY KEY REFERENCES enquiries(reference),start TEXT NOT NULL,finish TEXT NOT NULL,pickup TEXT NOT NULL,driver TEXT NOT NULL,guide TEXT NOT NULL,languages TEXT NOT NULL,vehicle TEXT NOT NULL,seats INTEGER NOT NULL CHECK(seats>0),stay TEXT NOT NULL,brief TEXT NOT NULL,updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE operation_notes(id INTEGER PRIMARY KEY,ref TEXT NOT NULL REFERENCES enquiries(reference),actor TEXT REFERENCES users(id),category TEXT NOT NULL,detail TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE expenses(id TEXT PRIMARY KEY,ref TEXT NOT NULL REFERENCES enquiries(reference),actor TEXT NOT NULL REFERENCES users(id),description TEXT NOT NULL,amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount>0),created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE VIEW confirmed_work AS SELECT e.reference ref,e.status,e.confirmed_quote,q.total,json_extract(e.request,'$.trip') trip,
 coalesce(json_extract(t.document,'$.start'),json_extract(e.request,'$.date')) start,e.travel_end finish,
 coalesce(json_extract(e.request,'$.adults'),0)+coalesce(json_extract(e.request,'$.children'),0) party
 FROM enquiries e JOIN quotes q ON q.id=e.confirmed_quote LEFT JOIN quote_terms t ON t.quote_id=q.id WHERE e.status IN ('confirmed','completed');
CREATE TRIGGER expense_guard BEFORE INSERT ON expenses WHEN NOT EXISTS(SELECT 1 FROM confirmed_work WHERE ref=NEW.ref)
BEGIN SELECT RAISE(ABORT,'No confirmed trip'); END;
CREATE TRIGGER dispatch_guard BEFORE INSERT ON dispatch BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM confirmed_work WHERE ref=NEW.ref AND status='confirmed' AND start=NEW.start AND finish=NEW.finish AND party<=NEW.seats AND finish>=date('now','+3 hours'))
 THEN RAISE(ABORT,'Check booking and capacity') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM dispatch d JOIN enquiries e ON e.reference=d.ref WHERE e.status='confirmed' AND d.ref<>NEW.ref AND d.start<=NEW.finish AND d.finish>=NEW.start AND
 (lower(d.vehicle)=lower(NEW.vehicle) OR lower(d.guide) IN(lower(NEW.guide),lower(NEW.driver)) OR lower(d.driver) IN(lower(NEW.guide),lower(NEW.driver))))
 THEN RAISE(ABORT,'Allocation conflict') END;
END;
CREATE TRIGGER dispatch_fixed BEFORE UPDATE ON dispatch BEGIN SELECT RAISE(ABORT,'Replace allocation atomically'); END;
CREATE TRIGGER dispatch_log AFTER INSERT ON dispatch BEGIN INSERT INTO timeline(ref,label) VALUES(NEW.ref,'Travel briefing updated'); END;
CREATE TABLE trip_checklist(ref TEXT PRIMARY KEY REFERENCES enquiries(reference),items TEXT NOT NULL CHECK(json_valid(items)));
CREATE TABLE publication_queue(id TEXT PRIMARY KEY REFERENCES content(id),editor TEXT NOT NULL REFERENCES users(id),due INTEGER NOT NULL,payload TEXT CHECK(json_valid(payload)));
CREATE TRIGGER cancel_schedule AFTER UPDATE ON content BEGIN DELETE FROM publication_queue WHERE id=NEW.id; END;
CREATE TABLE reminders_sent(ref TEXT PRIMARY KEY REFERENCES enquiries(reference),created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE channel_tags(ref TEXT PRIMARY KEY REFERENCES enquiries(reference),source TEXT NOT NULL,campaign TEXT NOT NULL,region TEXT NOT NULL);
CREATE INDEX auth_audit ON audit(actor,created);
CREATE INDEX manifest_date ON dispatch(start,finish);
CREATE TABLE action_limits(uid TEXT REFERENCES users(id),area TEXT,created INTEGER DEFAULT(unixepoch()));
CREATE INDEX action_window ON action_limits(uid,area,created);
CREATE TRIGGER expire_limits AFTER INSERT ON action_limits BEGIN DELETE FROM action_limits WHERE created<=unixepoch()-600; END;
CREATE VIEW cost_report AS SELECT w.ref,w.start,w.finish,w.status,w.total,coalesce(sum(x.amount),0) costs,count(x.id) entries FROM confirmed_work w LEFT JOIN expenses x ON w.ref=x.ref GROUP BY w.ref;
CREATE VIEW pipeline AS SELECT e.reference,e.created,e.status,e.uid,e.consultant,json_extract(e.request,'$.trip') trip,coalesce(c.source,'Unattributed') source,c.campaign,c.region,
 EXISTS(SELECT 1 FROM quote_terms t JOIN quotes q ON t.quote_id=q.id WHERE q.ref=e.reference) offered,
 e.confirmed_quote IS NOT NULL won,
 (SELECT approved_at FROM quote_approvals WHERE quote_id=(SELECT id FROM quotes WHERE ref=e.reference ORDER BY rowid DESC LIMIT 1)) approved,
 (SELECT min(m.created) FROM messages m WHERE m.ref=e.reference AND m.author IS NOT e.uid) first_reply
 FROM enquiries e LEFT JOIN channel_tags c ON c.ref=e.reference WHERE coalesce(json_extract(e.request,'$.source'),'')!='General enquiry';
ALTER TABLE jobs ADD COLUMN reminder_ref TEXT REFERENCES enquiries(reference);
