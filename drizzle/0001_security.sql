-- Kontrol keamanan yang ditegakkan database: isolasi baris, pemisahan tugas, dan jejak yang tidak dapat diubah.
CREATE FUNCTION app_scope() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('app.scope', true), ''), 'none') $$;
CREATE FUNCTION app_id(name text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.' || name, true), '')::uuid $$;

-- Pemeriksa lintas tabel berjalan sebagai pemilik skema supaya kebijakan tidak saling memanggil tanpa akhir.
CREATE FUNCTION app_delivers_batch(batch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM training_batches b WHERE b.id = batch AND (
    b.instructor_id = app_id('instructor_id') OR b.assessor_id = app_id('assessor_id')
    OR EXISTS (SELECT 1 FROM training_sessions s WHERE s.batch_id = b.id AND s.deleted_at IS NULL AND s.instructor_id = app_id('instructor_id'))));
$$;
CREATE FUNCTION app_attends_batch(batch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM enrollments e WHERE e.batch_id = batch AND e.participant_id = app_id('participant_id') AND e.status NOT IN ('cancelled','rejected','replaced'));
$$;
CREATE FUNCTION app_client_in_batch(batch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM training_batches b WHERE b.id = batch AND (b.client_id = app_id('client_id')
    OR EXISTS (SELECT 1 FROM enrollments e WHERE e.batch_id = b.id AND e.client_id = app_id('client_id'))));
$$;
CREATE FUNCTION app_delivers_participant(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM enrollments e WHERE e.participant_id = p AND app_delivers_batch(e.batch_id));
$$;
CREATE FUNCTION app_client_has_basis() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM corporate_clients c WHERE c.id = app_id('client_id') AND c.status = 'active' AND length(btrim(coalesce(c.data_processing_basis, ''))) > 0);
$$;
CREATE FUNCTION app_owns_enrollment(e uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM enrollments x WHERE x.id = e AND x.participant_id = app_id('participant_id'));
$$;
CREATE FUNCTION app_client_enrollment(e uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM enrollments x WHERE x.id = e AND x.client_id = app_id('client_id'));
$$;
CREATE FUNCTION app_delivers_enrollment(e uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM enrollments x WHERE x.id = e AND app_delivers_batch(x.batch_id));
$$;

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY back_office ON %I USING (app_scope() IN (''staff'',''system'')) WITH CHECK (app_scope() IN (''staff'',''system''))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['organizations','master_references','competency_frameworks','competencies','training_categories','certification_schemes','training_syllabuses','program_competencies','roles','permissions','role_permissions','system_settings'] LOOP
    EXECUTE format('CREATE POLICY signed_in_read ON %I FOR SELECT USING (app_scope() IN (''delivery'',''corporate'',''participant''))', t);
  END LOOP;
END $$;

-- Pengunjung publik hanya melihat katalog terbit dan kelas publik yang sedang membuka pendaftaran.
CREATE POLICY public_read ON training_categories FOR SELECT USING (app_scope() = 'public' AND deleted_at IS NULL);
CREATE POLICY public_read ON training_syllabuses FOR SELECT USING (app_scope() = 'public' AND deleted_at IS NULL);
CREATE POLICY published_read ON training_programs FOR SELECT USING (app_scope() IN ('public','corporate','participant') AND status IN ('published','archived') AND deleted_at IS NULL);
CREATE POLICY delivery_read ON training_programs FOR SELECT USING (app_scope() = 'delivery');
CREATE POLICY open_read ON training_batches FOR SELECT USING (app_scope() IN ('public','corporate','participant') AND registration_open AND training_type = 'public' AND deleted_at IS NULL);
CREATE POLICY participant_read ON training_batches FOR SELECT USING (app_scope() = 'participant' AND app_attends_batch(id));
CREATE POLICY corporate_read ON training_batches FOR SELECT USING (app_scope() = 'corporate' AND app_client_in_batch(id));
CREATE POLICY delivery_all ON training_batches USING (app_scope() = 'delivery' AND app_delivers_batch(id));
CREATE POLICY participant_read ON training_sessions FOR SELECT USING (app_scope() = 'participant' AND app_attends_batch(batch_id));
CREATE POLICY corporate_read ON training_sessions FOR SELECT USING (app_scope() = 'corporate' AND app_client_in_batch(batch_id));
CREATE POLICY delivery_all ON training_sessions USING (app_scope() = 'delivery' AND app_delivers_batch(batch_id));
CREATE POLICY delivery_read ON training_venues FOR SELECT USING (app_scope() = 'delivery');
CREATE POLICY participant_read ON training_venues FOR SELECT USING (app_scope() = 'participant' AND EXISTS (SELECT 1 FROM training_batches b WHERE b.venue_id = training_venues.id AND app_attends_batch(b.id)));
CREATE POLICY delivery_self ON instructors FOR SELECT USING (app_scope() = 'delivery' AND id = app_id('instructor_id'));
CREATE POLICY delivery_self ON assessors FOR SELECT USING (app_scope() = 'delivery' AND id = app_id('assessor_id'));

