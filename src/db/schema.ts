import { sql } from "drizzle-orm";
import {
  bigint, boolean, customType, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const created = () => ts("created_at").notNull().defaultNow();
/** Kolom baku entitas yang dikelola pengguna: penguncian optimistis dan penghapusan lunak. */
const managed = () => ({
  createdAt: created(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdBy: uuid("created_by"),
  version: integer("version").notNull().default(1),
  deletedAt: ts("deleted_at"),
});

/* ───────────── Organisasi & referensi ───────────── */
export const organizations = pgTable("organizations", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), legalName: text("legal_name").notNull(),
  address: text("address"), city: text("city"), email: text("email"), phone: text("phone"), website: text("website"), ...managed(),
});
export const businessUnits = pgTable("business_units", {
  id: id(), organizationId: uuid("organization_id").notNull().references(() => organizations.id),
  code: text("code").notNull().unique(), name: text("name").notNull(), kind: text("kind").notNull().default("divisi"),
  city: text("city"), address: text("address"), ...managed(),
});
export const masterReferences = pgTable("master_references", {
  id: id(), kind: text("kind").notNull(), code: text("code").notNull(), name: text("name").notNull(), description: text("description"),
  sortOrder: integer("sort_order").notNull().default(0), ...managed(),
}, (t) => [unique("master_references_kind_code").on(t.kind, t.code)]);
export const systemSettings = pgTable("system_settings", {
  key: text("key").primaryKey(), value: jsonb("value").notNull(), description: text("description"),
  updatedAt: ts("updated_at").notNull().defaultNow(), updatedBy: uuid("updated_by"),
});

/* ───────────── Pelanggan korporasi ───────────── */
export const corporateClients = pgTable("corporate_clients", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), industry: text("industry"),
  address: text("address"), city: text("city"), email: text("email"), phone: text("phone"),
  contractReference: text("contract_reference"), contractStart: date("contract_start"), contractEnd: date("contract_end"),
  dataProcessingBasis: text("data_processing_basis"), rticoreReference: text("rticore_reference"),
  status: text("status").notNull().default("active"), notes: text("notes"), ...managed(),
});
export const corporateContacts = pgTable("corporate_contacts", {
  id: id(), clientId: uuid("client_id").notNull().references(() => corporateClients.id), name: text("name").notNull(),
  position: text("position"), email: text("email"), phone: text("phone"), isPrimary: boolean("is_primary").notNull().default(false), ...managed(),
}, (t) => [index("corporate_contacts_client").on(t.clientId)]);

/* ───────────── Peserta ───────────── */
export const participants = pgTable("participants", {
  id: id(), participantNo: text("participant_no").notNull().unique(), fullName: text("full_name").notNull(),
  email: text("email").notNull(), phone: text("phone"), institution: text("institution"), position: text("position"),
  clientId: uuid("client_id").references(() => corporateClients.id), status: text("status").notNull().default("active"),
  source: text("source").notNull().default("admin"), ...managed(),
}, (t) => [
  uniqueIndex("participants_email_active").on(sql`lower(${t.email})`).where(sql`${t.deletedAt} is null`),
  index("participants_client").on(t.clientId), index("participants_name").on(sql`lower(${t.fullName})`),
]);
export const participantProfiles = pgTable("participant_profiles", {
  participantId: uuid("participant_id").primaryKey().references(() => participants.id),
  professionalSummary: text("professional_summary"), education: text("education"), linkedinUrl: text("linkedin_url"),
  communicationPreference: text("communication_preference").notNull().default("email"), language: text("language").notNull().default("id"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});
export const participantConsents = pgTable("participant_consents", {
  id: id(), participantId: uuid("participant_id").notNull().references(() => participants.id), purpose: text("purpose").notNull(),
  policyVersion: text("policy_version").notNull(), granted: boolean("granted").notNull(), channel: text("channel").notNull(),
  recordedAt: ts("recorded_at").notNull().defaultNow(), recordedBy: uuid("recorded_by"),
}, (t) => [index("participant_consents_participant").on(t.participantId)]);

/* ───────────── Instruktur & asesor ───────────── */
export const instructors = pgTable("instructors", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), email: text("email"), phone: text("phone"),
  kind: text("kind").notNull().default("instructor"), expertise: text("expertise"), biography: text("biography"),
  certifications: text("certifications"), honorariumPerDay: bigint("honorarium_per_day", { mode: "number" }),
  status: text("status").notNull().default("active"), ...managed(),
});
export const instructorAvailability = pgTable("instructor_availability", {
  id: id(), instructorId: uuid("instructor_id").notNull().references(() => instructors.id), startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on").notNull(), availability: text("availability").notNull().default("unavailable"), notes: text("notes"), ...managed(),
}, (t) => [index("instructor_availability_instructor").on(t.instructorId)]);
export const instructorCompetencies = pgTable("instructor_competencies", {
  id: id(), instructorId: uuid("instructor_id").notNull().references(() => instructors.id),
  competencyId: uuid("competency_id").notNull().references((): AnyPgColumn => competencies.id), level: text("level").notNull().default("intermediate"), ...managed(),
}, (t) => [unique("instructor_competencies_pair").on(t.instructorId, t.competencyId)]);
export const assessors = pgTable("assessors", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), email: text("email"), phone: text("phone"),
  competencyField: text("competency_field").notNull(), authorityReference: text("authority_reference"), licenseNo: text("license_no"),
  licenseValidUntil: date("license_valid_until"), status: text("status").notNull().default("active"), ...managed(),
});

