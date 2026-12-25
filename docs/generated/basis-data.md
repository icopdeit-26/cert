# ERD dan kamus data

<!-- Dibuat oleh npm run docs. Jangan diubah langsung. -->

76 tabel. Kontrol tambahan (Row Level Security, pemicu, dan fungsi audit) ada di `drizzle/0001_security.sql`.

## ERD

```mermaid
erDiagram
  assessors ||--o{ training_batches : "assessor_id"
  assessors ||--o{ users : "assessor_id"
  certificate_template_versions ||--o{ certificates : "template_version_id"
  certificate_templates ||--o{ certificate_template_versions : "template_id"
  certificate_templates ||--o{ certification_schemes : "template_id"
  certificates ||--o{ certificate_documents : "certificate_id"
  certificates ||--o{ certificate_events : "certificate_id"
  certificates ||--o{ certificate_renewals : "certificate_id"
  certificates ||--o{ certificate_revocations : "certificate_id"
  certificates ||--o{ certificate_verifications : "certificate_id"
  certificates ||--o{ certificates : "replaces_id"
  certificates ||--o{ certification_applications : "source_certificate_id"
  certificates ||--o{ notifications : "attachment_certificate_id"
  certificates ||--o{ service_tickets : "certificate_id"
  certification_applications ||--o{ certificate_renewals : "application_id"
  certification_applications ||--o{ certificates : "application_id"
  certification_applications ||--o{ certification_approvals : "application_id"
  certification_schemes ||--o{ certificates : "scheme_id"
  certification_schemes ||--o{ certification_applications : "scheme_id"
  certification_schemes ||--o{ eligibility_rules : "scheme_id"
  certification_schemes ||--o{ training_programs : "scheme_id"
  competencies ||--o{ instructor_competencies : "competency_id"
  competencies ||--o{ program_competencies : "competency_id"
  competencies ||--o{ question_banks : "competency_id"
  competency_frameworks ||--o{ competencies : "framework_id"
  corporate_clients ||--o{ certificates : "client_id"
  corporate_clients ||--o{ commercial_references : "client_id"
  corporate_clients ||--o{ corporate_contacts : "client_id"
  corporate_clients ||--o{ enrollments : "client_id"
  corporate_clients ||--o{ participants : "client_id"
  corporate_clients ||--o{ service_tickets : "client_id"
  corporate_clients ||--o{ training_batches : "client_id"
  corporate_clients ||--o{ users : "client_id"
  enrollments ||--o{ assessment_results : "enrollment_id"
  enrollments ||--o{ attendance_records : "enrollment_id"
  enrollments ||--o{ certificates : "enrollment_id"
  enrollments ||--o{ certification_applications : "enrollment_id"
  enrollments ||--o{ competency_assessments : "enrollment_id"
  enrollments ||--o{ cpd_records : "enrollment_id"
  enrollments ||--o{ enrollment_approvals : "enrollment_id"
  enrollments ||--o{ examination_attempts : "enrollment_id"
  enrollments ||--o{ learning_histories : "enrollment_id"
  enrollments ||--o{ training_evaluations : "enrollment_id"
  examination_attempts ||--o{ assessment_results : "attempt_id"
  examinations ||--o{ examination_attempts : "examination_id"
  files ||--o{ training_materials : "file_id"
  import_jobs ||--o{ certificates : "import_job_id"
  instructors ||--o{ instructor_availability : "instructor_id"
  instructors ||--o{ instructor_competencies : "instructor_id"
  instructors ||--o{ training_batches : "instructor_id"
  instructors ||--o{ training_sessions : "instructor_id"
  instructors ||--o{ users : "instructor_id"
  notifications ||--o{ notification_delivery_logs : "notification_id"
  organizations ||--o{ business_units : "organization_id"
  participants ||--o{ certificates : "participant_id"
  participants ||--o{ certification_applications : "participant_id"
  participants ||--o{ cpd_records : "participant_id"
  participants ||--o{ enrollments : "participant_id"
  participants ||--o{ learning_histories : "participant_id"
  participants ||--o{ notifications : "participant_id"
  participants ||--o{ participant_consents : "participant_id"
  participants ||--o{ participant_profiles : "participant_id"
  participants ||--o{ privacy_requests : "participant_id"
  participants ||--o{ service_tickets : "participant_id"
  participants ||--o{ users : "participant_id"
  permissions ||--o{ role_permissions : "permission_code"
  question_banks ||--o{ examinations : "bank_id"
  question_banks ||--o{ questions : "bank_id"
  roles ||--o{ role_permissions : "role_code"
  roles ||--o{ user_roles : "role_code"
  training_batches ||--o{ commercial_references : "batch_id"
  training_batches ||--o{ enrollments : "batch_id"
  training_batches ||--o{ examinations : "batch_id"
  training_batches ||--o{ training_evaluations : "batch_id"
  training_batches ||--o{ training_materials : "batch_id"
  training_batches ||--o{ training_sessions : "batch_id"
  training_categories ||--o{ training_programs : "category_id"
  training_programs ||--o{ assessment_templates : "program_id"
  training_programs ||--o{ program_competencies : "program_id"
  training_programs ||--o{ question_banks : "program_id"
  training_programs ||--o{ training_batches : "program_id"
  training_programs ||--o{ training_materials : "program_id"
  training_programs ||--o{ training_plans : "program_id"
  training_programs ||--o{ training_programs : "prerequisite_program_id"
  training_programs ||--o{ training_syllabuses : "program_id"
  training_sessions ||--o{ attendance_records : "session_id"
  training_sessions ||--o{ attendance_tokens : "session_id"
  training_venues ||--o{ training_batches : "venue_id"
  training_venues ||--o{ training_sessions : "venue_id"
  users ||--o{ auth_tokens : "user_id"
  users ||--o{ recovery_codes : "user_id"
  users ||--o{ sessions : "user_id"
  users ||--o{ training_batches : "coordinator_id"
  users ||--o{ user_roles : "user_id"
```

