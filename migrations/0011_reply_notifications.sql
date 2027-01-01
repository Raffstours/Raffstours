-- Preserve the sending context even if roles or enquiry ownership change.
-- NULL allows a rolling upgrade from the old Worker. Never mail historical rows.
ALTER TABLE messages ADD COLUMN sender TEXT CHECK(sender IN ('staff','traveller'));
UPDATE messages SET sender='staff'
 WHERE author IS NOT NULL AND EXISTS(SELECT 1 FROM enquiries e WHERE e.reference=messages.ref AND e.uid IS NOT messages.author);
UPDATE messages SET sender='traveller' WHERE sender IS NULL AND (
 EXISTS(SELECT 1 FROM service_cases c WHERE c.message_id=messages.id)
 OR (EXISTS(SELECT 1 FROM principals u WHERE u.id=messages.author AND u.role='traveller')
 AND NOT EXISTS(SELECT 1 FROM audit a WHERE a.actor=messages.author AND a.action='Sign in' AND a.target='Staff MFA'))
);
CREATE TRIGGER message_origin_fixed BEFORE UPDATE OF sender,author,ref ON messages
 WHEN OLD.sender IS NOT NULL AND (OLD.sender IS NOT NEW.sender OR OLD.author IS NOT NEW.author OR OLD.ref IS NOT NEW.ref)
 BEGIN SELECT RAISE(ABORT,'Message origin is fixed'); END;

ALTER TABLE jobs ADD COLUMN reply_id INTEGER REFERENCES messages(id);
CREATE UNIQUE INDEX one_reply_job ON jobs(reply_id) WHERE reply_id IS NOT NULL;
CREATE INDEX message_throttle ON messages(author,created);

-- Re-evaluated before sending. Never use contact text, unverified addresses or
-- a former consultant. An unassigned enquiry goes to one reservations admin.
CREATE VIEW reply_targets AS
SELECT m.id reply_id, m.ref, m.sender, u.email, e.language
FROM messages m JOIN enquiries e ON e.reference=m.ref
JOIN principals u ON u.id=CASE
 WHEN m.sender='staff' THEN e.uid
 WHEN m.sender='traveller' AND m.author=e.uid THEN
  COALESCE(e.consultant,(SELECT id FROM principals WHERE role='admin' ORDER BY id LIMIT 1))
 END
LEFT JOIN traveller_profiles p ON p.uid=u.id
WHERE m.author<>u.id AND COALESCE(p.updates,1)=1
 AND ((m.sender='traveller' AND u.role IN ('admin','agent'))
 OR (m.sender='staff' AND e.consent IS NOT NULL
 AND COALESCE(json_extract(e.request,'$.preference'),'Either')<>'Phone'));

-- Enqueue in the same transaction as the message. Never copy its body to jobs.
CREATE TRIGGER reply_outbox AFTER INSERT ON messages
 WHEN NEW.sender IS NOT NULL AND EXISTS(SELECT 1 FROM settings WHERE name='email' AND value='on')
 BEGIN
 INSERT INTO jobs(id,recipient,body,reply_id)
 SELECT 'reply-'||lower(hex(randomblob(16))),email,
 CASE WHEN sender='staff' THEN 'Raffs replied to your enquiry. Sign in to My Raffs to read the message.'
 ELSE 'A traveller sent a message. Sign in to the staff dashboard to review it.' END,reply_id
 FROM reply_targets WHERE reply_id=NEW.id;
 END;

DROP VIEW pipeline;
CREATE VIEW pipeline AS SELECT e.reference,e.created,e.status,e.uid,e.consultant,json_extract(e.request,'$.trip') trip,coalesce(c.source,'Unattributed') source,c.campaign,c.region,
 EXISTS(SELECT 1 FROM quote_terms t JOIN quotes q ON t.quote_id=q.id WHERE q.ref=e.reference) offered,
 e.confirmed_quote IS NOT NULL won,
 (SELECT approved_at FROM quote_approvals WHERE quote_id=(SELECT id FROM quotes WHERE ref=e.reference ORDER BY rowid DESC LIMIT 1)) approved,
 (SELECT min(m.created) FROM messages m WHERE m.ref=e.reference AND m.sender='staff') first_reply
 FROM enquiries e LEFT JOIN channel_tags c ON c.ref=e.reference WHERE coalesce(json_extract(e.request,'$.source'),'')!='General enquiry';