/* ───────────── Kompetensi & katalog ───────────── */
export const competencyFrameworks = pgTable("competency_frameworks", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), description: text("description"), reference: text("reference"), ...managed(),
});
export const competencies = pgTable("competencies", {
  id: id(), frameworkId: uuid("framework_id").references(() => competencyFrameworks.id), code: text("code").notNull().unique(),
  name: text("name").notNull(), level: text("level").notNull().default("intermediate"), description: text("description"), ...managed(),
});
export const trainingCategories = pgTable("training_categories", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), description: text("description"), ...managed(),
});
export const certificationSchemes = pgTable("certification_schemes", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(),
  certificateType: text("certificate_type").notNull(), numberCode: text("number_code").notNull(),
  validityMonths: integer("validity_months"), requirements: text("requirements"), renewalTerms: text("renewal_terms"),
  renewalCpdPoints: integer("renewal_cpd_points").notNull().default(0),
  issuingAuthority: text("issuing_authority").notNull().default("rti"), partnerName: text("partner_name"),
  authorityReference: text("authority_reference"), authorityValidUntil: date("authority_valid_until"),
  templateId: uuid("template_id").references((): AnyPgColumn => certificateTemplates.id), status: text("status").notNull().default("active"), ...managed(),
});
export const trainingPrograms = pgTable("training_programs", {
  id: id(), code: text("code").notNull().unique(), title: text("title").notNull(), titleEn: text("title_en"),
  categoryId: uuid("category_id").references(() => trainingCategories.id), schemeId: uuid("scheme_id").references(() => certificationSchemes.id),
  description: text("description"), objectives: text("objectives"), audience: text("audience"), prerequisites: text("prerequisites"),
  prerequisiteProgramId: uuid("prerequisite_program_id").references((): AnyPgColumn => trainingPrograms.id),
  durationHours: numeric("duration_hours", { precision: 6, scale: 1, mode: "number" }).notNull(), method: text("method").notNull().default("offline"),
  programType: text("program_type").notNull().default("public"), price: bigint("price", { mode: "number" }),
  cpdPoints: integer("cpd_points").notNull().default(0), status: text("status").notNull().default("draft"), ...managed(),
}, (t) => [index("training_programs_status").on(t.status)]);
export const trainingSyllabuses = pgTable("training_syllabuses", {
  id: id(), programId: uuid("program_id").notNull().references(() => trainingPrograms.id), sequence: integer("sequence").notNull(),
  topic: text("topic").notNull(), description: text("description"), hours: numeric("hours", { precision: 5, scale: 1, mode: "number" }).notNull().default(0), ...managed(),
}, (t) => [index("training_syllabuses_program").on(t.programId)]);
export const programCompetencies = pgTable("program_competencies", {
  id: id(), programId: uuid("program_id").notNull().references(() => trainingPrograms.id),
  competencyId: uuid("competency_id").notNull().references(() => competencies.id), level: text("level").notNull().default("intermediate"), ...managed(),
}, (t) => [unique("program_competencies_pair").on(t.programId, t.competencyId)]);