## Kamus data

### assessment_results

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| enrollment_id | uuid | Ya | Merujuk enrollments |
| kind | text | Ya |  |
| score | numeric(5, 2) | Ya |  |
| source | text | Ya |  |
| attempt_id | uuid | Tidak | Merujuk examination_attempts |
| notes | text | Tidak |  |
| graded_by | uuid | Tidak |  |
| updated_at | timestamp with time zone | Ya |  |

### assessment_templates

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| kind | text | Ya |  |
| program_id | uuid | Tidak | Merujuk training_programs |
| criteria | text | Tidak |  |
| max_score | integer | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### assessors

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| email | text | Tidak |  |
| phone | text | Tidak |  |
| competency_field | text | Ya |  |
| authority_reference | text | Tidak |  |
| license_no | text | Tidak |  |
| license_valid_until | date | Tidak |  |
| status | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### attendance_records

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| session_id | uuid | Ya | Merujuk training_sessions |
| enrollment_id | uuid | Ya | Merujuk enrollments |
| status | text | Ya |  |
| method | text | Ya |  |
| check_in_at | timestamp with time zone | Tidak |  |
| check_out_at | timestamp with time zone | Tidak |  |
| recorded_by | uuid | Tidak |  |
| updated_at | timestamp with time zone | Ya |  |

### attendance_tokens

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| session_id | uuid | Ya | Merujuk training_sessions |
| token_hash | text | Ya | Unik |
| purpose | text | Ya |  |
| expires_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### audit_logs

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| seq | bigint | Ya | Kunci utama |
| at | timestamp with time zone | Ya |  |
| actor_id | uuid | Tidak |  |
| actor_label | text | Ya |  |
| action | text | Ya |  |
| entity | text | Ya |  |
| entity_id | text | Tidak |  |
| detail | jsonb | Ya |  |
| prev_hash | text | Ya |  |
| hash | text | Ya |  |

### auth_tokens

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| user_id | uuid | Ya | Merujuk users |
| purpose | text | Ya |  |
| token_hash | text | Ya | Unik |
| expires_at | timestamp with time zone | Ya |  |
| used_at | timestamp with time zone | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### backup_records

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| kind | text | Ya |  |
| performed_on | date | Ya |  |
| location | text | Ya |  |
| sha256 | text | Tidak |  |
| result | text | Ya |  |
| duration_minutes | integer | Tidak |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### business_units

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| organization_id | uuid | Ya | Merujuk organizations |
| code | text | Ya | Unik |
| name | text | Ya |  |
| kind | text | Ya |  |
| city | text | Tidak |  |
| address | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### certificate_documents

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| certificate_id | uuid | Ya | Kunci utama. Merujuk certificates |
| content | bytea | Ya |  |
| sha256 | text | Ya |  |
| size | integer | Ya |  |
| created_at | timestamp with time zone | Ya |  |