CREATE POLICY corporate_self ON corporate_clients FOR SELECT USING (app_scope() = 'corporate' AND id = app_id('client_id'));
CREATE POLICY corporate_self ON corporate_contacts FOR SELECT USING (app_scope() = 'corporate' AND client_id = app_id('client_id'));

CREATE POLICY participant_read ON participants FOR SELECT USING (app_scope() = 'participant' AND id = app_id('participant_id'));
CREATE POLICY participant_update ON participants FOR UPDATE USING (app_scope() = 'participant' AND id = app_id('participant_id')) WITH CHECK (app_scope() = 'participant' AND id = app_id('participant_id'));
CREATE POLICY corporate_all ON participants USING (app_scope() = 'corporate' AND client_id = app_id('client_id')) WITH CHECK (app_scope() = 'corporate' AND client_id = app_id('client_id'));
CREATE POLICY delivery_read ON participants FOR SELECT USING (app_scope() = 'delivery' AND app_delivers_participant(id));
CREATE POLICY participant_all ON participant_profiles USING (app_scope() = 'participant' AND participant_id = app_id('participant_id')) WITH CHECK (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY participant_read ON participant_consents FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY participant_insert ON participant_consents FOR INSERT WITH CHECK (app_scope() = 'participant' AND participant_id = app_id('participant_id'));

CREATE POLICY participant_read ON enrollments FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY participant_insert ON enrollments FOR INSERT WITH CHECK (app_scope() = 'participant' AND participant_id = app_id('participant_id') AND status IN ('pending','waitlisted') AND payment_status = 'unverified');
CREATE POLICY corporate_read ON enrollments FOR SELECT USING (app_scope() = 'corporate' AND client_id = app_id('client_id'));
CREATE POLICY corporate_insert ON enrollments FOR INSERT WITH CHECK (app_scope() = 'corporate' AND client_id = app_id('client_id') AND status IN ('pending','waitlisted') AND payment_status = 'unverified');
CREATE POLICY delivery_read ON enrollments FOR SELECT USING (app_scope() = 'delivery' AND app_delivers_batch(batch_id));
CREATE POLICY participant_read ON enrollment_approvals FOR SELECT USING (app_scope() = 'participant' AND app_owns_enrollment(enrollment_id));

CREATE POLICY participant_read ON attendance_records FOR SELECT USING (app_scope() = 'participant' AND app_owns_enrollment(enrollment_id));
CREATE POLICY corporate_read ON attendance_records FOR SELECT USING (app_scope() = 'corporate' AND app_client_enrollment(enrollment_id));
CREATE POLICY delivery_all ON attendance_records USING (app_scope() = 'delivery' AND app_delivers_enrollment(enrollment_id));
CREATE POLICY delivery_all ON attendance_tokens USING (app_scope() = 'delivery' AND EXISTS (SELECT 1 FROM training_sessions s WHERE s.id = session_id));
CREATE POLICY participant_read ON training_materials FOR SELECT USING (app_scope() = 'participant' AND deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM enrollments e JOIN training_batches b ON b.id = e.batch_id WHERE e.participant_id = app_id('participant_id') AND e.status IN ('confirmed','completed')
    AND b.program_id = training_materials.program_id AND (training_materials.batch_id IS NULL OR training_materials.batch_id = b.id)));
CREATE POLICY delivery_read ON training_materials FOR SELECT USING (app_scope() = 'delivery');
CREATE POLICY participant_read ON training_evaluations FOR SELECT USING (app_scope() = 'participant' AND app_owns_enrollment(enrollment_id));
CREATE POLICY participant_insert ON training_evaluations FOR INSERT WITH CHECK (app_scope() = 'participant' AND app_owns_enrollment(enrollment_id));

