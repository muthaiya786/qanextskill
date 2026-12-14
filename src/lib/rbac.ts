import type {
  ModuleKey,
  PermissionMatrix,
  Subject,
  SubjectType,
  UserProfile,
  UserRole,
} from '../types/qapgs';

export interface RoleDefinition {
  role: UserRole;
  label: string;
  shortLabel: string;
  summary: string;
  permissions: string[];
  restrictions: string[];
}

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  admin: {
    role: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    summary: 'Full multi-department setup, role permissions matrix, subject codes, logs, and approvals.',
    permissions: [
      'Manage departments, subject codes (YY+DEPT+TYPE+SEM+NN), and syllabus codes',
      'Edit the Role & Permission matrix across all modules',
      'Lock/unlock syllabi and approve/reject questions and papers',
      'View all departments, reports, duplicate audits, and activity logs',
    ],
    restrictions: ['Audit trail records remain append-only'],
  },
  hod: {
    role: 'hod',
    label: 'HOD / Reviewer',
    shortLabel: 'HOD',
    summary: 'Department-scoped oversight: lock syllabi, approve questions and papers, and run department reports.',
    permissions: [
      'View own department subjects plus shared Common Language (LN) subjects',
      'Approve or reject submitted questions and question papers with remarks',
      'Lock/unlock syllabus units and CO mappings for department subjects',
      'View department coverage reports and cross-department duplicate checks',
    ],
    restrictions: ['Cannot access private subjects from other departments or Academic Setup'],
  },
  faculty: {
    role: 'faculty',
    label: 'Faculty',
    shortLabel: 'Faculty',
    summary: 'Author unique questions with answer keys, manage patterns, and generate papers for assigned subjects.',
    permissions: [
      'Edit unlocked syllabus units & COs for assigned subjects',
      'Author, AI-draft, and bulk-import unique questions + marking schemes',
      'Edit per-subject paper patterns and generate confidential QR paper variants',
      'View paper history and revise rejected items',
    ],
    restrictions: [
      'Scoped to assigned subjects in own department (+ shared LN)',
      'Cannot self-approve own questions or papers',
    ],
  },
  exam_cell: {
    role: 'exam_cell',
    label: 'Exam Cell',
    shortLabel: 'Exam Cell',
    summary: 'Confidential print desk: view approved papers only, export PDF/DOCX, and mark issued.',
    permissions: [
      'View Approved, Finalized, and Printed papers only',
      'Download watermarked Question Papers, Answer Keys, and Examiner Packs',
      'Mark papers as Printed / Issued with download audit tracking',
    ],
    restrictions: [
      'No access to Draft/Submitted papers, Question Bank, Syllabus, or Setup',
    ],
  },
};

export const MODULE_ORDER: ModuleKey[] = [
  'dashboard',
  'academic_setup',
  'syllabus',
  'question_bank',
  'paper_patterns',
  'generate_paper',
  'review_approval',
  'paper_history',
  'reports',
  'roles_permissions',
];

export const MODULE_META: Record<
  ModuleKey,
  { label: string; description: string }
> = {
  dashboard: {
    label: 'Dashboard',
    description: 'Overview metrics, pending actions, and notifications',
  },
  academic_setup: {
    label: 'Academic setup',
    description: 'Manage departments, subject codes, and syllabus codes',
  },
  syllabus: {
    label: 'Syllabus & COs',
    description: 'Units, topics, Course Outcomes (CO1–CO5), and lock control',
  },
  question_bank: {
    label: 'Question bank',
    description: 'Questions, model answers, AI drafting, and HOD approval',
  },
  paper_patterns: {
    label: 'Paper patterns',
    description: 'Per-subject mark blueprints validated to max marks',
  },
  generate_paper: {
    label: 'Generate paper',
    description: 'Automatic, semi-automatic, manual composition with QR & blind codes',
  },
  review_approval: {
    label: 'Review & approval',
    description: 'HOD scrutiny workflow, remarks, and version locking',
  },
  paper_history: {
    label: 'Paper history',
    description: 'Repository, PDF/DOCX export, watermark, and print tracking',
  },
  reports: {
    label: 'Reports',
    description: 'Bloom’s/CO coverage, usage stats, and duplicate audit',
  },
  roles_permissions: {
    label: 'Settings',
    description: 'General settings, role permissions, staff access, and audit logs',
  },
};