### certificate_events

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| certificate_id | uuid | Ya | Merujuk certificates |
| event | text | Ya |  |
| from_status | text | Tidak |  |
| to_status | text | Tidak |  |
| reason | text | Tidak |  |
| actor_id | uuid | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### certificate_renewals

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| certificate_id | uuid | Ya | Merujuk certificates |
| application_id | uuid | Tidak | Merujuk certification_applications |
| requested_by | uuid | Tidak |  |
| statement | text | Ya |  |
| status | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |

### certificate_revocations

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| certificate_id | uuid | Ya | Unik. Merujuk certificates |
| reason | text | Ya |  |
| revoked_by | uuid | Ya |  |
| revoked_at | timestamp with time zone | Ya |  |

### certificate_sequences

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| prefix | text | Ya |  |
| year | integer | Ya |  |
| last_value | integer | Ya |  |

### certificate_template_versions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| template_id | uuid | Ya | Merujuk certificate_templates |
| version_no | integer | Ya |  |
| design | jsonb | Ya |  |
| published_at | timestamp with time zone | Tidak |  |
| published_by | uuid | Tidak |  |
| created_by | uuid | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### certificate_templates

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| certificate_type | text | Ya |  |
| active_version | integer | Tidak |  |
| status | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### certificate_verifications

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| certificate_id | uuid | Tidak | Merujuk certificates |
| channel | text | Ya |  |
| outcome | text | Ya |  |
| ip_hash | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### certificates

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| certificate_no | text | Ya | Unik |
| verification_token | text | Ya | Unik |
| application_id | uuid | Tidak | Unik. Merujuk certification_applications |
| import_job_id | uuid | Tidak | Merujuk import_jobs |
| participant_id | uuid | Ya | Merujuk participants |
| enrollment_id | uuid | Tidak | Merujuk enrollments |
| client_id | uuid | Tidak | Merujuk corporate_clients |
| scheme_id | uuid | Tidak | Merujuk certification_schemes |
| certificate_type | text | Ya |  |
| recipient_name | text | Ya |  |
| program_title | text | Ya |  |
| held_from | date | Tidak |  |
| held_until | date | Tidak |  |
| hours | numeric(6, 1) | Tidak |  |
| issuer_name | text | Ya |  |
| issued_at | timestamp with time zone | Ya |  |
| valid_until | date | Tidak |  |
| status | text | Ya |  |
| replaces_id | uuid | Tidak | Merujuk certificates |
| template_version_id | uuid | Tidak | Merujuk certificate_template_versions |
| document_sha256 | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |

### certification_applications

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| kind | text | Ya |  |
| enrollment_id | uuid | Tidak | Merujuk enrollments |
| participant_id | uuid | Ya | Merujuk participants |
| scheme_id | uuid | Ya | Merujuk certification_schemes |
| source_certificate_id | uuid | Tidak | Merujuk certificates |
| certificate_name | text | Ya |  |
| eligibility | jsonb | Ya |  |
| reason | text | Tidak |  |
| status | text | Ya |  |
| round | integer | Ya |  |
| maker_id | uuid | Ya |  |
| submitted_at | timestamp with time zone | Ya |  |
| checker_id | uuid | Tidak |  |
| checked_at | timestamp with time zone | Tidak |  |
| approver_id | uuid | Tidak |  |
| approved_at | timestamp with time zone | Tidak |  |
| rejection_reason | text | Tidak |  |
| updated_at | timestamp with time zone | Ya |  |

### certification_approvals

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| application_id | uuid | Ya | Merujuk certification_applications |
| round | integer | Ya |  |
| stage | text | Ya |  |
| decision | text | Ya |  |
| reason | text | Tidak |  |
| actor_id | uuid | Ya |  |
| created_at | timestamp with time zone | Ya |  |