CREATE POLICY participant_read ON examinations FOR SELECT USING (app_scope() = 'participant' AND app_attends_batch(batch_id) AND deleted_at IS NULL);
CREATE POLICY delivery_read ON examinations FOR SELECT USING (app_scope() = 'delivery' AND app_delivers_batch(batch_id));
CREATE POLICY participant_read ON examination_attempts FOR SELECT USING (app_scope() = 'participant' AND app_owns_enrollment(enrollment_id));
CREATE POLICY delivery_all ON examination_attempts USING (app_scope() = 'delivery' AND app_delivers_enrollment(enrollment_id));
CREATE POLICY participant_read ON assessment_results FOR SELECT USING (app_scope() = 'participant' AND app_owns_enrollment(enrollment_id));
CREATE POLICY corporate_read ON assessment_results FOR SELECT USING (app_scope() = 'corporate' AND app_client_enrollment(enrollment_id) AND app_client_has_basis());
CREATE POLICY delivery_all ON assessment_results USING (app_scope() = 'delivery' AND app_delivers_enrollment(enrollment_id));
CREATE POLICY participant_read ON competency_assessments FOR SELECT USING (app_scope() = 'participant' AND app_owns_enrollment(enrollment_id));
CREATE POLICY delivery_all ON competency_assessments USING (app_scope() = 'delivery' AND app_delivers_enrollment(enrollment_id));

CREATE POLICY participant_read ON certification_applications FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY participant_read ON certificates FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY corporate_read ON certificates FOR SELECT USING (app_scope() = 'corporate' AND client_id = app_id('client_id') AND app_client_has_basis());
CREATE POLICY owner_read ON certificate_documents FOR SELECT USING (app_scope() IN ('participant','corporate') AND EXISTS (SELECT 1 FROM certificates c WHERE c.id = certificate_id));
CREATE POLICY owner_read ON certificate_events FOR SELECT USING (app_scope() = 'participant' AND EXISTS (SELECT 1 FROM certificates c WHERE c.id = certificate_id));
CREATE POLICY participant_read ON certificate_renewals FOR SELECT USING (app_scope() = 'participant' AND EXISTS (SELECT 1 FROM certificates c WHERE c.id = certificate_id));
CREATE POLICY participant_insert ON certificate_renewals FOR INSERT WITH CHECK (app_scope() = 'participant' AND status = 'requested' AND EXISTS (SELECT 1 FROM certificates c WHERE c.id = certificate_id));
CREATE POLICY participant_read ON learning_histories FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY participant_read ON cpd_records FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));

CREATE POLICY participant_read ON service_tickets FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY participant_insert ON service_tickets FOR INSERT WITH CHECK (app_scope() = 'participant' AND participant_id = app_id('participant_id') AND status = 'open');
CREATE POLICY corporate_read ON service_tickets FOR SELECT USING (app_scope() = 'corporate' AND client_id = app_id('client_id'));
CREATE POLICY corporate_insert ON service_tickets FOR INSERT WITH CHECK (app_scope() = 'corporate' AND client_id = app_id('client_id') AND status = 'open');
CREATE POLICY participant_read ON privacy_requests FOR SELECT USING (app_scope() = 'participant' AND participant_id = app_id('participant_id'));
CREATE POLICY participant_insert ON privacy_requests FOR INSERT WITH CHECK (app_scope() = 'participant' AND participant_id = app_id('participant_id') AND status = 'received');
CREATE POLICY own_user ON users FOR SELECT USING (app_scope() <> 'none' AND id = app_id('user_id'));

