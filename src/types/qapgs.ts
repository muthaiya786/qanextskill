export type UserRole = 'admin' | 'hod' | 'faculty' | 'exam_cell';
export type UserStatus = 'active' | 'inactive';

export type DeptCode = 'IT' | 'CS' | 'CM' | 'MA' | 'LN' | string;

export type ProgrammeType = 'UG' | 'PG';
export type SubjectType = 'Core' | 'Elective' | 'Language' | 'Practical';

export type QuestionType =
  | 'MCQ'
  | 'FillBlanks'
  | 'TrueFalse'
  | 'MatchFollowing'
  | 'ShortAnswer'
  | 'Paragraph'
  | 'Essay'
  | 'DiagramBased'
  | 'ProofDerivation'
  | 'Comprehension'
  | 'CaseStudy'
  | 'Problem';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type BloomLevel =
  | 'Remember'
  | 'Understand'
  | 'Apply'
  | 'Analyze'
  | 'Evaluate'
  | 'Create';

export type CoCode = 'CO1' | 'CO2' | 'CO3' | 'CO4' | 'CO5';

export type QuestionStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected';
export type PaperStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Finalized'
  | 'Printed';

export type ExamType =
  | 'Internal I'
  | 'Internal II'
  | 'Model Exam'
  | 'Semester Exam';

export type ChoiceMode = 'Answer All' | 'Either / Or' | 'Any N of M';
export type GenerationMode = 'Automatic' | 'Semi-Automatic' | 'Manual';

export type ModuleKey =
  | 'dashboard'
  | 'academic_setup'
  | 'syllabus'
  | 'question_bank'
  | 'paper_patterns'
  | 'generate_paper'
  | 'review_approval'
  | 'paper_history'
  | 'reports'
  | 'roles_permissions';

export type PermissionMatrix = Record<ModuleKey, Record<UserRole, boolean>>;

export interface Department {
  code: string;
  name: string;
  isCommonLanguage?: boolean;
  status: 'active' | 'inactive';
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  departmentCode: string;
  department: string;
  designation?: string;
  assignedSubjectIds: string[];
  status: UserStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourseOutcome {
  code: CoCode;
  description: string;
}

export interface SyllabusUnit {
  unitNo: number;
  title: string;
  topics: string;
  mappedCos: CoCode[];
}

export interface Subject {
  id: string;
  deptCode: string;
  code: string;
  syllabusCode: string;
  name: string;
  programme: ProgrammeType;
  degree: string;
  semester: number;
  regulation: string;
  credits: number;
  subjectType: SubjectType;
  isCommonLanguage?: boolean;
  academicYear: string;
  assignedFacultyIds: string[];
  syllabusLocked: boolean;
  courseOutcomes: CourseOutcome[];
  units: SyllabusUnit[];
  minQuestionThreshold: number;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarkSplitItem {
  point: string;
  marks: number;
}

export interface Question {
  id: string;
  deptCode: string;
  subjectId: string;
  subjectCode: string;
  unitNo: number;
  topic: string;
  questionType: QuestionType;
  questionText: string;
  normalizedText?: string;
  mcqOptions?: string[];
  correctOption?: string;
  marks: number;
  difficulty: DifficultyLevel;
  bloomLevel: BloomLevel;
  coCode: CoCode;
  eitherOrPairCode?: string;
  modelAnswer: string;
  markSplit: MarkSplitItem[];
  alternativeAnswers?: string;
  reference?: string;
  equationLatex?: string;
  diagramNote?: string;
  diagramImage?: string;
  status: QuestionStatus;
  reviewRemarks?: string;
  usageCount: number;
  lastUsedAt?: unknown;
  createdBy: string;
  createdByName: string;
  reviewedBy?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlueprintSectionRule {
  part: string;
  label: string;
  questionType: QuestionType;
  questionsToSet: number;
  questionsToAnswer: number;
  marksEach: number;
  choiceMode: ChoiceMode;
}

export interface Blueprint {
  id: string;
  name: string;
  deptCode: string;
  programme: ProgrammeType;
  subjectId: string;
  subjectCode: string;
  subjectType: SubjectType;
  examType: ExamType;
  maxMarks: number;
  duration: string;
  sections: BlueprintSectionRule[];
  difficultyMix: {
    easy: number;
    medium: number;
    hard: number;
  };
  unitDistribution?: Array<{ unitNo: number; targetMarks: number }>;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaperQuestionSnapshot {
  questionId: string;
  questionNo: string;
  subLabel?: string;
  isOrAlternative?: boolean;
  unitNo: number;
  topic: string;
  questionType: QuestionType;
  questionText: string;
  mcqOptions?: string[];
  correctOption?: string;
  marks: number;
  difficulty: DifficultyLevel;
  bloomLevel: BloomLevel;
  coCode: CoCode;
  modelAnswer: string;
  markSplit: MarkSplitItem[];
  alternativeAnswers?: string;
  reference?: string;
  equationLatex?: string;
  diagramNote?: string;
  diagramImage?: string;
}

export interface PaperSection {
  part: string;
  label: string;
  choiceMode: ChoiceMode;
  questionsToAnswer: number;
  marksEach: number;
  totalMarks: number;
  questions: PaperQuestionSnapshot[];
}

export interface Paper {
  id: string;
  title: string;
  blueprintId: string;
  deptCode: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  syllabusCode: string;
  programme: ProgrammeType;
  degree: string;
  semester: number;
  regulation: string;
  academicYear: string;
  examType: ExamType;
  examMonthYear: string;
  duration: string;
  maxMarks: number;
  setCode: 'Set A' | 'Set B' | 'Set C';
  paperCode?: string;
  qrPayload?: string;
  instructions: string[];
  generationMode: GenerationMode;
  sections: PaperSection[];
  status: PaperStatus;
  reviewRemarks?: string;
  version: number;
  watermarkText?: string;
  createdBy: string;
  createdByName: string;
  approvedBy?: string | null;
  approvedByName?: string | null;
  printedBy?: string | null;
  printedAt?: unknown;
  downloadCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  deptCode: string;
  entityType: 'paper' | 'question' | 'subject' | 'user' | 'permissions';
  entityId: string;
  entityTitle: string;
  action: string;
  remarks: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  timestamp?: unknown;
}

export interface NotificationItem {
  id: string;
  deptCode: string;
  recipientUid: string;
  targetRole: 'all' | UserRole;
  title: string;
  message: string;
  category: 'review' | 'approval' | 'rejection' | 'threshold' | 'announcement';
  relatedId?: string;
  isRead: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export type WorkspaceTab = ModuleKey;