### certification_schemes

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| certificate_type | text | Ya |  |
| number_code | text | Ya |  |
| validity_months | integer | Tidak |  |
| requirements | text | Tidak |  |
| renewal_terms | text | Tidak |  |
| renewal_cpd_points | integer | Ya |  |
| issuing_authority | text | Ya |  |
| partner_name | text | Tidak |  |
| authority_reference | text | Tidak |  |
| authority_valid_until | date | Tidak |  |
| template_id | uuid | Tidak | Merujuk certificate_templates |
| status | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### commercial_references

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| batch_id | uuid | Tidak | Merujuk training_batches |
| client_id | uuid | Tidak | Merujuk corporate_clients |
| quotation_ref | text | Tidak |  |
| purchase_order_ref | text | Tidak |  |
| invoice_ref | text | Tidak |  |
| transaction_ref | text | Tidak |  |
| amount | bigint | Ya |  |
| discount | bigint | Ya |  |
| invoice_status | text | Ya |  |
| payment_status | text | Ya |  |
| reconciled_at | date | Tidak |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### competencies

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| framework_id | uuid | Tidak | Merujuk competency_frameworks |
| code | text | Ya | Unik |
| name | text | Ya |  |
| level | text | Ya |  |
| description | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### competency_assessments

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| enrollment_id | uuid | Ya | Unik. Merujuk enrollments |
| assessor_user_id | uuid | Tidak |  |
| evidence | text | Ya |  |
| decision | text | Ya |  |
| notes | text | Tidak |  |
| appeal_status | text | Ya |  |
| appeal_reason | text | Tidak |  |
| decided_at | timestamp with time zone | Ya |  |

### competency_frameworks

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| description | text | Tidak |  |
| reference | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### corporate_clients

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| industry | text | Tidak |  |
| address | text | Tidak |  |
| city | text | Tidak |  |
| email | text | Tidak |  |
| phone | text | Tidak |  |
| contract_reference | text | Tidak |  |
| contract_start | date | Tidak |  |
| contract_end | date | Tidak |  |
| data_processing_basis | text | Tidak |  |
| rticore_reference | text | Tidak |  |
| status | text | Ya |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### corporate_contacts

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| client_id | uuid | Ya | Merujuk corporate_clients |
| name | text | Ya |  |
| position | text | Tidak |  |
| email | text | Tidak |  |
| phone | text | Tidak |  |
| is_primary | boolean | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### cpd_records

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| participant_id | uuid | Ya | Merujuk participants |
| activity | text | Ya |  |
| points | integer | Ya |  |
| earned_on | date | Ya |  |
| evidence | text | Tidak |  |
| status | text | Ya |  |
| enrollment_id | uuid | Tidak | Unik. Merujuk enrollments |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### eligibility_rules

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| scheme_id | uuid | Ya | Merujuk certification_schemes |
| rule_type | text | Ya |  |
| threshold | numeric(6, 2) | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### enrollment_approvals

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| enrollment_id | uuid | Ya | Merujuk enrollments |
| from_status | text | Ya |  |
| to_status | text | Ya |  |
| reason | text | Tidak |  |
| decided_by | uuid | Tidak |  |
| decided_at | timestamp with time zone | Ya |  |

### enrollments

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| registration_no | text | Ya | Unik |
| batch_id | uuid | Ya | Merujuk training_batches |
| participant_id | uuid | Ya | Merujuk participants |
| client_id | uuid | Tidak | Merujuk corporate_clients |
| channel | text | Ya |  |
| status | text | Ya |  |
| replaced_by_id | uuid | Tidak |  |
| payment_status | text | Ya |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### examination_attempts

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| examination_id | uuid | Ya | Merujuk examinations |
| enrollment_id | uuid | Ya | Merujuk enrollments |
| attempt_no | integer | Ya |  |
| question_set | jsonb | Ya |  |
| answers | jsonb | Ya |  |
| started_at | timestamp with time zone | Ya |  |
| expires_at | timestamp with time zone | Ya |  |
| submitted_at | timestamp with time zone | Tidak |  |
| score | numeric(5, 2) | Tidak |  |
| status | text | Ya |  |