-- ───── Pemisahan tugas pada persetujuan sertifikasi ─────
CREATE FUNCTION guard_application() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending_check' OR NEW.checker_id IS NOT NULL OR NEW.approver_id IS NOT NULL THEN RAISE EXCEPTION 'application_must_start_pending'; END IF;
    IF NEW.maker_id IS DISTINCT FROM app_id('user_id') THEN RAISE EXCEPTION 'maker_must_be_actor'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.kind <> OLD.kind OR NEW.participant_id <> OLD.participant_id OR NEW.enrollment_id IS DISTINCT FROM OLD.enrollment_id OR NEW.source_certificate_id IS DISTINCT FROM OLD.source_certificate_id THEN
    RAISE EXCEPTION 'application_subject_immutable';
  END IF;
  IF NEW.status <> OLD.status AND NOT (
    (OLD.status = 'pending_check' AND NEW.status IN ('pending_approval','rejected','cancelled')) OR
    (OLD.status = 'pending_approval' AND NEW.status IN ('approved','rejected','cancelled')) OR
    (OLD.status = 'rejected' AND NEW.status IN ('pending_check','cancelled')) OR
    (OLD.status = 'approved' AND NEW.status IN ('issued','cancelled'))) THEN
    RAISE EXCEPTION 'application_transition_invalid: % -> %', OLD.status, NEW.status;
  END IF;
  IF OLD.status NOT IN ('rejected') AND (NEW.certificate_name <> OLD.certificate_name OR NEW.scheme_id <> OLD.scheme_id) THEN RAISE EXCEPTION 'application_content_locked'; END IF;
  IF NEW.maker_id IS DISTINCT FROM OLD.maker_id AND (NEW.status <> 'pending_check' OR NEW.maker_id IS DISTINCT FROM app_id('user_id')) THEN RAISE EXCEPTION 'maker_must_be_actor'; END IF;
  IF NEW.checker_id IS DISTINCT FROM OLD.checker_id AND NEW.checker_id IS NOT NULL AND NEW.checker_id IS DISTINCT FROM app_id('user_id') THEN RAISE EXCEPTION 'checker_must_be_actor'; END IF;
  IF NEW.approver_id IS DISTINCT FROM OLD.approver_id AND NEW.approver_id IS NOT NULL AND NEW.approver_id IS DISTINCT FROM app_id('user_id') THEN RAISE EXCEPTION 'approver_must_be_actor'; END IF;
  IF NEW.checker_id = NEW.maker_id OR NEW.approver_id = NEW.maker_id OR NEW.approver_id = NEW.checker_id THEN RAISE EXCEPTION 'segregation_of_duties'; END IF;
  IF NEW.status IN ('pending_approval','approved','issued') AND NEW.checker_id IS NULL THEN RAISE EXCEPTION 'checker_required'; END IF;
  IF NEW.status IN ('approved','issued') AND NEW.approver_id IS NULL THEN RAISE EXCEPTION 'approver_required'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_application BEFORE INSERT OR UPDATE ON certification_applications FOR EACH ROW EXECUTE FUNCTION guard_application();

CREATE FUNCTION guard_import() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.maker_id IS DISTINCT FROM app_id('user_id') OR NEW.approver_id IS NOT NULL OR NEW.status <> 'preview' THEN RAISE EXCEPTION 'maker_must_be_actor'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.maker_id <> OLD.maker_id OR NEW.kind <> OLD.kind OR NEW.rows <> OLD.rows THEN RAISE EXCEPTION 'import_content_immutable'; END IF;
  IF NEW.approver_id = NEW.maker_id THEN RAISE EXCEPTION 'segregation_of_duties'; END IF;
  IF NEW.approver_id IS DISTINCT FROM OLD.approver_id AND NEW.approver_id IS DISTINCT FROM app_id('user_id') THEN RAISE EXCEPTION 'approver_must_be_actor'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_import BEFORE INSERT OR UPDATE ON import_jobs FOR EACH ROW EXECUTE FUNCTION guard_import();

-- ───── Integritas sertifikat ─────
CREATE FUNCTION guard_certificate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a certification_applications%ROWTYPE; i import_jobs%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'certificate_cannot_be_deleted'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.application_id IS NOT NULL THEN
      SELECT * INTO a FROM certification_applications WHERE id = NEW.application_id FOR UPDATE;
      IF NOT FOUND OR a.status <> 'approved' OR a.participant_id <> NEW.participant_id OR a.certificate_name <> NEW.recipient_name THEN RAISE EXCEPTION 'certificate_requires_approved_application'; END IF;
    ELSIF NEW.import_job_id IS NOT NULL THEN
      SELECT * INTO i FROM import_jobs WHERE id = NEW.import_job_id;
      IF NOT FOUND OR i.kind <> 'historical_certificates' OR i.status <> 'approved' OR i.approver_id IS NULL OR i.approver_id = i.maker_id THEN RAISE EXCEPTION 'certificate_requires_approved_import'; END IF;
    ELSE RAISE EXCEPTION 'certificate_requires_approval';
    END IF;
    IF NEW.status NOT IN ('active','expired') THEN RAISE EXCEPTION 'certificate_initial_status_invalid'; END IF;
    RETURN NEW;
  END IF;
  IF ROW(NEW.certificate_no, NEW.verification_token, NEW.application_id, NEW.import_job_id, NEW.participant_id, NEW.recipient_name, NEW.program_title, NEW.certificate_type, NEW.issued_at, NEW.valid_until, NEW.issuer_name)
     IS DISTINCT FROM ROW(OLD.certificate_no, OLD.verification_token, OLD.application_id, OLD.import_job_id, OLD.participant_id, OLD.recipient_name, OLD.program_title, OLD.certificate_type, OLD.issued_at, OLD.valid_until, OLD.issuer_name) THEN
    RAISE EXCEPTION 'certificate_content_immutable';
  END IF;
  IF OLD.document_sha256 IS NOT NULL AND NEW.document_sha256 IS DISTINCT FROM OLD.document_sha256 THEN RAISE EXCEPTION 'certificate_document_immutable'; END IF;
  IF NEW.status <> OLD.status AND NOT (
    (OLD.status = 'active' AND NEW.status IN ('expired','suspended','revoked','superseded')) OR
    (OLD.status = 'suspended' AND NEW.status IN ('active','expired','revoked')) OR
    (OLD.status = 'expired' AND NEW.status IN ('superseded','revoked'))) THEN
    RAISE EXCEPTION 'certificate_transition_invalid: % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_certificate BEFORE INSERT OR UPDATE OR DELETE ON certificates FOR EACH ROW EXECUTE FUNCTION guard_certificate();

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'append_only: %', TG_TABLE_NAME; END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['audit_logs','certificate_documents','certificate_events','certification_approvals','enrollment_approvals','certificate_revocations','participant_consents'] LOOP
    EXECUTE format('CREATE TRIGGER append_only BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION forbid_change()', t);
  END LOOP;