/* ───────────── Operasional training ───────────── */
export const trainingPlans = pgTable("training_plans", {
  id: id(), year: integer("year").notNull(), month: integer("month").notNull(), programId: uuid("program_id").notNull().references(() => trainingPrograms.id),
  targetClasses: integer("target_classes").notNull().default(1), targetParticipants: integer("target_participants").notNull().default(0),
  targetRevenue: bigint("target_revenue", { mode: "number" }), instructorNeeds: text("instructor_needs"), notes: text("notes"), ...managed(),
}, (t) => [unique("training_plans_period_program").on(t.year, t.month, t.programId)]);
export const trainingVenues = pgTable("training_venues", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), kind: text("kind").notNull().default("room"),
  address: text("address"), city: text("city"), capacity: integer("capacity"), equipment: text("equipment"), meetingUrl: text("meeting_url"), ...managed(),
});
export const trainingBatches = pgTable("training_batches", {
  id: id(), batchNo: text("batch_no").notNull().unique(), programId: uuid("program_id").notNull().references(() => trainingPrograms.id),
  title: text("title"), trainingType: text("training_type").notNull().default("public"), method: text("method").notNull().default("offline"),
  clientId: uuid("client_id").references(() => corporateClients.id), venueId: uuid("venue_id").references(() => trainingVenues.id),
  instructorId: uuid("instructor_id").references(() => instructors.id), assessorId: uuid("assessor_id").references(() => assessors.id),
  coordinatorId: uuid("coordinator_id").references((): AnyPgColumn => users.id),
  startsOn: date("starts_on").notNull(), endsOn: date("ends_on").notNull(), capacity: integer("capacity").notNull().default(20),
  registrationOpen: boolean("registration_open").notNull().default(false), status: text("status").notNull().default("planned"),
  preparation: jsonb("preparation").$type<Record<string, boolean>>().notNull().default({}), minutes: text("minutes"),
  closedAt: ts("closed_at"), notes: text("notes"), ...managed(),
}, (t) => [index("training_batches_dates").on(t.startsOn, t.endsOn), index("training_batches_program").on(t.programId), index("training_batches_client").on(t.clientId)]);
export const trainingSessions = pgTable("training_sessions", {
  id: id(), batchId: uuid("batch_id").notNull().references(() => trainingBatches.id), sequence: integer("sequence").notNull(),
  topic: text("topic").notNull(), startsAt: ts("starts_at").notNull(), endsAt: ts("ends_at").notNull(),
  instructorId: uuid("instructor_id").references(() => instructors.id), venueId: uuid("venue_id").references(() => trainingVenues.id),
  attendanceValidatedAt: ts("attendance_validated_at"), attendanceValidatedBy: uuid("attendance_validated_by"), ...managed(),
}, (t) => [index("training_sessions_batch").on(t.batchId), index("training_sessions_time").on(t.startsAt, t.endsAt)]);
export const enrollments = pgTable("enrollments", {
  id: id(), registrationNo: text("registration_no").notNull().unique(), batchId: uuid("batch_id").notNull().references(() => trainingBatches.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id), clientId: uuid("client_id").references(() => corporateClients.id),
  channel: text("channel").notNull().default("admin"), status: text("status").notNull().default("pending"),
  replacedById: uuid("replaced_by_id"), paymentStatus: text("payment_status").notNull().default("unverified"), notes: text("notes"), ...managed(),
}, (t) => [
  uniqueIndex("enrollments_batch_participant_active").on(t.batchId, t.participantId).where(sql`${t.status} not in ('cancelled','rejected','replaced')`),
  index("enrollments_participant").on(t.participantId), index("enrollments_client").on(t.clientId), index("enrollments_status").on(t.status),
]);
export const enrollmentApprovals = pgTable("enrollment_approvals", {
  id: id(), enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id), fromStatus: text("from_status").notNull(),
  toStatus: text("to_status").notNull(), reason: text("reason"), decidedBy: uuid("decided_by"), decidedAt: ts("decided_at").notNull().defaultNow(),
}, (t) => [index("enrollment_approvals_enrollment").on(t.enrollmentId)]);
export const attendanceRecords = pgTable("attendance_records", {
  id: id(), sessionId: uuid("session_id").notNull().references(() => trainingSessions.id), enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id),
  status: text("status").notNull(), method: text("method").notNull().default("manual"), checkInAt: ts("check_in_at"), checkOutAt: ts("check_out_at"),
  recordedBy: uuid("recorded_by"), updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [unique("attendance_records_session_enrollment").on(t.sessionId, t.enrollmentId), index("attendance_records_enrollment").on(t.enrollmentId)]);