export const DEFAULT_PERMISSION_MATRIX: PermissionMatrix = {
  dashboard: { admin: true, hod: true, faculty: true, exam_cell: true },
  academic_setup: { admin: true, hod: false, faculty: false, exam_cell: false },
  syllabus: { admin: true, hod: true, faculty: true, exam_cell: false },
  question_bank: { admin: true, hod: true, faculty: true, exam_cell: false },
  paper_patterns: { admin: true, hod: true, faculty: true, exam_cell: false },
  generate_paper: { admin: true, hod: true, faculty: true, exam_cell: false },
  review_approval: { admin: true, hod: true, faculty: false, exam_cell: false },
  paper_history: { admin: true, hod: true, faculty: true, exam_cell: true },
  reports: { admin: true, hod: true, faculty: false, exam_cell: false },
  roles_permissions: { admin: true, hod: false, faculty: false, exam_cell: false },
};

export function hasModulePermission(
  matrix: PermissionMatrix,
  role: UserRole,
  module: ModuleKey
): boolean {
  if (role === 'admin' && module === 'roles_permissions') return true;
  return Boolean(matrix[module]?.[role]);
}

export function getAllowedModules(
  matrix: PermissionMatrix,
  role: UserRole
): ModuleKey[] {
  return MODULE_ORDER.filter((m) => hasModulePermission(matrix, role, m));
}

export function isSubjectVisibleToUser(
  subject: Subject,
  role: UserRole,
  deptCode: string,
  userUid: string
): boolean {
  if (role === 'admin') return true;
  if (role === 'exam_cell') return false;
  if (subject.deptCode === 'LN' || subject.isCommonLanguage) {
    return role === 'hod' || subject.assignedFacultyIds.includes(userUid) || subject.deptCode === deptCode;
  }
  if (subject.deptCode !== deptCode) return false;
  if (role === 'hod') return true;
  return subject.assignedFacultyIds.includes(userUid);
}

export function validateSubjectCode(
  code: string,
  deptCode: string,
  subjectType: SubjectType,
  semester: number
): string | null {
  const clean = code.trim().toUpperCase();
  const typeCharMap: Record<SubjectType, string> = {
    Core: 'C',
    Elective: 'E',
    Practical: 'P',
    Language: 'A',
  };
  const expectedTypeChar = typeCharMap[subjectType];
  const pattern = /^(\d{2})([A-Z]{2})([CEPA])(\d)(\d{2})$/;
  const match = clean.match(pattern);
  if (!match) {
    return `Code "${clean}" must follow YY + DEPT(2 letters) + TYPE(C/E/P/A) + SEM(1 digit) + SERIAL(2 digits), e.g. 24${deptCode}${expectedTypeChar}${semester}01.`;
  }
  const [, , codeDept, codeType, codeSem] = match;
  if (codeDept !== deptCode.toUpperCase()) {
    return `Department code "${codeDept}" inside the subject code must match the selected department "${deptCode.toUpperCase()}".`;
  }
  if (codeType !== expectedTypeChar) {
    return `Type letter "${codeType}" must be "${expectedTypeChar}" for ${subjectType} subjects.`;
  }
  if (Number(codeSem) !== semester) {
    return `Semester digit "${codeSem}" inside the code must match Semester ${semester}.`;
  }
  return null;
}

export function buildSyllabusCode(subjectCode: string, regulation: string): string {
  const regDigits = regulation.replace(/[^0-9]/g, '') || '24';
  const shortReg = regDigits.length >= 4 ? regDigits.slice(-2) : regDigits;
  return `SYL-${subjectCode.trim().toUpperCase()}-R${shortReg}`;
}

export function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeTextSimilarity(a: string, b: string): number {
  const na = normalizeQuestionText(a);
  const nb = normalizeQuestionText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const setA = new Set(na.split(' ').filter((w) => w.length > 2));
  const setB = new Set(nb.split(' ').filter((w) => w.length > 2));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  return intersection / Math.max(setA.size, setB.size);
}

export function canUserAccessProfile(_user: UserProfile | null): boolean {
  return Boolean(_user && _user.status === 'active');
}