END $$;

-- Verifikasi publik: satu fungsi, satu token, data minimum. Peran publik tidak dapat membaca tabel certificates.
CREATE FUNCTION public_certificate(token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object('id', c.id, 'certificateNo', c.certificate_no, 'recipientName', c.recipient_name, 'programTitle', c.program_title,
    'certificateType', c.certificate_type, 'issuerName', c.issuer_name, 'issuedAt', c.issued_at, 'validUntil', c.valid_until,
    'status', CASE WHEN c.status = 'active' AND c.valid_until < (now() AT TIME ZONE 'Asia/Jakarta')::date THEN 'expired' ELSE c.status END,
    'documentSha256', c.document_sha256, 'historical', c.import_job_id IS NOT NULL)
  FROM certificates c WHERE c.verification_token = token;
$$;
-- Pencarian nomor wajib disertai nama yang sama, sehingga nomor urut tidak dapat dipakai mendaftar nama peserta.
CREATE FUNCTION public_certificate_token(number text, holder text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.verification_token FROM certificates c WHERE upper(c.certificate_no) = upper(btrim(number))
    AND regexp_replace(lower(c.recipient_name), '[^[:alnum:]]+', ' ', 'g') = regexp_replace(lower(btrim(holder)), '[^[:alnum:]]+', ' ', 'g');
$$;

-- ───── Audit berantai ─────
CREATE FUNCTION audit_digest(prev text, seq bigint, at timestamptz, actor uuid, label text, action text, entity text, entity_id text, detail jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', prev, seq, to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), coalesce(actor::text,''), label, action, entity, coalesce(entity_id,''), detail::text), 'UTF8')), 'hex');
$$;
CREATE FUNCTION append_audit(actor uuid, label text, p_action text, p_entity text, p_entity_id text, p_detail jsonb) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE last audit_logs%ROWTYPE; n bigint; t timestamptz := clock_timestamp(); p text;
BEGIN
  PERFORM pg_advisory_xact_lock(720261225);
  SELECT * INTO last FROM audit_logs ORDER BY seq DESC LIMIT 1;
  n := coalesce(last.seq, 0) + 1; p := coalesce(last.hash, repeat('0', 64));
  INSERT INTO audit_logs(seq, at, actor_id, actor_label, action, entity, entity_id, detail, prev_hash, hash)
  VALUES (n, t, actor, label, p_action, p_entity, p_entity_id, p_detail, p, audit_digest(p, n, t, actor, label, p_action, p_entity, p_entity_id, p_detail));
  RETURN n;
END $$;
CREATE FUNCTION verify_audit_chain() RETURNS TABLE(checked bigint, broken_at bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH x AS (SELECT seq, prev_hash = coalesce(lag(hash) OVER (ORDER BY seq), repeat('0', 64)) AND seq = row_number() OVER (ORDER BY seq)
    AND hash = audit_digest(prev_hash, seq, at, actor_id, actor_label, action, entity, entity_id, detail) AS ok FROM audit_logs)
  SELECT count(*), min(seq) FILTER (WHERE NOT ok) FROM x;
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
