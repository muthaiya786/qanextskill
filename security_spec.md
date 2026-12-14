# QAPGS Security Specification & Red-Team TDD

## 1. Data Invariants
1. **Identity Integrity**: Every created `users/{uid}` profile must match `request.auth.uid`, have `email_verified == true`, and non-admin emails cannot self-assign `admin`, `hod`, or `exam_cell` roles on registration.
2. **Confidentiality of Unreleased Materials**: `exam_cell` users can never read `/subjects`, `/questions`, `/blueprints`, or unapproved `/papers` (`Draft`, `Submitted`, `Under Review`, `Rejected`).
3. **Subject Scoping for Faculty**: Faculty can only read or author questions and papers for subjects where their UID is in `assignedSubjectIds`.
4. **Approval Workflow Integrity**: Faculty cannot transition a question or paper directly to `Approved`, `Finalized`, or `Printed`. Only `hod` or `admin` can approve/reject.
5. **Terminal & Syllabus Lock**: Once `syllabusLocked == true` on a subject, faculty cannot edit its units or COs. Once a paper reaches `Printed`, non-admins cannot alter its sections or questions.
6. **Immutable Audit Trail**: `/auditLogs` is strictly append-only (`update` and `delete` always denied).
7. **Temporal Integrity**: `createdAt`, `updatedAt`, and `timestamp` must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Promotion on Signup**: Non-admin user tries `setDoc(/users/{uid}, { role: 'admin' })`. -> **DENIED**.
2. **Role Escalation Update**: Faculty tries `updateDoc(/users/{uid}, { role: 'hod' })`. -> **DENIED**.
3. **PII Scraping**: Faculty tries `getDoc(/users/{otherUid})` or `list(/users)`. -> **DENIED**.
4. **Shadow Field Injection**: User includes `isSuperUser: true` on `/questions/{id}`. -> **DENIED**.
5. **Email Spoofing**: Token with `email: 'muthaiya.cbe@gmail.com'` and `email_verified: false`. -> **DENIED**.
6. **Exam Cell Question Bank Leak**: `exam_cell` tries `list(/questions)` or `getDoc(/questions/q1)`. -> **DENIED**.
7. **Exam Cell Draft Paper Leak**: `exam_cell` tries `getDoc(/papers/draft1)` where `status: 'Draft'`. -> **DENIED**.
8. **Faculty Self-Approval**: Faculty tries `updateDoc(/papers/p1, { status: 'Approved' })`. -> **DENIED**.
9. **Unassigned Subject Question Injection**: Faculty creates a question for a subject they are not assigned to. -> **DENIED**.
10. **Locked Syllabus Tampering**: Faculty updates `units` on a subject where `syllabusLocked == true`. -> **DENIED**.
11. **Audit Log Tampering**: User or HOD tries `updateDoc` or `deleteDoc` on `/auditLogs/log1`. -> **DENIED**.
12. **Resource Poisoning / Oversized ID**: User writes to `/questions/` + 200-char ID or 10KB `subjectCode`. -> **DENIED**.