export const attendanceTokens = pgTable("attendance_tokens", {
  id: id(), sessionId: uuid("session_id").notNull().references(() => trainingSessions.id), tokenHash: text("token_hash").notNull().unique(),
  purpose: text("purpose").notNull().default("check_in"), expiresAt: ts("expires_at").notNull(), createdBy: uuid("created_by"), createdAt: created(),
});
export const files = pgTable("files", {
  id: id(), name: text("name").notNull(), mime: text("mime").notNull(), size: integer("size").notNull(), sha256: text("sha256").notNull(),
  content: bytea("content").notNull(), createdBy: uuid("created_by"), createdAt: created(),
});
export const trainingMaterials = pgTable("training_materials", {
  id: id(), programId: uuid("program_id").notNull().references(() => trainingPrograms.id), batchId: uuid("batch_id").references(() => trainingBatches.id),
  title: text("title").notNull(), kind: text("kind").notNull().default("modul"), revision: integer("revision").notNull().default(1),
  fileId: uuid("file_id").references(() => files.id), url: text("url"), availableFrom: ts("available_from"), availableUntil: ts("available_until"), ...managed(),
}, (t) => [index("training_materials_program").on(t.programId)]);
export const trainingEvaluations = pgTable("training_evaluations", {
  id: id(), enrollmentId: uuid("enrollment_id").notNull().unique().references(() => enrollments.id), batchId: uuid("batch_id").notNull().references(() => trainingBatches.id),
  programScore: integer("program_score").notNull(), instructorScore: integer("instructor_score").notNull(), facilityScore: integer("facility_score").notNull(),
  materialScore: integer("material_score").notNull(), overallScore: integer("overall_score").notNull(), nps: integer("nps").notNull(),
  feedback: text("feedback"), recommendation: text("recommendation"), submittedAt: ts("submitted_at").notNull().defaultNow(),
}, (t) => [index("training_evaluations_batch").on(t.batchId)]);

