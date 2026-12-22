CREATE TABLE enquiries(reference TEXT PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, ip_hash TEXT NOT NULL, request TEXT NOT NULL CHECK(json_valid(request)), status TEXT NOT NULL DEFAULT 'new');
CREATE INDEX recent ON enquiries(ip_hash,created);
CREATE INDEX inbox ON enquiries(status,created);