### examinations

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| batch_id | uuid | Ya | Merujuk training_batches |
| bank_id | uuid | Ya | Merujuk question_banks |
| title | text | Ya |  |
| kind | text | Ya |  |
| opens_at | timestamp with time zone | Ya |  |
| closes_at | timestamp with time zone | Ya |  |
| duration_minutes | integer | Ya |  |
| question_count | integer | Ya |  |
| passing_grade | integer | Ya |  |
| max_attempts | integer | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### files

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| name | text | Ya |  |
| mime | text | Ya |  |
| size | integer | Ya |  |
| sha256 | text | Ya |  |
| content | bytea | Ya |  |
| created_by | uuid | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### import_jobs

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| kind | text | Ya |  |
| file_name | text | Ya |  |
| file_sha256 | text | Ya |  |
| mapping | jsonb | Ya |  |
| rows | jsonb | Ya |  |
| total_rows | integer | Ya |  |
| error_rows | integer | Ya |  |
| duplicate_rows | integer | Ya |  |
| imported_rows | integer | Ya |  |
| status | text | Ya |  |
| maker_id | uuid | Ya |  |
| approver_id | uuid | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| finished_at | timestamp with time zone | Tidak |  |

### instructor_availability

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| instructor_id | uuid | Ya | Merujuk instructors |
| starts_on | date | Ya |  |
| ends_on | date | Ya |  |
| availability | text | Ya |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### instructor_competencies

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| instructor_id | uuid | Ya | Merujuk instructors |
| competency_id | uuid | Ya | Merujuk competencies |
| level | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### instructors

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| email | text | Tidak |  |
| phone | text | Tidak |  |
| kind | text | Ya |  |
| expertise | text | Tidak |  |
| biography | text | Tidak |  |
| certifications | text | Tidak |  |
| honorarium_per_day | bigint | Tidak |  |
| status | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### integration_configs

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| direction | text | Ya |  |
| base_url | text | Tidak |  |
| source_of_truth | text | Tidak |  |
| enabled | boolean | Ya |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### integration_events

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| integration | text | Ya |  |
| operation | text | Ya |  |
| idempotency_key | text | Ya |  |
| request_hash | text | Ya |  |
| outcome | text | Ya |  |
| response | jsonb | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### jobs

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| type | text | Ya |  |
| payload | jsonb | Ya |  |
| idempotency_key | text | Ya | Unik |
| status | text | Ya |  |
| attempts | integer | Ya |  |
| max_attempts | integer | Ya |  |
| run_at | timestamp with time zone | Ya |  |
| last_error | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| finished_at | timestamp with time zone | Tidak |  |

### learning_histories

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| participant_id | uuid | Ya | Merujuk participants |
| enrollment_id | uuid | Tidak | Unik. Merujuk enrollments |
| program_title | text | Ya |  |
| provider | text | Ya |  |
| completed_on | date | Ya |  |
| hours | numeric(6, 1) | Ya |  |
| attendance_rate | numeric(5, 2) | Tidak |  |
| final_score | numeric(5, 2) | Tidak |  |
| outcome | text | Ya |  |
| source | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |

### master_references

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| kind | text | Ya |  |
| code | text | Ya |  |
| name | text | Ya |  |
| description | text | Tidak |  |
| sort_order | integer | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### notification_delivery_logs

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| notification_id | uuid | Ya | Merujuk notifications |
| attempt | integer | Ya |  |
| outcome | text | Ya |  |
| detail | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### notification_templates

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| subject | text | Ya |  |
| body | text | Ya |  |
| active | boolean | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### notifications

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| template_code | text | Ya |  |
| recipient_email | text | Ya |  |
| participant_id | uuid | Tidak | Merujuk participants |
| subject | text | Ya |  |
| body | text | Ya |  |
| attachment_certificate_id | uuid | Tidak | Merujuk certificates |
| idempotency_key | text | Ya | Unik |
| status | text | Ya |  |
| sent_at | timestamp with time zone | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### organizations

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| legal_name | text | Ya |  |
| address | text | Tidak |  |
| city | text | Tidak |  |
| email | text | Tidak |  |
| phone | text | Tidak |  |
| website | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### participant_consents

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| participant_id | uuid | Ya | Merujuk participants |
| purpose | text | Ya |  |
| policy_version | text | Ya |  |
| granted | boolean | Ya |  |
| channel | text | Ya |  |
| recorded_at | timestamp with time zone | Ya |  |
| recorded_by | uuid | Tidak |  |

### participant_profiles

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| participant_id | uuid | Ya | Kunci utama. Merujuk participants |
| professional_summary | text | Tidak |  |
| education | text | Tidak |  |
| linkedin_url | text | Tidak |  |
| communication_preference | text | Ya |  |
| language | text | Ya |  |
| updated_at | timestamp with time zone | Ya |  |