/* ───────────── Asesmen ───────────── */
export const assessmentTemplates = pgTable("assessment_templates", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), kind: text("kind").notNull().default("rubric"),
  programId: uuid("program_id").references(() => trainingPrograms.id), criteria: text("criteria"), maxScore: integer("max_score").notNull().default(100), ...managed(),
});
export const questionBanks = pgTable("question_banks", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), programId: uuid("program_id").references(() => trainingPrograms.id),
  competencyId: uuid("competency_id").references(() => competencies.id), description: text("description"), ...managed(),
});
export const questions = pgTable("questions", {
  id: id(), bankId: uuid("bank_id").notNull().references(() => questionBanks.id), kind: text("kind").notNull().default("choice"),
  difficulty: text("difficulty").notNull().default("medium"), prompt: text("prompt").notNull(), options: text("options"),
  answerKey: text("answer_key"), points: integer("points").notNull().default(1), revision: integer("revision").notNull().default(1), ...managed(),
}, (t) => [index("questions_bank").on(t.bankId)]);
export const examinations = pgTable("examinations", {
  id: id(), batchId: uuid("batch_id").notNull().references(() => trainingBatches.id), bankId: uuid("bank_id").notNull().references(() => questionBanks.id),
  title: text("title").notNull(), kind: text("kind").notNull().default("final"), opensAt: ts("opens_at").notNull(), closesAt: ts("closes_at").notNull(),
  durationMinutes: integer("duration_minutes").notNull().default(60), questionCount: integer("question_count").notNull().default(10),
  passingGrade: integer("passing_grade").notNull().default(70), maxAttempts: integer("max_attempts").notNull().default(1), ...managed(),
}, (t) => [index("examinations_batch").on(t.batchId)]);
export type AttemptQuestion = { id: string; kind: string; prompt: string; options: string[]; points: number; key: string | null };
export const examinationAttempts = pgTable("examination_attempts", {
  id: id(), examinationId: uuid("examination_id").notNull().references(() => examinations.id), enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id),
  attemptNo: integer("attempt_no").notNull(), questionSet: jsonb("question_set").$type<AttemptQuestion[]>().notNull(),
  answers: jsonb("answers").$type<Record<string, string>>().notNull().default({}), startedAt: ts("started_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(), submittedAt: ts("submitted_at"), score: numeric("score", { precision: 5, scale: 2, mode: "number" }),
  status: text("status").notNull().default("in_progress"),
}, (t) => [unique("examination_attempts_no").on(t.examinationId, t.enrollmentId, t.attemptNo)]);
export const assessmentResults = pgTable("assessment_results", {
  id: id(), enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id), kind: text("kind").notNull(),
  score: numeric("score", { precision: 5, scale: 2, mode: "number" }).notNull(), source: text("source").notNull().default("manual"),
  attemptId: uuid("attempt_id").references(() => examinationAttempts.id), notes: text("notes"), gradedBy: uuid("graded_by"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [unique("assessment_results_enrollment_kind").on(t.enrollmentId, t.kind)]);
export const competencyAssessments = pgTable("competency_assessments", {
  id: id(), enrollmentId: uuid("enrollment_id").notNull().unique().references(() => enrollments.id), assessorUserId: uuid("assessor_user_id"),
  evidence: text("evidence").notNull(), decision: text("decision").notNull(), notes: text("notes"), appealStatus: text("appeal_status").notNull().default("none"),
  appealReason: text("appeal_reason"), decidedAt: ts("decided_at").notNull().defaultNow(),
});

/* ───────────── Sertifikasi ───────────── */
export type RuleConfig = { type: string; value?: number };
export const eligibilityRules = pgTable("eligibility_rules", {
  id: id(), schemeId: uuid("scheme_id").notNull().references(() => certificationSchemes.id), ruleType: text("rule_type").notNull(),
  threshold: numeric("threshold", { precision: 6, scale: 2, mode: "number" }), ...managed(),
}, (t) => [uniqueIndex("eligibility_rules_scheme_type").on(t.schemeId, t.ruleType).where(sql`${t.deletedAt} is null`)]);
export type EligibilityCheck = { rule: string; label: string; passed: boolean; detail: string };
export const certificationApplications = pgTable("certification_applications", {
  id: id(), kind: text("kind").notNull().default("initial"), enrollmentId: uuid("enrollment_id").references(() => enrollments.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id), schemeId: uuid("scheme_id").notNull().references(() => certificationSchemes.id),
  sourceCertificateId: uuid("source_certificate_id").references((): AnyPgColumn => certificates.id),
  certificateName: text("certificate_name").notNull(), eligibility: jsonb("eligibility").$type<EligibilityCheck[]>().notNull(),
  reason: text("reason"), status: text("status").notNull().default("pending_check"), round: integer("round").notNull().default(1),
  makerId: uuid("maker_id").notNull(), submittedAt: ts("submitted_at").notNull().defaultNow(),
  checkerId: uuid("checker_id"), checkedAt: ts("checked_at"), approverId: uuid("approver_id"), approvedAt: ts("approved_at"),
  rejectionReason: text("rejection_reason"), updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("certification_applications_enrollment").on(t.enrollmentId).where(sql`${t.kind} = 'initial'`),
  uniqueIndex("certification_applications_source_open").on(t.sourceCertificateId).where(sql`${t.status} not in ('issued','cancelled')`),
  index("certification_applications_status").on(t.status),
]);
export const certificationApprovals = pgTable("certification_approvals", {
  id: id(), applicationId: uuid("application_id").notNull().references(() => certificationApplications.id), round: integer("round").notNull(),
  stage: text("stage").notNull(), decision: text("decision").notNull(), reason: text("reason"), actorId: uuid("actor_id").notNull(),
  createdAt: created(),
}, (t) => [index("certification_approvals_application").on(t.applicationId)]);
export type Signatory = { name: string; title: string };
export type TemplateDesign = {
  orientation: "landscape" | "portrait"; language: "id" | "en"; accent: string; ink: string; heading: string; preamble: string; statement: string;
  footer: string; signatories: Signatory[]; showHours: boolean; showWatermark: boolean; partnerLogoFileId: string | null;
};
export const certificateTemplates = pgTable("certificate_templates", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), certificateType: text("certificate_type").notNull(),
  activeVersion: integer("active_version"), status: text("status").notNull().default("draft"), ...managed(),
});
export const certificateTemplateVersions = pgTable("certificate_template_versions", {
  id: id(), templateId: uuid("template_id").notNull().references(() => certificateTemplates.id), versionNo: integer("version_no").notNull(),
  design: jsonb("design").$type<TemplateDesign>().notNull(), publishedAt: ts("published_at"), publishedBy: uuid("published_by"),
  createdBy: uuid("created_by"), createdAt: created(),
}, (t) => [unique("certificate_template_versions_no").on(t.templateId, t.versionNo)]);
export const certificateSequences = pgTable("certificate_sequences", {
  prefix: text("prefix").notNull(), year: integer("year").notNull(), lastValue: integer("last_value").notNull(),
}, (t) => [primaryKey({ columns: [t.prefix, t.year] })]);
export const certificates = pgTable("certificates", {
  id: id(), certificateNo: text("certificate_no").notNull().unique(), verificationToken: text("verification_token").notNull().unique(),
  applicationId: uuid("application_id").unique().references(() => certificationApplications.id), importJobId: uuid("import_job_id").references(() => importJobs.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id), enrollmentId: uuid("enrollment_id").references(() => enrollments.id),
  clientId: uuid("client_id").references(() => corporateClients.id), schemeId: uuid("scheme_id").references(() => certificationSchemes.id),
  certificateType: text("certificate_type").notNull(), recipientName: text("recipient_name").notNull(), programTitle: text("program_title").notNull(),
  heldFrom: date("held_from"), heldUntil: date("held_until"), hours: numeric("hours", { precision: 6, scale: 1, mode: "number" }),
  issuerName: text("issuer_name").notNull(), issuedAt: ts("issued_at").notNull(), validUntil: date("valid_until"),
  status: text("status").notNull().default("active"), replacesId: uuid("replaces_id").references((): AnyPgColumn => certificates.id),
  templateVersionId: uuid("template_version_id").references(() => certificateTemplateVersions.id), documentSha256: text("document_sha256"),
  createdAt: created(), updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [index("certificates_participant").on(t.participantId), index("certificates_client").on(t.clientId), index("certificates_status_valid").on(t.status, t.validUntil)]);
export const certificateDocuments = pgTable("certificate_documents", {
  certificateId: uuid("certificate_id").primaryKey().references(() => certificates.id), content: bytea("content").notNull(), sha256: text("sha256").notNull(),
  size: integer("size").notNull(), createdAt: created(),
});
export const certificateEvents = pgTable("certificate_events", {
  id: id(), certificateId: uuid("certificate_id").notNull().references(() => certificates.id), event: text("event").notNull(),
  fromStatus: text("from_status"), toStatus: text("to_status"), reason: text("reason"), actorId: uuid("actor_id"), createdAt: created(),
}, (t) => [index("certificate_events_certificate").on(t.certificateId)]);
export const certificateVerifications = pgTable("certificate_verifications", {
  id: id(), certificateId: uuid("certificate_id").references(() => certificates.id), channel: text("channel").notNull(), outcome: text("outcome").notNull(),
  ipHash: text("ip_hash"), createdAt: created(),
}, (t) => [index("certificate_verifications_certificate").on(t.certificateId), index("certificate_verifications_time").on(t.createdAt)]);
export const certificateRevocations = pgTable("certificate_revocations", {
  id: id(), certificateId: uuid("certificate_id").notNull().unique().references(() => certificates.id), reason: text("reason").notNull(),
  revokedBy: uuid("revoked_by").notNull(), revokedAt: ts("revoked_at").notNull().defaultNow(),
});
export const certificateRenewals = pgTable("certificate_renewals", {
  id: id(), certificateId: uuid("certificate_id").notNull().references(() => certificates.id), applicationId: uuid("application_id").references(() => certificationApplications.id),
  requestedBy: uuid("requested_by"), statement: text("statement").notNull(), status: text("status").notNull().default("requested"), createdAt: created(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("certificate_renewals_open").on(t.certificateId).where(sql`${t.status} in ('requested','submitted')`)]);

/* ───────────── Riwayat belajar ───────────── */
export const learningHistories = pgTable("learning_histories", {
  id: id(), participantId: uuid("participant_id").notNull().references(() => participants.id), enrollmentId: uuid("enrollment_id").unique().references(() => enrollments.id),
  programTitle: text("program_title").notNull(), provider: text("provider").notNull(), completedOn: date("completed_on").notNull(),
  hours: numeric("hours", { precision: 6, scale: 1, mode: "number" }).notNull().default(0), attendanceRate: numeric("attendance_rate", { precision: 5, scale: 2, mode: "number" }),
  finalScore: numeric("final_score", { precision: 5, scale: 2, mode: "number" }), outcome: text("outcome").notNull(), source: text("source").notNull().default("rticert"), createdAt: created(),
}, (t) => [index("learning_histories_participant").on(t.participantId)]);
export const cpdRecords = pgTable("cpd_records", {
  id: id(), participantId: uuid("participant_id").notNull().references(() => participants.id), activity: text("activity").notNull(),
  points: integer("points").notNull(), earnedOn: date("earned_on").notNull(), evidence: text("evidence"), status: text("status").notNull().default("verified"),
  enrollmentId: uuid("enrollment_id").unique().references(() => enrollments.id), ...managed(),
}, (t) => [index("cpd_records_participant").on(t.participantId)]);

/* ───────────── Notifikasi & pekerjaan latar ───────────── */
export const notificationTemplates = pgTable("notification_templates", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), subject: text("subject").notNull(), body: text("body").notNull(),
  active: boolean("active").notNull().default(true), ...managed(),
});
export const notifications = pgTable("notifications", {
  id: id(), templateCode: text("template_code").notNull(), recipientEmail: text("recipient_email").notNull(), participantId: uuid("participant_id").references(() => participants.id),
  subject: text("subject").notNull(), body: text("body").notNull(), attachmentCertificateId: uuid("attachment_certificate_id").references(() => certificates.id),
  idempotencyKey: text("idempotency_key").notNull().unique(), status: text("status").notNull().default("queued"), sentAt: ts("sent_at"), createdAt: created(),
}, (t) => [index("notifications_status").on(t.status)]);
export const notificationDeliveryLogs = pgTable("notification_delivery_logs", {
  id: id(), notificationId: uuid("notification_id").notNull().references(() => notifications.id), attempt: integer("attempt").notNull(),
  outcome: text("outcome").notNull(), detail: text("detail"), createdAt: created(),
}, (t) => [index("notification_delivery_logs_notification").on(t.notificationId)]);
export const jobs = pgTable("jobs", {
  id: id(), type: text("type").notNull(), payload: jsonb("payload").$type<Record<string, unknown>>().notNull(), idempotencyKey: text("idempotency_key").notNull().unique(),
  status: text("status").notNull().default("queued"), attempts: integer("attempts").notNull().default(0), maxAttempts: integer("max_attempts").notNull().default(5),
  runAt: ts("run_at").notNull().defaultNow(), lastError: text("last_error"), createdAt: created(), finishedAt: ts("finished_at"),
}, (t) => [index("jobs_due").on(t.status, t.runAt)]);

