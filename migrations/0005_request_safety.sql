ALTER TABLE enquiries ADD COLUMN submission TEXT;
CREATE UNIQUE INDEX unique_submission ON enquiries(submission) WHERE submission IS NOT NULL;
CREATE TRIGGER prevent_price_race BEFORE INSERT ON holds WHEN NOT EXISTS(
 SELECT 1 FROM departures d JOIN enquiries e ON e.reference=NEW.ref
 WHERE d.id=NEW.departure AND d.active=1 AND d.trip=json_extract(e.request,'$.trip')
 AND d.day=json_extract(e.request,'$.date') AND d.price=json_extract(e.request,'$.reviewedPrice')
) AND EXISTS(SELECT 1 FROM enquiries WHERE reference=NEW.ref AND submission IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'Changed departure'); END;
CREATE TRIGGER protect_sent_quote BEFORE DELETE ON quotes BEGIN SELECT RAISE(ABORT,'Immutable quote'); END;