### participants

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| participant_no | text | Ya | Unik |
| full_name | text | Ya |  |
| email | text | Ya |  |
| phone | text | Tidak |  |
| institution | text | Tidak |  |
| position | text | Tidak |  |
| client_id | uuid | Tidak | Merujuk corporate_clients |
| status | text | Ya |  |
| source | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### permissions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| code | text | Ya | Kunci utama |
| description | text | Ya |  |

### privacy_requests

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| participant_id | uuid | Ya | Merujuk participants |
| kind | text | Ya |  |
| description | text | Tidak |  |
| status | text | Ya |  |
| due_on | date | Tidak |  |
| resolution | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### program_competencies

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| program_id | uuid | Ya | Merujuk training_programs |
| competency_id | uuid | Ya | Merujuk competencies |
| level | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### question_banks

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| program_id | uuid | Tidak | Merujuk training_programs |
| competency_id | uuid | Tidak | Merujuk competencies |
| description | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### questions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| bank_id | uuid | Ya | Merujuk question_banks |
| kind | text | Ya |  |
| difficulty | text | Ya |  |
| prompt | text | Ya |  |
| options | text | Tidak |  |
| answer_key | text | Tidak |  |
| points | integer | Ya |  |
| revision | integer | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### rate_limits

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| bucket | text | Ya | Kunci utama |
| window_start | timestamp with time zone | Ya |  |
| hits | integer | Ya |  |

### recovery_codes

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| user_id | uuid | Ya | Merujuk users |
| code_hash | text | Ya |  |
| used_at | timestamp with time zone | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### release_gates

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| priority | text | Ya |  |
| status | text | Ya |  |
| owner | text | Tidak |  |
| evidence | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### role_permissions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| role_code | text | Ya | Merujuk roles |
| permission_code | text | Ya | Merujuk permissions |

### roles

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| code | text | Ya | Kunci utama |
| name | text | Ya |  |
| description | text | Ya |  |
| scope | text | Ya |  |

### security_events

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| kind | text | Ya |  |
| severity | text | Ya |  |
| user_id | uuid | Tidak |  |
| ip_hash | text | Tidak |  |
| detail | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |

### service_tickets

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| ticket_no | text | Ya | Unik |
| kind | text | Ya |  |
| subject | text | Ya |  |
| description | text | Ya |  |
| participant_id | uuid | Tidak | Merujuk participants |
| client_id | uuid | Tidak | Merujuk corporate_clients |
| certificate_id | uuid | Tidak | Merujuk certificates |
| priority | text | Ya |  |
| status | text | Ya |  |
| due_at | timestamp with time zone | Tidak |  |
| resolution | text | Tidak |  |
| satisfaction | integer | Tidak |  |
| assigned_to | uuid | Tidak |  |
| resolved_at | timestamp with time zone | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### sessions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| token_hash | text | Ya | Unik |
| user_id | uuid | Ya | Merujuk users |
| stage | text | Ya |  |
| user_agent | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| last_seen_at | timestamp with time zone | Ya |  |
| expires_at | timestamp with time zone | Ya |  |
| revoked_at | timestamp with time zone | Tidak |  |

### system_settings

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| key | text | Ya | Kunci utama |
| value | jsonb | Ya |  |
| description | text | Tidak |  |
| updated_at | timestamp with time zone | Ya |  |
| updated_by | uuid | Tidak |  |

### training_batches

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| batch_no | text | Ya | Unik |
| program_id | uuid | Ya | Merujuk training_programs |
| title | text | Tidak |  |
| training_type | text | Ya |  |
| method | text | Ya |  |
| client_id | uuid | Tidak | Merujuk corporate_clients |
| venue_id | uuid | Tidak | Merujuk training_venues |
| instructor_id | uuid | Tidak | Merujuk instructors |
| assessor_id | uuid | Tidak | Merujuk assessors |
| coordinator_id | uuid | Tidak | Merujuk users |
| starts_on | date | Ya |  |
| ends_on | date | Ya |  |
| capacity | integer | Ya |  |
| registration_open | boolean | Ya |  |
| status | text | Ya |  |
| preparation | jsonb | Ya |  |
| minutes | text | Tidak |  |
| closed_at | timestamp with time zone | Tidak |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### training_categories

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| description | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### training_evaluations

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| enrollment_id | uuid | Ya | Unik. Merujuk enrollments |
| batch_id | uuid | Ya | Merujuk training_batches |
| program_score | integer | Ya |  |
| instructor_score | integer | Ya |  |
| facility_score | integer | Ya |  |
| material_score | integer | Ya |  |
| overall_score | integer | Ya |  |
| nps | integer | Ya |  |
| feedback | text | Tidak |  |
| recommendation | text | Tidak |  |
| submitted_at | timestamp with time zone | Ya |  |