/* ───────────── Layanan, komersial, integrasi ───────────── */
export const serviceTickets = pgTable("service_tickets", {
  id: id(), ticketNo: text("ticket_no").notNull().unique(), kind: text("kind").notNull(), subject: text("subject").notNull(), description: text("description").notNull(),
  participantId: uuid("participant_id").references(() => participants.id), clientId: uuid("client_id").references(() => corporateClients.id),
  certificateId: uuid("certificate_id").references(() => certificates.id), priority: text("priority").notNull().default("normal"),
  status: text("status").notNull().default("open"), dueAt: ts("due_at"), resolution: text("resolution"), satisfaction: integer("satisfaction"),
  assignedTo: uuid("assigned_to"), resolvedAt: ts("resolved_at"), ...managed(),
}, (t) => [index("service_tickets_status").on(t.status), index("service_tickets_participant").on(t.participantId)]);
export const commercialReferences = pgTable("commercial_references", {
  id: id(), batchId: uuid("batch_id").references(() => trainingBatches.id), clientId: uuid("client_id").references(() => corporateClients.id),
  quotationRef: text("quotation_ref"), purchaseOrderRef: text("purchase_order_ref"), invoiceRef: text("invoice_ref"), transactionRef: text("transaction_ref"),
  amount: bigint("amount", { mode: "number" }).notNull().default(0), discount: bigint("discount", { mode: "number" }).notNull().default(0),
  invoiceStatus: text("invoice_status").notNull().default("none"), paymentStatus: text("payment_status").notNull().default("unpaid"),
  reconciledAt: date("reconciled_at"), notes: text("notes"), ...managed(),
});
export const integrationConfigs = pgTable("integration_configs", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), direction: text("direction").notNull().default("inbound"),
  baseUrl: text("base_url"), sourceOfTruth: text("source_of_truth"), enabled: boolean("enabled").notNull().default(false), notes: text("notes"), ...managed(),
});
export const integrationEvents = pgTable("integration_events", {
  id: id(), integration: text("integration").notNull(), operation: text("operation").notNull(), idempotencyKey: text("idempotency_key").notNull(),
  requestHash: text("request_hash").notNull(), outcome: text("outcome").notNull(), response: jsonb("response"), createdAt: created(),
}, (t) => [unique("integration_events_key").on(t.integration, t.idempotencyKey)]);

