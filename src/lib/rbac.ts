import type { UserRole, WorkspaceTab } from '../types/qapgs';

export interface RoleDefinition {
  role: UserRole;
  label: string;
  shortLabel: string;
  summary: string;
  permissions: string[];
  restrictions: string[];
  allowedTabs: WorkspaceTab[];
}

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  admin: {
    role: 'admin',
    label: 'Department Admin',
    shortLabel: 'Admin',
    summary: 'Full academic configuration, staff role governance, subject assignments, and system oversight.',
    permissions: [
      'Manage staff accounts, roles, and subject assignments',
      'Create, edit, and lock/unlock UG & PG subjects and syllabi',
      'Full access to Question Bank, Blueprints, and Paper Generation',
      'Approve, reject, finalize, and override paper states',
      'View complete audit logs and department analytics',
    ],
    restrictions: ['Cannot modify immutable audit trail timestamps'],
    allowedTabs: [
      'overview',
      'department',
      'question_bank',
      'paper_generator',
      'reviews_papers',
      'analytics_admin',
    ],
  },
  hod: {
    role: 'hod',
    label: 'HOD / Scrutiny Reviewer',
    shortLabel: 'HOD',
    summary: 'Academic quality assurance, syllabus locking, question moderation, and final paper approval.',
    permissions: [
      'Review, edit, approve, or reject submitted questions with remarks',
      'Review, edit, approve, or reject generated question papers',
      'Lock approved syllabi and manage subject allocations',
      'View CO, Bloom’s, and faculty contribution analytics',
      'Generate and export approved examiner packs',
    ],
    restrictions: ['Cannot promote or delete Admin user accounts'],
    allowedTabs: [
      'overview',
      'department',
      'question_bank',
      'paper_generator',
      'reviews_papers',
      'analytics_admin',
    ],
  },
  faculty: {
    role: 'faculty',
    label: 'Course Faculty',
    shortLabel: 'Faculty',
    summary: 'Author subject-wise questions with answer keys, use AI drafting, and generate papers for assigned courses.',
    permissions: [
      'Edit syllabus units & COs for assigned subjects (until locked)',
      'Create, AI-generate, import, and submit questions + marking schemes',
      'Create exam blueprints and generate Set A / B / C papers',
      'Submit papers for HOD review and revise rejected drafts',
      'View usage history and CO coverage for assigned subjects',
    ],
    restrictions: [
      'Restricted strictly to assigned subjects',
      'Cannot self-approve own questions or papers',
    ],
    allowedTabs: [
      'overview',
      'department',
      'question_bank',
      'paper_generator',
      'reviews_papers',
      'analytics_admin',
    ],
  },
  exam_cell: {
    role: 'exam_cell',
    label: 'Examination Cell',
    shortLabel: 'Exam Cell',
    summary: 'Confidential print-ready access strictly for approved and finalized question papers.',
    permissions: [
      'View Approved, Finalized, and Printed question papers only',
      'Download secured PDF and DOCX Question Papers & Answer Keys',
      'Mark papers as Printed / Issued with timestamped audit tracking',
    ],
    restrictions: [
      'Zero access to Draft/Unapproved papers',
      'Zero access to raw Question Bank, Blueprints, or Syllabus drafts',
    ],
    allowedTabs: ['overview', 'reviews_papers'],
  },
};

export const TAB_LABELS: Record<WorkspaceTab, string> = {
  overview: 'Overview',
  department: 'Subjects & Syllabus',
  question_bank: 'Question Bank & Keys',
  paper_generator: 'Blueprint & Generator',
  reviews_papers: 'Approvals & Papers',
  analytics_admin: 'Analytics & Staff',
};

export function canAccessTab(role: UserRole, tab: WorkspaceTab): boolean {
  return ROLE_DEFINITIONS[role].allowedTabs.includes(tab);
}