### training_materials

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| program_id | uuid | Ya | Merujuk training_programs |
| batch_id | uuid | Tidak | Merujuk training_batches |
| title | text | Ya |  |
| kind | text | Ya |  |
| revision | integer | Ya |  |
| file_id | uuid | Tidak | Merujuk files |
| url | text | Tidak |  |
| available_from | timestamp with time zone | Tidak |  |
| available_until | timestamp with time zone | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### training_plans

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| year | integer | Ya |  |
| month | integer | Ya |  |
| program_id | uuid | Ya | Merujuk training_programs |
| target_classes | integer | Ya |  |
| target_participants | integer | Ya |  |
| target_revenue | bigint | Tidak |  |
| instructor_needs | text | Tidak |  |
| notes | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### training_programs

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| title | text | Ya |  |
| title_en | text | Tidak |  |
| category_id | uuid | Tidak | Merujuk training_categories |
| scheme_id | uuid | Tidak | Merujuk certification_schemes |
| description | text | Tidak |  |
| objectives | text | Tidak |  |
| audience | text | Tidak |  |
| prerequisites | text | Tidak |  |
| prerequisite_program_id | uuid | Tidak | Merujuk training_programs |
| duration_hours | numeric(6, 1) | Ya |  |
| method | text | Ya |  |
| program_type | text | Ya |  |
| price | bigint | Tidak |  |
| cpd_points | integer | Ya |  |
| status | text | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### training_sessions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| batch_id | uuid | Ya | Merujuk training_batches |
| sequence | integer | Ya |  |
| topic | text | Ya |  |
| starts_at | timestamp with time zone | Ya |  |
| ends_at | timestamp with time zone | Ya |  |
| instructor_id | uuid | Tidak | Merujuk instructors |
| venue_id | uuid | Tidak | Merujuk training_venues |
| attendance_validated_at | timestamp with time zone | Tidak |  |
| attendance_validated_by | uuid | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### training_syllabuses

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| program_id | uuid | Ya | Merujuk training_programs |
| sequence | integer | Ya |  |
| topic | text | Ya |  |
| description | text | Tidak |  |
| hours | numeric(5, 1) | Ya |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### training_venues

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| name | text | Ya |  |
| kind | text | Ya |  |
| address | text | Tidak |  |
| city | text | Tidak |  |
| capacity | integer | Tidak |  |
| equipment | text | Tidak |  |
| meeting_url | text | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### uat_test_cases

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| code | text | Ya | Unik |
| module | text | Ya |  |
| scenario | text | Ya |  |
| expected | text | Ya |  |
| result | text | Ya |  |
| evidence | text | Tidak |  |
| executed_on | date | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |

### user_roles

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| user_id | uuid | Ya | Merujuk users |
| role_code | text | Ya | Merujuk roles |
| assigned_by | uuid | Tidak |  |
| assigned_at | timestamp with time zone | Ya |  |

### users

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| id | uuid | Ya | Kunci utama |
| email | text | Ya |  |
| name | text | Ya |  |
| password_hash | text | Tidak |  |
| status | text | Ya |  |
| email_verified_at | timestamp with time zone | Tidak |  |
| participant_id | uuid | Tidak | Merujuk participants |
| client_id | uuid | Tidak | Merujuk corporate_clients |
| instructor_id | uuid | Tidak | Merujuk instructors |
| assessor_id | uuid | Tidak | Merujuk assessors |
| totp_secret | text | Tidak |  |
| mfa_enabled_at | timestamp with time zone | Tidak |  |
| totp_last_step | bigint | Tidak |  |
| failed_logins | integer | Ya |  |
| locked_until | timestamp with time zone | Tidak |  |
| last_login_at | timestamp with time zone | Tidak |  |
| created_at | timestamp with time zone | Ya |  |
| updated_at | timestamp with time zone | Ya |  |
| created_by | uuid | Tidak |  |
| version | integer | Ya |  |
| deleted_at | timestamp with time zone | Tidak |  |