/* ───────────── Impor ───────────── */
export type ImportRow = { row: number; data: Record<string, string> };
export const importJobs = pgTable("import_jobs", {
  id: id(), kind: text("kind").notNull(), fileName: text("file_name").notNull(), fileSha256: text("file_sha256").notNull(),
  mapping: jsonb("mapping").$type<Record<string, string>>().notNull(), rows: jsonb("rows").$type<ImportRow[]>().notNull(),
  totalRows: integer("total_rows").notNull(), errorRows: integer("error_rows").notNull(), duplicateRows: integer("duplicate_rows").notNull(),
  importedRows: integer("imported_rows").notNull().default(0), status: text("status").notNull().default("preview"),
  makerId: uuid("maker_id").notNull(), approverId: uuid("approver_id"), createdAt: created(), finishedAt: ts("finished_at"),
});

/* ───────────── Identitas & akses ───────────── */
export const users = pgTable("users", {
  id: id(), email: text("email").notNull(), name: text("name").notNull(), passwordHash: text("password_hash"),
  status: text("status").notNull().default("invited"), emailVerifiedAt: ts("email_verified_at"),
  participantId: uuid("participant_id").references(() => participants.id), clientId: uuid("client_id").references(() => corporateClients.id),
  instructorId: uuid("instructor_id").references(() => instructors.id), assessorId: uuid("assessor_id").references(() => assessors.id),
  totpSecret: text("totp_secret"), mfaEnabledAt: ts("mfa_enabled_at"), totpLastStep: bigint("totp_last_step", { mode: "number" }),
  failedLogins: integer("failed_logins").notNull().default(0), lockedUntil: ts("locked_until"), lastLoginAt: ts("last_login_at"), ...managed(),
}, (t) => [uniqueIndex("users_email").on(sql`lower(${t.email})`)]);
export const roles = pgTable("roles", { code: text("code").primaryKey(), name: text("name").notNull(), description: text("description").notNull(), scope: text("scope").notNull() });
export const permissions = pgTable("permissions", { code: text("code").primaryKey(), description: text("description").notNull() });
export const rolePermissions = pgTable("role_permissions", {
  roleCode: text("role_code").notNull().references(() => roles.code), permissionCode: text("permission_code").notNull().references(() => permissions.code),
}, (t) => [primaryKey({ columns: [t.roleCode, t.permissionCode] })]);
export const userRoles = pgTable("user_roles", {
  userId: uuid("user_id").notNull().references(() => users.id), roleCode: text("role_code").notNull().references(() => roles.code),
  assignedBy: uuid("assigned_by"), assignedAt: ts("assigned_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.roleCode] })]);
export const sessions = pgTable("sessions", {
  id: id(), tokenHash: text("token_hash").notNull().unique(), userId: uuid("user_id").notNull().references(() => users.id), stage: text("stage").notNull(),
  userAgent: text("user_agent"), createdAt: created(), lastSeenAt: ts("last_seen_at").notNull().defaultNow(), expiresAt: ts("expires_at").notNull(), revokedAt: ts("revoked_at"),
}, (t) => [index("sessions_user").on(t.userId)]);
export const authTokens = pgTable("auth_tokens", {
  id: id(), userId: uuid("user_id").notNull().references(() => users.id), purpose: text("purpose").notNull(), tokenHash: text("token_hash").notNull().unique(),
  expiresAt: ts("expires_at").notNull(), usedAt: ts("used_at"), createdAt: created(),
});
export const recoveryCodes = pgTable("recovery_codes", {
  id: id(), userId: uuid("user_id").notNull().references(() => users.id), codeHash: text("code_hash").notNull(), usedAt: ts("used_at"), createdAt: created(),
}, (t) => [index("recovery_codes_user").on(t.userId)]);
export const rateLimits = pgTable("rate_limits", {
  bucket: text("bucket").primaryKey(), windowStart: ts("window_start").notNull(), hits: integer("hits").notNull(),
});

/* ───────────── Tata kelola ───────────── */
export const auditLogs = pgTable("audit_logs", {
  seq: bigint("seq", { mode: "number" }).primaryKey(), at: ts("at").notNull(), actorId: uuid("actor_id"), actorLabel: text("actor_label").notNull(),
  action: text("action").notNull(), entity: text("entity").notNull(), entityId: text("entity_id"), detail: jsonb("detail").notNull(),
  prevHash: text("prev_hash").notNull(), hash: text("hash").notNull(),
}, (t) => [index("audit_logs_entity").on(t.entity, t.entityId), index("audit_logs_at").on(t.at)]);
export const securityEvents = pgTable("security_events", {
  id: id(), kind: text("kind").notNull(), severity: text("severity").notNull().default("info"), userId: uuid("user_id"), ipHash: text("ip_hash"),
  detail: text("detail"), createdAt: created(),
}, (t) => [index("security_events_time").on(t.createdAt)]);
export const privacyRequests = pgTable("privacy_requests", {
  id: id(), participantId: uuid("participant_id").notNull().references(() => participants.id), kind: text("kind").notNull(), description: text("description"),
  status: text("status").notNull().default("received"), dueOn: date("due_on"), resolution: text("resolution"), ...managed(),
});
export const backupRecords = pgTable("backup_records", {
  id: id(), kind: text("kind").notNull().default("backup"), performedOn: date("performed_on").notNull(), location: text("location").notNull(),
  sha256: text("sha256"), result: text("result").notNull().default("success"), durationMinutes: integer("duration_minutes"), notes: text("notes"), ...managed(),
});
export const uatTestCases = pgTable("uat_test_cases", {
  id: id(), code: text("code").notNull().unique(), module: text("module").notNull(), scenario: text("scenario").notNull(), expected: text("expected").notNull(),
  result: text("result").notNull().default("not_run"), evidence: text("evidence"), executedOn: date("executed_on"), ...managed(),
});
export const releaseGates = pgTable("release_gates", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), priority: text("priority").notNull().default("P1"),
  status: text("status").notNull().default("open"), owner: text("owner"), evidence: text("evidence"), ...managed(),
});
