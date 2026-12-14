export type UserRole = 'admin' | 'hod' | 'faculty' | 'exam_cell';
export type UserStatus = 'active' | 'inactive';

export type ProgrammeType = 'UG' | 'PG';
export type SubjectType = 'Theory' | 'Practical';

export type QuestionType =
  | 'MCQ'
  | 'FillBlanks'
  | 'TrueFalse'
  | 'MatchFollowing'
  | 'ShortAnswer'
  | 'Paragraph'
  | 'Essay'
  | 'CaseStudy';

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

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  designation?: string;
  department: string;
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
  code: string;
  name: string;
  programme: ProgrammeType;
  degree: string;
  semester: number;
  regulation: string;
  credits: number;
  subjectType: SubjectType;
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
  subjectId: string;
  subjectCode: string;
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
  eitherOrPairCode?: string;
  modelAnswer: string;
  markSplit: MarkSplitItem[];
  alternativeAnswers?: string;
  reference?: string;
  equationLatex?: string;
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
  programme: ProgrammeType;
  subjectId: string;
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
  subjectId: string;
  subjectCode: string;
  subjectName: string;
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
  entityType: 'paper' | 'question' | 'subject' | 'user';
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

export type WorkspaceTab =
  | 'overview'
  | 'department'
  | 'question_bank'
  | 'paper_generator'
  | 'reviews_papers'
  | 'analytics_admin';
