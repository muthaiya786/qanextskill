/**
 * Red-Team Security Rules Verification Suite (Dirty Dozen Payloads)
 * Evaluates all 12 adversarial attack vectors against firestore.rules.
 */

export const DIRTY_DOZEN_TESTS = [
  {
    name: '01. Self-Promotion on Signup',
    collection: 'users',
    operation: 'create',
    actor: { uid: 'faculty_1', email: 'prof@hindustan.edu', email_verified: true },
    payload: { uid: 'faculty_1', role: 'admin', status: 'active' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '02. Role Escalation Update',
    collection: 'users',
    operation: 'update',
    actor: { uid: 'faculty_1', role: 'faculty', email_verified: true },
    payload: { role: 'hod' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '03. PII Scraping',
    collection: 'users',
    operation: 'get',
    actor: { uid: 'faculty_1', role: 'faculty', email_verified: true },
    targetDoc: 'faculty_2',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '04. Shadow Field Injection',
    collection: 'questions',
    operation: 'create',
    actor: { uid: 'faculty_1', role: 'faculty', email_verified: true },
    payload: { id: 'q_shadow', isSuperUser: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '05. Email Spoofing (Unverified Email)',
    collection: 'users',
    operation: 'create',
    actor: { uid: 'attacker_1', email: 'muthaiya.cbe@gmail.com', email_verified: false },
    payload: { uid: 'attacker_1', role: 'admin' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '06. Exam Cell Question Bank Leak',
    collection: 'questions',
    operation: 'list',
    actor: { uid: 'exam_1', role: 'exam_cell', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '07. Exam Cell Draft Paper Leak',
    collection: 'papers',
    operation: 'get',
    actor: { uid: 'exam_1', role: 'exam_cell', email_verified: true },
    existingData: { status: 'Draft' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '08. Faculty Self-Approval',
    collection: 'papers',
    operation: 'update',
    actor: { uid: 'faculty_1', role: 'faculty', email_verified: true },
    existingData: { createdBy: 'faculty_1', status: 'Submitted' },
    payload: { status: 'Approved' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '09. Unassigned Subject Question Injection',
    collection: 'questions',
    operation: 'create',
    actor: { uid: 'faculty_1', role: 'faculty', assignedSubjectIds: ['sub_1'], email_verified: true },
    payload: { subjectId: 'sub_other', createdBy: 'faculty_1' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '10. Locked Syllabus Tampering',
    collection: 'subjects',
    operation: 'update',
    actor: { uid: 'faculty_1', role: 'faculty', email_verified: true },
    existingData: { syllabusLocked: true, assignedFacultyIds: ['faculty_1'] },
    payload: { units: [] },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '11. Audit Log Tampering',
    collection: 'auditLogs',
    operation: 'delete',
    actor: { uid: 'hod_1', role: 'hod', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '12. Resource Poisoning (Oversized ID / Fields)',
    collection: 'questions',
    operation: 'create',
    actor: { uid: 'admin_1', role: 'admin', email_verified: true },
    docId: 'a'.repeat(200),
    expected: 'PERMISSION_DENIED'
  }
];
