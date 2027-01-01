-- Optional, once after 0011. Correct only the observed two-message internal
-- test. No personal identifiers, no additional messages and no mail enqueue.
WITH verified AS (
 SELECT s.id staff_id, t.id traveller_id
 FROM messages s JOIN messages t ON t.ref=s.ref AND t.author=s.author
 JOIN enquiries e ON e.reference=s.ref AND e.uid=s.author AND e.consultant=s.author
 WHERE s.sender IS NULL AND t.sender IS NULL AND e.status='resolved'
 AND s.created='2027-01-01 08:49:42' AND t.created='2027-01-01 08:50:01'
 AND s.body='Raffs has received and reviewed your internal test enquiry. Please confirm this reply appears in My Raffs. No booking was made and no payment is due.'
 AND t.body='Internal test confirmation. The staff reply is visible in My Raffs. Please resolve this enquiry.'
 AND json_extract(e.request,'$.name')='Raffs Operations Test'
 AND json_extract(e.request,'$.source')='General enquiry'
 AND (SELECT count(*) FROM messages WHERE ref=e.reference)=2
)
UPDATE messages SET sender=CASE WHEN id=(SELECT staff_id FROM verified) THEN 'staff' ELSE 'traveller' END
WHERE (SELECT count(*) FROM verified)=1 AND id IN (SELECT staff_id FROM verified UNION ALL SELECT traveller_id FROM verified);
