ALTER TABLE exam DROP CONSTRAINT ck_exam_status;
ALTER TABLE exam DROP CONSTRAINT ck_exam_published;

ALTER TABLE exam ADD CONSTRAINT ck_exam_status
    CHECK (status IN ('DRAFT', 'PUBLISHED', 'WITHDRAWN'));

ALTER TABLE exam ADD CONSTRAINT ck_exam_published CHECK (
    (status = 'DRAFT' AND published_at IS NULL)
    OR (status IN ('PUBLISHED', 'WITHDRAWN') AND published_at IS NOT NULL)
);
