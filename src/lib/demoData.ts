import {
  buildSyllabusCode,
  DEFAULT_PERMISSION_MATRIX,
  normalizeQuestionText,
} from './rbac';
import type {
  AuditLog,
  BloomLevel,
  Blueprint,
  BlueprintSectionRule,
  CoCode,
  Department,
  DifficultyLevel,
  ExamType,
  NotificationItem,
  Paper,
  PermissionMatrix,
  ProgrammeType,
  Question,
  QuestionType,
  Subject,
  SubjectType,
  UserProfile,
  UserRole,
} from '../types/qapgs';

export const DEPARTMENTS: Department[] = [
  { code: 'IT', name: 'Information Technology', status: 'active' },
  { code: 'CS', name: 'Computer Science', status: 'active' },
  { code: 'CM', name: 'Commerce', status: 'active' },
  { code: 'MA', name: 'Mathematics', status: 'active' },
  { code: 'LN', name: 'Common Languages', isCommonLanguage: true, status: 'active' },
];

export interface DemoAccount {
  uid: string;
  email: string;
  username: string;
  password: string;
  displayName: string;
  role: UserRole;
  departmentCode: string;
  department: string;
  designation: string;
  assignedSubjectIds: string[];
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    uid: 'demo_admin_1',
    email: 'admin@hindustan.edu',
    username: 'admin',
    password: 'demo123',
    displayName: 'Dr. M. Karthikeyan',
    role: 'admin',
    departmentCode: 'IT',
    department: 'Information Technology',
    designation: 'Chief QAPGS Administrator',
    assignedSubjectIds: ['sub_24itc301', 'sub_24itc302', 'sub_24itc601', 'sub_24ite501', 'sub_24itp501', 'sub_24itc151', 'sub_24itc251'],
  },
  {
    uid: 'demo_hod_1',
    email: 'hod@hindustan.edu',
    username: 'hod',
    password: 'demo123',
    displayName: 'Dr. S. Priya Dharshini',
    role: 'hod',
    departmentCode: 'IT',
    department: 'Information Technology',
    designation: 'Head of Department (IT)',
    assignedSubjectIds: ['sub_24itc301', 'sub_24itc302', 'sub_24itc601', 'sub_24ite501', 'sub_24itp501', 'sub_24itc151', 'sub_24itc251'],
  },
  {
    uid: 'demo_faculty_1',
    email: 'faculty@hindustan.edu',
    username: 'faculty',
    password: 'demo123',
    displayName: 'Prof. R. Aravind Kumar',
    role: 'faculty',
    departmentCode: 'IT',
    department: 'Information Technology',
    designation: 'Assistant Professor (IT)',
    assignedSubjectIds: ['sub_24itc301', 'sub_24itc302', 'sub_24ite501', 'sub_24itc151', 'sub_24lna102'],
  },
  {
    uid: 'demo_examcell_1',
    email: 'examcell@hindustan.edu',
    username: 'examcell',
    password: 'demo123',
    displayName: 'Mr. V. Balasubramanian',
    role: 'exam_cell',
    departmentCode: 'IT',
    department: 'Examination Cell',
    designation: 'Controller of Examinations Office',
    assignedSubjectIds: [],
  },
];

export interface DemoStoreState {
  departments: Department[];
  permissionMatrix: PermissionMatrix;
  staffList: UserProfile[];
  staffCredentials?: Record<string, string>;
  subjects: Subject[];
  questions: Question[];
  blueprints: Blueprint[];
  papers: Paper[];
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
}

const DEMO_STORAGE_KEY = 'hindustan_qapgs_master_v2';

export function authenticateDemoCredential(
  identifier: string,
  password: string
): DemoAccount | null {
  return authenticateDemoCredentialDetailed(identifier, password).account;
}

export function authenticateDemoCredentialDetailed(
  identifier: string,
  password: string
): { account: DemoAccount | null; error?: string } {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPwd = password.trim();

  // Check persisted demo store first (includes Admin-added staff + role/dept/status edits)
  const store = loadDemoState();
  const matchedStaff = store.staffList.find(
    (s) =>
      s.email.toLowerCase() === cleanId ||
      s.email.split('@')[0].toLowerCase() === cleanId
  );
  if (matchedStaff) {
    const seedAcc = DEMO_ACCOUNTS.find((a) => a.uid === matchedStaff.uid);
    const expectedPwd =
      store.staffCredentials?.[matchedStaff.uid] ?? seedAcc?.password ?? 'demo123';
    if (expectedPwd === cleanPwd) {
      if (matchedStaff.status !== 'active') {
        return {
          account: null,
          error: 'This staff account is currently inactive. Ask your Admin to reactivate access.',
        };
      }
      return {
        account: {
          uid: matchedStaff.uid,
          email: matchedStaff.email,
          username: matchedStaff.email.split('@')[0],
          password: expectedPwd,
          displayName: matchedStaff.displayName,
          role: matchedStaff.role,
          departmentCode: matchedStaff.departmentCode,
          department: matchedStaff.department,
          designation: matchedStaff.designation || 'Faculty',
          assignedSubjectIds: matchedStaff.assignedSubjectIds,
        },
      };
    }
    return { account: null };
  }

  const seedMatch = DEMO_ACCOUNTS.find(
    (acc) =>
      (acc.email.toLowerCase() === cleanId ||
        acc.username.toLowerCase() === cleanId) &&
      acc.password === cleanPwd
  );
  return { account: seedMatch || null };
}

export type PatternPresetKey =
  | 'core_75'
  | 'diagram_75'
  | 'math_75'
  | 'language_60'
  | 'commerce_75'
  | 'elective_60'
  | 'practical_50'
  | 'internal_50'
  | 'internal_2_50'
  | 'model_75';

export const PATTERN_PRESETS: Array<{
  key: PatternPresetKey;
  label: string;
  description: string;
  examType: Blueprint['examType'];
  maxMarks: number;
  duration: string;
  sections: BlueprintSectionRule[];
}> = [
  {
    key: 'core_75',
    label: 'IT / CS Core Theory (75M)',
    description: '10×2M Short + 5 Either/Or×5M Paragraph + 3 of 5×10M Essay',
    examType: 'Semester Exam',
    maxMarks: 75,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Short Answer Questions (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Paragraph Questions (5 Either / Or Pairs)',
        questionType: 'Paragraph',
        questionsToSet: 5,
        questionsToAnswer: 5,
        marksEach: 5,
        choiceMode: 'Either / Or',
      },
      {
        part: 'C',
        label: 'Essay Questions (Any 3 of 5)',
        questionType: 'Essay',
        questionsToSet: 5,
        questionsToAnswer: 3,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'diagram_75',
    label: 'Diagram & Architecture Core (75M)',
    description: '10×2M Short + 5 Either/Or×5M Diagram-Based + 3 of 5×10M Case/Essay',
    examType: 'Semester Exam',
    maxMarks: 75,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Concept & Definition Questions (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Diagram & Architecture Analysis (5 Either / Or Pairs)',
        questionType: 'DiagramBased',
        questionsToSet: 5,
        questionsToAnswer: 5,
        marksEach: 5,
        choiceMode: 'Either / Or',
      },
      {
        part: 'C',
        label: 'Design & Long Essay Questions (Any 3 of 5)',
        questionType: 'Essay',
        questionsToSet: 5,
        questionsToAnswer: 3,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'math_75',
    label: 'Mathematics Proofs & Numericals (75M)',
    description: '10×2M Short + 5 Either/Or×5M Proof/Derivation + 3 of 5×10M Problems',
    examType: 'Semester Exam',
    maxMarks: 75,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Short Concept & Formulae Questions (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Theorems, Proofs & Derivations (5 Either / Or Pairs)',
        questionType: 'ProofDerivation',
        questionsToSet: 5,
        questionsToAnswer: 5,
        marksEach: 5,
        choiceMode: 'Either / Or',
      },
      {
        part: 'C',
        label: 'Analytical Numerical Problems (Any 3 of 5)',
        questionType: 'Problem',
        questionsToSet: 5,
        questionsToAnswer: 3,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'language_60',
    label: 'English / Language Comprehension (60M)',
    description: '10×1M MCQ + Any 5 of 8×2M Short + Any 4 of 6×5M Comprehension + Any 2 of 4×10M Essay',
    examType: 'Semester Exam',
    maxMarks: 60,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Objective Grammar & Vocabulary (Answer All)',
        questionType: 'MCQ',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 1,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Short Answer Questions (Any 5 of 8)',
        questionType: 'ShortAnswer',
        questionsToSet: 8,
        questionsToAnswer: 5,
        marksEach: 2,
        choiceMode: 'Any N of M',
      },
      {
        part: 'C',
        label: 'Comprehension, Annotation & Composition (Any 4 of 6)',
        questionType: 'Comprehension',
        questionsToSet: 6,
        questionsToAnswer: 4,
        marksEach: 5,
        choiceMode: 'Any N of M',
      },
      {
        part: 'D',
        label: 'Essay & Critical Appreciation (Any 2 of 4)',
        questionType: 'Essay',
        questionsToSet: 4,
        questionsToAnswer: 2,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'commerce_75',
    label: 'Commerce Accounts & Case Study (75M)',
    description: '10×2M Short + 5 Either/Or×5M Problems + 3 of 5×10M Case Study',
    examType: 'Semester Exam',
    maxMarks: 75,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Theory & Accounting Principles (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Applied Ledger & Costing Problems (5 Either / Or Pairs)',
        questionType: 'Problem',
        questionsToSet: 5,
        questionsToAnswer: 5,
        marksEach: 5,
        choiceMode: 'Either / Or',
      },
      {
        part: 'C',
        label: 'Final Accounts & Business Case Studies (Any 3 of 5)',
        questionType: 'CaseStudy',
        questionsToSet: 5,
        questionsToAnswer: 3,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'elective_60',
    label: 'Elective Theory (60M)',
    description: '10×1M MCQ + 10×2M Short + Any 3 of 5×10M Essay',
    examType: 'Semester Exam',
    maxMarks: 60,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Multiple Choice Questions (Answer All)',
        questionType: 'MCQ',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 1,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Short Answer Questions (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'C',
        label: 'Essay Questions (Any 3 of 5)',
        questionType: 'Essay',
        questionsToSet: 5,
        questionsToAnswer: 3,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'practical_50',
    label: 'Practical / Lab Examination (50M)',
    description: 'Any 2 of 3 × 25M Lab Problems',
    examType: 'Semester Exam',
    maxMarks: 50,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Practical Lab Problems (Any 2 of 3)',
        questionType: 'Problem',
        questionsToSet: 3,
        questionsToAnswer: 2,
        marksEach: 25,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'internal_50',
    label: 'Internal I / CIA-I (50M · 2 Hrs)',
    description: '5×2M Short + 4 Either/Or×5M Paragraph + Any 2 of 3×10M Essay',
    examType: 'Internal I',
    maxMarks: 50,
    duration: '2 Hours',
    sections: [
      {
        part: 'A',
        label: 'Short Answer Questions (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 5,
        questionsToAnswer: 5,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Analytical Questions (4 Either / Or Pairs)',
        questionType: 'Paragraph',
        questionsToSet: 4,
        questionsToAnswer: 4,
        marksEach: 5,
        choiceMode: 'Either / Or',
      },
      {
        part: 'C',
        label: 'Long Answer Questions (Any 2 of 3)',
        questionType: 'Essay',
        questionsToSet: 3,
        questionsToAnswer: 2,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'internal_2_50',
    label: 'Internal II / CIA-II (50M · 2 Hrs)',
    description: '5×2M Short + 4 Either/Or×5M Paragraph + Any 2 of 3×10M Essay (Units 3–5)',
    examType: 'Internal II',
    maxMarks: 50,
    duration: '2 Hours',
    sections: [
      {
        part: 'A',
        label: 'Short Answer Questions (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 5,
        questionsToAnswer: 5,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Analytical Questions (4 Either / Or Pairs)',
        questionType: 'Paragraph',
        questionsToSet: 4,
        questionsToAnswer: 4,
        marksEach: 5,
        choiceMode: 'Either / Or',
      },
      {
        part: 'C',
        label: 'Long Answer Questions (Any 2 of 3)',
        questionType: 'Essay',
        questionsToSet: 3,
        questionsToAnswer: 2,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
  {
    key: 'model_75',
    label: 'Model Exam — Pre-Semester (75M · 3 Hrs)',
    description: 'Full-syllabus rehearsal matching End-Semester 75M structure',
    examType: 'Model Exam',
    maxMarks: 75,
    duration: '3 Hours',
    sections: [
      {
        part: 'A',
        label: 'Short Answer Questions (Answer All)',
        questionType: 'ShortAnswer',
        questionsToSet: 10,
        questionsToAnswer: 10,
        marksEach: 2,
        choiceMode: 'Answer All',
      },
      {
        part: 'B',
        label: 'Paragraph Questions (5 Either / Or Pairs)',
        questionType: 'Paragraph',
        questionsToSet: 5,
        questionsToAnswer: 5,
        marksEach: 5,
        choiceMode: 'Either / Or',
      },
      {
        part: 'C',
        label: 'Essay Questions (Any 3 of 5)',
        questionType: 'Essay',
        questionsToSet: 5,
        questionsToAnswer: 3,
        marksEach: 10,
        choiceMode: 'Any N of M',
      },
    ],
  },
];

export function buildPresetPatternForSubject(
  presetKey: PatternPresetKey,
  subject: Pick<Subject, 'id' | 'code' | 'name' | 'deptCode' | 'programme' | 'subjectType'>,
  creatorUid: string,
  creatorName: string,
  idOverride?: string
): Blueprint {
  const preset =
    PATTERN_PRESETS.find((p) => p.key === presetKey) || PATTERN_PRESETS[0];
  return {
    id: idOverride || `bp_${subject.code.toLowerCase()}`,
    name: `${subject.code} — ${preset.label}`,
    deptCode: subject.deptCode,
    programme: subject.programme,
    subjectId: subject.id,
    subjectCode: subject.code,
    subjectType: subject.subjectType,
    examType: preset.examType,
    maxMarks: preset.maxMarks,
    duration: preset.duration,
    sections: structuredClone(preset.sections),
    difficultyMix: { easy: 30, medium: 50, hard: 20 },
    createdBy: creatorUid,
    createdByName: creatorName,
  };
}

export function buildDefaultPatternForSubject(
  subject: Pick<Subject, 'id' | 'code' | 'name' | 'deptCode' | 'programme' | 'subjectType'>,
  creatorUid: string,
  creatorName: string
): Blueprint {
  let presetKey: PatternPresetKey = 'core_75';
  if (subject.subjectType === 'Practical') {
    presetKey = 'practical_50';
  } else if (subject.subjectType === 'Language' || subject.deptCode === 'LN') {
    presetKey = 'language_60';
  } else if (subject.subjectType === 'Elective') {
    presetKey = 'elective_60';
  } else if (subject.deptCode === 'MA') {
    presetKey = 'math_75';
  } else if (subject.deptCode === 'CM') {
    presetKey = 'commerce_75';
  }
  return buildPresetPatternForSubject(presetKey, subject, creatorUid, creatorName);
}

export function buildExamBlueprintForSubject(
  subject: Pick<Subject, 'id' | 'code' | 'name' | 'deptCode' | 'programme' | 'subjectType'>,
  examType: ExamType,
  creatorUid: string,
  creatorName: string,
  baseSemesterBlueprint?: Blueprint | null
): Blueprint {
  if (examType === 'Internal I' || examType === 'Internal II') {
    if (subject.subjectType === 'Practical') {
      return {
        id: `bp_${subject.code.toLowerCase()}_${examType.toLowerCase().replace(/\s+/g, '')}`,
        name: `${subject.code} — ${examType} Lab Test (25M)`,
        deptCode: subject.deptCode,
        programme: subject.programme,
        subjectId: subject.id,
        subjectCode: subject.code,
        subjectType: subject.subjectType,
        examType,
        maxMarks: 25,
        duration: '1.5 Hours',
        sections: [
          {
            part: 'A',
            label: 'Internal Lab Exercise (Any 1 of 2)',
            questionType: 'Problem',
            questionsToSet: 2,
            questionsToAnswer: 1,
            marksEach: 25,
            choiceMode: 'Any N of M',
          },
        ],
        difficultyMix: { easy: 30, medium: 50, hard: 20 },
        createdBy: creatorUid,
        createdByName: creatorName,
      };
    }
    const presetKey: PatternPresetKey =
      examType === 'Internal I' ? 'internal_50' : 'internal_2_50';
    return buildPresetPatternForSubject(
      presetKey,
      subject,
      creatorUid,
      creatorName,
      `bp_${subject.code.toLowerCase()}_${examType.toLowerCase().replace(/\s+/g, '')}`
    );
  }

  if (examType === 'Model Exam') {
    const semBp =
      baseSemesterBlueprint ||
      buildDefaultPatternForSubject(subject, creatorUid, creatorName);
    return {
      ...structuredClone(semBp),
      id: `bp_${subject.code.toLowerCase()}_model`,
      name: `${subject.code} — Model Exam (${semBp.maxMarks}M)`,
      examType: 'Model Exam',
    };
  }

  return (
    baseSemesterBlueprint ||
    buildDefaultPatternForSubject(subject, creatorUid, creatorName)
  );
}

interface RawSubjectSeed {
  id: string;
  deptCode: string;
  code: string;
  name: string;
  subjectType: SubjectType;
  programme: ProgrammeType;
  degree: string;
  semester: number;
  unitTitles: [string, string, string, string, string];
  unitTopics: [string, string, string, string, string];
}

const MASTER_SUBJECT_SEEDS: RawSubjectSeed[] = [
  {
    id: 'sub_24itc301',
    deptCode: 'IT',
    code: '24ITC301',
    name: 'Data Structures',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Tech IT',
    semester: 3,
    unitTitles: [
      'Algorithm Analysis & Linear Lists',
      'Stacks, Queues & Recursion',
      'Trees & Balanced Search Structures',
      'Graphs & Shortest Path Algorithms',
      'Sorting, Searching & Hashing',
    ],
    unitTopics: [
      'Asymptotic notations, array representations, singly and doubly linked lists',
      'Expression evaluation, infix to postfix, circular and priority queues',
      'Binary trees, BST operations, AVL rotations, binary heaps, B-Trees',
      'BFS, DFS, topological sort, minimum spanning trees, Dijkstra algorithm',
      'Merge sort, quick sort, radix sort, open addressing, separate chaining',
    ],
  },
  {
    id: 'sub_24itc302',
    deptCode: 'IT',
    code: '24ITC302',
    name: 'Database Management Systems',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Tech IT',
    semester: 3,
    unitTitles: [
      'Database Architecture & ER Modeling',
      'Relational Algebra & SQL',
      'Functional Dependencies & Normalization',
      'Transactions & Concurrency Control',
      'Indexing & Crash Recovery',
    ],
    unitTopics: [
      'Three-schema architecture, ER/EER cardinality, weak entity sets',
      'Relational algebra operators, joins, nested SQL queries, triggers',
      '1NF, 2NF, 3NF, BCNF, canonical cover, lossless join decomposition',
      'ACID properties, conflict serializability, two-phase locking, deadlocks',
      'B+ tree indexing, dynamic hashing, ARIES write-ahead logging',
    ],
  },
  {
    id: 'sub_24itc601',
    deptCode: 'IT',
    code: '24ITC601',
    name: 'Web Technology',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Tech IT',
    semester: 6,
    unitTitles: [
      'HTTP, Semantic HTML5 & Responsive CSS',
      'Modern JavaScript & DOM Architecture',
      'TypeScript & Component UI Systems',
      'REST APIs, Authentication & Sessions',
      'Full-Stack Deployment & Web Security',
    ],
    unitTopics: [
      'HTTP lifecycle, semantic markup, CSS Grid, Flexbox, accessibility',
      'Event loop, promises, async/await, Fetch API, DOM manipulation',
      'Component state, hooks, routing, form validation with schemas',
      'Express middleware, JWT vs cookie sessions, CSRF and CORS',
      'XSS mitigation, CSP headers, caching, container deployment',
    ],
  },
  {
    id: 'sub_24ite501',
    deptCode: 'IT',
    code: '24ITE501',
    name: 'Machine Learning',
    subjectType: 'Elective',
    programme: 'UG',
    degree: 'B.Tech IT',
    semester: 5,
    unitTitles: [
      'ML Foundations & Feature Engineering',
      'Regression & Regularization',
      'Classification & Support Vector Machines',
      'Ensemble Methods & Unsupervised Clustering',
      'Neural Networks & Model Evaluation',
    ],
    unitTopics: [
      'Bias-variance tradeoff, scaling, encoding, cross-validation splits',
      'Gradient descent, Ridge L2, Lasso L1, logistic regression, ROC-AUC',
      'Decision trees, Naive Bayes, SVM margins, kernel trick',
      'Random Forests, Gradient Boosting, K-Means, DBSCAN, PCA',
      'Perceptrons, backpropagation, regularization, precision-recall fairness',
    ],
  },
  {
    id: 'sub_24itp501',
    deptCode: 'IT',
    code: '24ITP501',
    name: 'DBMS Lab',
    subjectType: 'Practical',
    programme: 'UG',
    degree: 'B.Tech IT',
    semester: 5,
    unitTitles: [
      'DDL Constraints & Schema Creation',
      'DML Joins, Subqueries & Views',
      'PL/SQL Stored Procedures & Functions',
      'Triggers, Cursors & Exception Handling',
      'Transaction Isolation & Indexing Benchmarks',
    ],
    unitTopics: [
      'Primary/foreign keys, check constraints, schema alteration',
      'Multi-table joins, aggregate grouping, correlated subqueries',
      'Parameterized procedures, user functions, packages',
      'Row-level audit triggers, explicit cursors',
      'Lock contention testing, B-tree index performance comparison',
    ],
  },
  {
    id: 'sub_24csc301',
    deptCode: 'CS',
    code: '24CSC301',
    name: 'Python Programming',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Sc CS',
    semester: 3,
    unitTitles: [
      'Python Syntax & Control Structures',
      'Functions, Modules & Comprehensions',
      'Built-in Collections & String Processing',
      'Object-Oriented Python & Exceptions',
      'File I/O, Iterators & Standard Libraries',
    ],
    unitTopics: [
      'Dynamic typing, expressions, loops, conditional branching',
      'Lambda functions, decorators, recursion, module packaging',
      'Lists, tuples, sets, dictionaries, slicing, regex',
      'Classes, inheritance, magic methods, try-except blocks',
      'JSON/CSV parsing, generators, context managers',
    ],
  },
  {
    id: 'sub_24csc402',
    deptCode: 'CS',
    code: '24CSC402',
    name: 'Operating Systems',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Sc CS',
    semester: 4,
    unitTitles: [
      'OS Architecture & Process Management',
      'CPU Scheduling & Threads',
      'Process Synchronization & Deadlocks',
      'Memory Management & Virtual Memory',
      'File Systems & Disk Scheduling',
    ],
    unitTopics: [
      'System calls, microkernels, PCB, context switching',
      'FCFS, SJF, Round Robin, multilevel feedback queues, pthreads',
      'Semaphores, monitors, Banker algorithm, deadlock recovery',
      'Paging, segmentation, page replacement LRU/FIFO, thrashing',
      'Inode structures, directory allocation, SCAN/C-SCAN disk scheduling',
    ],
  },
  {
    id: 'sub_24cse501',
    deptCode: 'CS',
    code: '24CSE501',
    name: 'Cyber Security',
    subjectType: 'Elective',
    programme: 'UG',
    degree: 'B.Sc CS',
    semester: 5,
    unitTitles: [
      'CIA Triad & Threat Landscape',
      'Symmetric & Asymmetric Cryptography',
      'Network Security & Firewalls',
      'Application Security & OWASP Top 10',
      'Incident Response & Digital Forensics',
    ],
    unitTopics: [
      'Confidentiality, integrity, availability, threat modeling',
      'AES, RSA, SHA-256 hashing, PKI certificates, digital signatures',
      'TLS handshake, IDS/IPS, VPN tunneling, packet filtering',
      'SQL injection, XSS, CSRF, broken access control',
      'Chain of custody, SIEM log correlation, ransomware containment',
    ],
  },
  {
    id: 'sub_24cmc101',
    deptCode: 'CM',
    code: '24CMC101',
    name: 'Financial Accounting',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Com',
    semester: 1,
    unitTitles: [
      'Accounting Principles & Journal Entries',
      'Ledger Posting & Trial Balance',
      'Final Accounts of Sole Proprietors',
      'Depreciation Accounting Methods',
      'Bank Reconciliation & Rectification',
    ],
    unitTopics: [
      'GAAP concepts, double-entry bookkeeping, subsidiary books',
      'Ledger balancing, suspense account, error classification',
      'Trading, Profit & Loss account, Balance Sheet adjustments',
      'Straight-line vs diminishing balance method',
      'Passbook vs cashbook reconciliation',
    ],
  },
  {
    id: 'sub_24cmc201',
    deptCode: 'CM',
    code: '24CMC201',
    name: 'Business Law',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Com',
    semester: 2,
    unitTitles: [
      'Indian Contract Act Essentials',
      'Offer, Acceptance & Consideration',
      'Performance & Breach of Contract',
      'Sale of Goods Act',
      'Consumer Protection & Negotiable Instruments',
    ],
    unitTopics: [
      'Valid, void, and voidable agreements, free consent',
      'Capacity to contract, unlawful consideration',
      'Discharge by frustration, remedies and damages',
      'Conditions vs warranties, transfer of property',
      'Cheques, promissory notes, consumer dispute forums',
    ],
  },
  {
    id: 'sub_24cmc301',
    deptCode: 'CM',
    code: '24CMC301',
    name: 'Cost Accounting',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Com',
    semester: 3,
    unitTitles: [
      'Cost Concepts & Cost Sheet',
      'Material Control & Inventory Valuation',
      'Labour Costing & Incentive Plans',
      'Overhead Absorption & ABC',
      'Process & Marginal Costing',
    ],
    unitTopics: [
      'Prime cost, factory overhead, tender pricing',
      'EOQ, FIFO, LIFO, weighted average pricing',
      'Halsey and Rowan bonus plans, idle time',
      'Primary/secondary distribution, machine hour rate',
      'Break-even point, P/V ratio, process loss',
    ],
  },
  {
    id: 'sub_24mac101',
    deptCode: 'MA',
    code: '24MAC101',
    name: 'Calculus',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Sc Mathematics',
    semester: 1,
    unitTitles: [
      'Limits, Continuity & Differentiability',
      'Mean Value Theorems & Taylor Series',
      'Partial Derivatives & Maxima/Minima',
      'Definite Integrals & Reduction Formulae',
      'Multiple Integrals & Vector Calculus',
    ],
    unitTopics: [
      'ε-δ limits, Rolle and Lagrange theorems, Maclaurin expansion',
      'L’Hôpital rule, curvature, evolutes',
      'Euler homogeneous theorem, Jacobian, Lagrange multipliers',
      'Beta and Gamma functions, improper integrals',
      'Double/triple integrals, Green and Stokes theorems',
    ],
  },
  {
    id: 'sub_24mac201',
    deptCode: 'MA',
    code: '24MAC201',
    name: 'Linear Algebra',
    subjectType: 'Core',
    programme: 'UG',
    degree: 'B.Sc Mathematics',
    semester: 2,
    unitTitles: [
      'Systems of Linear Equations & Matrices',
      'Vector Spaces & Subspaces',
      'Linear Transformations & Rank-Nullity',
      'Eigenvalues, Eigenvectors & Cayley-Hamilton',
      'Inner Product Spaces & Diagonalization',
    ],
    unitTopics: [
      'Gaussian elimination, echelon form, matrix rank',
      'Linear independence, basis, dimension',
      'Kernel, range, matrix of linear map',
      'Characteristic polynomial, algebraic/geometric multiplicity',
      'Gram-Schmidt orthogonalization, symmetric diagonalization',
    ],
  },
  {
    id: 'sub_24lna101',
    deptCode: 'LN',
    code: '24LNA101',
    name: 'Tamil I',
    subjectType: 'Language',
    programme: 'UG',
    degree: 'Common Language',
    semester: 1,
    unitTitles: [
      'சங்க இலக்கிய அறிமுகம்',
      'திருக்குறள் அறத்துப்பால்',
      'தமிழ் சிறுகதை இலக்கியம்',
      'எழுத்து மற்றும் சொல் இலக்கணம்',
      'கடித இலக்கியமும் மொழிபெயர்ப்பும்',
    ],
    unitTopics: [
      'எட்டுத்தொகை, பத்துப்பாட்டு, அகத்திணை மரபுகள்',
      'அன்புடைமை, இனியவை கூறல், ஒழுக்கமுடைமை',
      'புதுமைப்பித்தன், கு. அழகிரிசாமி சிறுகதைகள்',
      'வல்லினம் மிகும் இடங்கள், புணர்ச்சி விதிகள்',
      'அலுவலகக் கடிதம், கலைச்சொல்லாக்கம்',
    ],
  },
  {
    id: 'sub_24lna102',
    deptCode: 'LN',
    code: '24LNA102',
    name: 'English I',
    subjectType: 'Language',
    programme: 'UG',
    degree: 'Common Language',
    semester: 1,
    unitTitles: [
      'Prose & Academic Reading Comprehension',
      'Modern Poetry & Literary Devices',
      'Short Fiction & Character Analysis',
      'Functional Grammar & Syntax',
      'Technical & Professional Writing',
    ],
    unitTopics: [
      'Critical essay analysis, skimming, inference',
      'Metaphor, imagery, meter, thematic appreciation',
      'Plot arc, point of view, narrative tone',
      'Tenses, active/passive voice, concord, conditionals',
      'Formal letters, email etiquette, precis writing',
    ],
  },
  {
    id: 'sub_24lna103',
    deptCode: 'LN',
    code: '24LNA103',
    name: 'Hindi I',
    subjectType: 'Language',
    programme: 'UG',
    degree: 'Common Language',
    semester: 1,
    unitTitles: [
      'भक्तिकालीन काव्य (कबीर एवं तुलसी)',
      'आधुनिक हिंदी गद्य एवं निबंध',
      'हिंदी कहानी साहित्य (प्रेमचंद)',
      'व्यावहारिक व्याकरण एवं वाक्य रचना',
      'पत्र लेखन एवं अनुवाद अभ्यास',
    ],
    unitTopics: [
      'कबीर के दोहे, तुलसीदास के पद, भक्ति आंदोलन',
      'सामाजिक एवं सांस्कृतिक निबंध',
      'ईदगाह एवं पूस की रात का समीक्षात्मक अध्ययन',
      'संज्ञा, सर्वनाम, कारक, संधि एवं समास',
      'औपचारिक पत्र तथा हिंदी-अंग्रेजी अनुवाद',
    ],
  },
  // PG Subjects (4 Semesters: Sem 1–4)
  {
    id: 'sub_24itc151',
    deptCode: 'IT',
    code: '24ITC151',
    name: 'Advanced Algorithms & Complexity',
    subjectType: 'Core',
    programme: 'PG',
    degree: 'M.Sc IT',
    semester: 1,
    unitTitles: [
      'Amortized Analysis & Recurrences',
      'Network Flow & Linear Programming',
      'String Matching & Computational Geometry',
      'NP-Completeness & Reductions',
      'Approximation & Randomized Algorithms',
    ],
    unitTopics: [
      'Aggregate, accounting, and potential methods, Fibonacci heaps',
      'Ford-Fulkerson, Edmonds-Karp max-flow, bipartite matching',
      'KMP, Rabin-Karp, suffix arrays, convex hull Graham scan',
      'P, NP, NP-Hard, SAT, Vertex Cover polynomial reductions',
      'Vertex cover 2-approx, Las Vegas vs Monte Carlo randomized sorts',
    ],
  },
  {
    id: 'sub_24itc251',
    deptCode: 'IT',
    code: '24ITC251',
    name: 'Cloud & Distributed Systems',
    subjectType: 'Core',
    programme: 'PG',
    degree: 'M.Sc IT',
    semester: 2,
    unitTitles: [
      'Distributed Clocks & Logical Time',
      'Consensus & Replication Protocols',
      'Virtualization & Container Orchestration',
      'Distributed Storage & NoSQL Sharding',
      'Fault Tolerance & Observability',
    ],
    unitTopics: [
      'Lamport timestamps, vector clocks, Chandy-Lamport snapshots',
      'Paxos, Raft leader election, CAP & PACELC tradeoffs',
      'Hypervisors, Docker namespaces, Kubernetes scheduling',
      'Consistent hashing, Dynamo quorum reads/writes, LSM trees',
      'Circuit breakers, distributed tracing, SLA reliability',
    ],
  },
  {
    id: 'sub_24csc151',
    deptCode: 'CS',
    code: '24CSC151',
    name: 'Deep Learning & Neural Architectures',
    subjectType: 'Core',
    programme: 'PG',
    degree: 'M.Sc CS',
    semester: 1,
    unitTitles: [
      'Optimization & Backpropagation',
      'Convolutional Neural Networks',
      'Sequence Modeling & RNNs',
      'Transformers & Self-Attention',
      'Generative Models & Alignment',
    ],
    unitTopics: [
      'AdamW, batch/layer normalization, residual skip connections',
      'Strided convolutions, ResNet blocks, object detection',
      'LSTM/GRU gating, vanishing gradients, seq2seq',
      'Scaled dot-product attention, multi-head attention, positional encoding',
      'Variational autoencoders, diffusion sampling, fine-tuning',
    ],
  },
  {
    id: 'sub_24cmc151',
    deptCode: 'CM',
    code: '24CMC151',
    name: 'Corporate Financial Reporting',
    subjectType: 'Core',
    programme: 'PG',
    degree: 'M.Com',
    semester: 1,
    unitTitles: [
      'Ind AS & IFRS Convergence',
      'Consolidated Financial Statements',
      'Valuation of Goodwill & Shares',
      'Lease & Financial Instruments Accounting',
      'Sustainability & Integrated Reporting',
    ],
    unitTopics: [
      'Conceptual framework, fair value measurement Ind AS 113',
      'Holding and subsidiary consolidation, minority interest',
      'Super profit, yield value, net asset valuation',
      'Ind AS 116 lease liability, hedge accounting',
      'BRSR compliance, triple bottom line reporting',
    ],
  },
];

function makeQ(
  id: string,
  subject: Subject,
  unitNo: number,
  topic: string,
  questionType: QuestionType,
  marks: number,
  difficulty: DifficultyLevel,
  bloomLevel: BloomLevel,
  coCode: CoCode,
  questionText: string,
  modelAnswer: string,
  markSplit: Array<{ point: string; marks: number }>,
  opts?: { mcqOptions?: string[]; correctOption?: string; equationLatex?: string; status?: 'Approved' | 'Submitted' }
): Question {
  return {
    id,
    deptCode: subject.deptCode,
    subjectId: subject.id,
    subjectCode: subject.code,
    unitNo,
    topic,
    questionType,
    questionText,
    normalizedText: normalizeQuestionText(questionText),
    ...(opts?.mcqOptions ? { mcqOptions: opts.mcqOptions, correctOption: opts.correctOption } : {}),
    ...(opts?.equationLatex ? { equationLatex: opts.equationLatex } : {}),
    marks,
    difficulty,
    bloomLevel,
    coCode,
    modelAnswer,
    markSplit,
    reference: `${subject.code} ${subject.name}, Unit ${unitNo}`,
    status: opts?.status || 'Approved',
    usageCount: 0,
    createdBy: 'demo_faculty_1',
    createdByName: 'Prof. R. Aravind Kumar',
    reviewedBy: opts?.status === 'Submitted' ? null : 'demo_hod_1',
  };
}

export function createInitialDemoState(): DemoStoreState {
  const staffList: UserProfile[] = DEMO_ACCOUNTS.map((a) => ({
    uid: a.uid,
    displayName: a.displayName,
    email: a.email,
    role: a.role,
    departmentCode: a.departmentCode,
    department: a.department,
    designation: a.designation,
    assignedSubjectIds: a.assignedSubjectIds,
    status: 'active',
  }));

  const subjects: Subject[] = MASTER_SUBJECT_SEEDS.map((s) => ({
    id: s.id,
    deptCode: s.deptCode,
    code: s.code,
    syllabusCode: buildSyllabusCode(s.code, 'R2024'),
    name: s.name,
    programme: s.programme,
    degree: s.degree,
    semester: s.semester,
    regulation: 'R2024',
    credits: s.subjectType === 'Practical' ? 2 : 4,
    subjectType: s.subjectType,
    isCommonLanguage: s.deptCode === 'LN',
    academicYear: '2025-2026',
    assignedFacultyIds: ['demo_admin_1', 'demo_hod_1', 'demo_faculty_1'],
    syllabusLocked: s.code === '24ITC302' || s.code === '24CSC402',
    minQuestionThreshold: s.subjectType === 'Practical' ? 6 : 25,
    status: 'active',
    createdBy: 'demo_admin_1',
    courseOutcomes: [1, 2, 3, 4, 5].map((n) => ({
      code: `CO${n}` as CoCode,
      description: `Apply and evaluate concepts of ${s.unitTitles[n - 1]} in ${s.name}.`,
    })),
    units: [1, 2, 3, 4, 5].map((n) => ({
      unitNo: n,
      title: s.unitTitles[n - 1],
      topics: s.unitTopics[n - 1],
      mappedCos: [`CO${n}` as CoCode],
    })),
  }));

  const blueprints: Blueprint[] = [
    ...subjects.map((sub) =>
      buildDefaultPatternForSubject(sub, 'demo_admin_1', 'Dr. M. Karthikeyan')
    ),
    buildPresetPatternForSubject(
      'internal_50',
      subjects[0],
      'demo_admin_1',
      'Dr. M. Karthikeyan',
      'bp_24itc301_cia1'
    ),
    buildPresetPatternForSubject(
      'internal_2_50',
      subjects[0],
      'demo_admin_1',
      'Dr. M. Karthikeyan',
      'bp_24itc301_cia2'
    ),
    buildPresetPatternForSubject(
      'model_75',
      subjects[0],
      'demo_admin_1',
      'Dr. M. Karthikeyan',
      'bp_24itc301_model'
    ),
    buildPresetPatternForSubject(
      'diagram_75',
      subjects[1],
      'demo_admin_1',
      'Dr. M. Karthikeyan',
      'bp_24itc302_diagram'
    ),
  ];

  const subByCode = Object.fromEntries(subjects.map((s) => [s.code, s]));
  const dsa = subByCode['24ITC301'];
  const dbms = subByCode['24ITC302'];
  const web = subByCode['24ITC601'];
  const ml = subByCode['24ITE501'];
  const dbmsLab = subByCode['24ITP501'];
  const py = subByCode['24CSC301'];
  const os = subByCode['24CSC402'];
  const cyber = subByCode['24CSE501'];
  const fa = subByCode['24CMC101'];
  const bl = subByCode['24CMC201'];
  const ca = subByCode['24CMC301'];
  const calc = subByCode['24MAC101'];
  const linalg = subByCode['24MAC201'];
  const tamil = subByCode['24LNA101'];
  const eng = subByCode['24LNA102'];
  const hindi = subByCode['24LNA103'];

  const questions: Question[] = [
    // === 24ITC301 Data Structures: 26 Unique Approved Questions (10x2M, 10x5M, 6x10M) ===
    makeQ('q_24itc301_s1', dsa, 1, 'Asymptotic Bounds', 'ShortAnswer', 2, 'Easy', 'Understand', 'CO1',
      'Distinguish between Big-O and Big-Theta asymptotic notations with one complexity example.',
      'Big-O gives an asymptotic upper bound on worst-case running time, while Big-Theta gives a tight bound matching both upper and lower limits. Binary search is O(log n) and Θ(log n).',
      [{ point: 'Upper vs tight bound distinction', marks: 1 }, { point: 'Complexity example', marks: 1 }]),
    makeQ('q_24itc301_s2', dsa, 1, 'Sparse Matrix', 'ShortAnswer', 2, 'Easy', 'Remember', 'CO1',
      'What is a sparse matrix and why is a 3-tuple representation used to store it?',
      'A matrix with predominantly zero elements is sparse. A 3-tuple (row, column, value) stores only non-zero entries, saving memory and skipping zero computations.',
      [{ point: 'Sparse matrix definition', marks: 1 }, { point: '3-tuple memory benefit', marks: 1 }]),
    makeQ('q_24itc301_s3', dsa, 2, 'Circular Queue', 'ShortAnswer', 2, 'Easy', 'Remember', 'CO2',
      'Write the full and empty conditions for an array-based circular queue of size N.',
      'Empty: front == -1 (or front == rear in reserved-slot design). Full: (rear + 1) % N == front.',
      [{ point: 'Empty condition', marks: 1 }, { point: 'Modulo full condition', marks: 1 }]),
    makeQ('q_24itc301_s4', dsa, 2, 'ADT Stack', 'ShortAnswer', 2, 'Easy', 'Understand', 'CO2',
      'State two real-time compiler or runtime applications of the Stack data structure.',
      'Stacks manage function call activation records (call stack) and convert/evaluate infix expressions to postfix.',
      [{ point: 'Call stack / recursion frames', marks: 1 }, { point: 'Expression parsing / undo history', marks: 1 }]),
    makeQ('q_24itc301_s5', dsa, 3, 'AVL Trees', 'ShortAnswer', 2, 'Easy', 'Remember', 'CO3',
      'Define the balance factor of an AVL node and list its allowed integer values.',
      'Balance Factor = Height(Left Subtree) - Height(Right Subtree). Permitted values are -1, 0, and +1.',
      [{ point: 'Balance factor formula', marks: 1 }, { point: 'Permissible set {-1, 0, +1}', marks: 1 }]),
    makeQ('q_24itc301_s6', dsa, 3, 'Binary Heaps', 'ShortAnswer', 2, 'Medium', 'Understand', 'CO3',
      'Given a zero-indexed array representation of a binary heap, write formulas for the left child and parent of index i.',
      'Left child index = 2i + 1; Right child = 2i + 2; Parent index = floor((i - 1) / 2) for i > 0.',
      [{ point: 'Left child index formula', marks: 1 }, { point: 'Parent index formula', marks: 1 }]),
    makeQ('q_24itc301_s7', dsa, 4, 'Graph Traversals', 'ShortAnswer', 2, 'Easy', 'Understand', 'CO4',
      'Compare Breadth-First Search and Depth-First Search based on their underlying queue or stack mechanism.',
      'BFS uses a FIFO Queue to explore vertices level by level; DFS uses a LIFO Stack or recursion to explore deep paths before backtracking.',
      [{ point: 'BFS Queue level-order', marks: 1 }, { point: 'DFS Stack backtracking', marks: 1 }]),
    makeQ('q_24itc301_s8', dsa, 4, 'Spanning Trees', 'ShortAnswer', 2, 'Medium', 'Remember', 'CO4',
      'How many edges does a minimum spanning tree of a connected graph with V vertices contain, and why?',
      'Exactly V - 1 edges, because a tree connecting V vertices without cycles always has V - 1 edges.',
      [{ point: 'V - 1 edge count', marks: 1 }, { point: 'Acyclic connectivity rationale', marks: 1 }]),
    makeQ('q_24itc301_s9', dsa, 5, 'Hash Functions', 'ShortAnswer', 2, 'Easy', 'Remember', 'CO5',
      'Define load factor in a hash table and explain what happens when it crosses the threshold.',
      'Load factor α = n / m (stored keys / table buckets). High α raises collision frequency, requiring rehashing into a larger table.',
      [{ point: 'Load factor formula', marks: 1 }, { point: 'Collision & rehashing impact', marks: 1 }]),
    makeQ('q_24itc301_s10', dsa, 5, 'Sorting Stability', 'ShortAnswer', 2, 'Medium', 'Understand', 'CO5',
      'What is a stable sorting algorithm? Give one example each of a stable and an unstable O(n log n) sort.',
      'A stable sort preserves relative order of equal keys. Merge Sort is stable; standard in-place Quick Sort (or Heap Sort) is unstable.',
      [{ point: 'Stability definition', marks: 1 }, { point: 'Merge Sort vs Quick/Heap Sort', marks: 1 }]),

    // 10 Paragraph 5M questions for 24ITC301
    makeQ('q_24itc301_p1', dsa, 1, 'Recurrence Relations', 'Paragraph', 5, 'Medium', 'Apply', 'CO1',
      'Solve the recurrence T(n) = 2T(n/2) + n using the recursion tree method and verify with the Master Theorem.',
      'Each recursion level costs n across log2(n) levels, yielding Θ(n log n). Master Theorem with a=2, b=2, f(n)=n fits Case 2.',
      [{ point: 'Recursion tree level sum', marks: 3 }, { point: 'Master Theorem verification', marks: 2 }]),
    makeQ('q_24itc301_p2', dsa, 1, 'Doubly Linked List', 'Paragraph', 5, 'Medium', 'Apply', 'CO1',
      'Write algorithms to insert a node at a specified position and delete the tail node in a doubly linked list.',
      'Update prev and next pointers carefully for boundary cases (empty list, head, tail) in O(n) positional traversal.',
      [{ point: 'Positional insertion algorithm', marks: 3 }, { point: 'Tail deletion with pointer updates', marks: 2 }]),
    makeQ('q_24itc301_p3', dsa, 2, 'Infix to Postfix', 'Paragraph', 5, 'Medium', 'Apply', 'CO2',
      'Convert the expression (A + B * C) - (D / E ^ F) into postfix form using a stack, showing every trace step.',
      'Respecting precedence (^ > * / > + -) and parentheses, the postfix output is A B C * + D E F ^ / -.',
      [{ point: 'Operator precedence table', marks: 1 }, { point: 'Step-by-step stack trace', marks: 3 }, { point: 'Final postfix output', marks: 1 }]),
    makeQ('q_24itc301_p4', dsa, 2, 'Queue Using Stacks', 'Paragraph', 5, 'Medium', 'Analyze', 'CO2',
      'Explain how to implement a FIFO queue using two LIFO stacks and analyze the amortized time complexity of enqueue and dequeue.',
      'Push onto inbox stack in O(1); on dequeue, if outbox is empty transfer all elements from inbox to outbox. Each element moves at most once -> O(1) amortized.',
      [{ point: 'Two-stack enqueue/dequeue logic', marks: 3 }, { point: 'Amortized O(1) proof', marks: 2 }]),
    makeQ('q_24itc301_p5', dsa, 3, 'BST Deletion', 'Paragraph', 5, 'Medium', 'Understand', 'CO3',
      'Illustrate the three structural cases encountered when deleting a key from a Binary Search Tree.',
      'Leaf node: direct removal; one child: splice child upward; two children: replace with inorder successor and delete successor.',
      [{ point: 'Leaf & single-child cases', marks: 2 }, { point: 'Inorder successor two-child case', marks: 3 }]),
    makeQ('q_24itc301_p6', dsa, 3, 'Tree Traversals', 'Paragraph', 5, 'Medium', 'Apply', 'CO3',
      'Reconstruct the unique binary tree from Inorder [D, B, E, A, F, C] and Preorder [A, B, D, E, C, F] sequences and give its Postorder.',
      'Root A splits Inorder into left [D,B,E] and right [F,C]. Recursively building subtrees gives Postorder: D, E, B, F, C, A.',
      [{ point: 'Root & subtree partitioning steps', marks: 3 }, { point: 'Final tree & postorder', marks: 2 }]),
    makeQ('q_24itc301_p7', dsa, 4, 'Topological Sort', 'Paragraph', 5, 'Hard', 'Analyze', 'CO4',
      'Trace Kahn’s in-degree topological sorting algorithm on a 5-node DAG and explain how it detects cycles.',
      'Track vertex in-degrees in a queue; output vertices reaching 0 in-degree. If visited count < V, a directed cycle exists.',
      [{ point: 'In-degree queue steps', marks: 3 }, { point: 'Cycle detection & O(V+E) complexity', marks: 2 }]),
    makeQ('q_24itc301_p8', dsa, 4, 'Prim vs Kruskal', 'Paragraph', 5, 'Medium', 'Analyze', 'CO4',
      'Compare Prim’s and Kruskal’s minimum spanning tree algorithms with respect to graph density, data structures, and complexity.',
      'Kruskal sorts edges and uses Disjoint Set Union (O(E log E)), ideal for sparse graphs; Prim grows a single tree via min-heap (O(E log V)), ideal for dense graphs.',
      [{ point: 'Data structures & approach', marks: 3 }, { point: 'Density trade-off & complexity', marks: 2 }]),
    makeQ('q_24itc301_p9', dsa, 5, 'Collision Resolution', 'Paragraph', 5, 'Medium', 'Apply', 'CO5',
      'Insert keys 23, 43, 13, 27, 37 into a hash table of size 10 using h(k) = k mod 10 with linear probing and calculate average probes.',
      'Keys map to slots 3, 4(collides 3), 5(collides 3,4), 7, 8(collides 7). Total probes = 1+2+3+1+2 = 9; avg = 1.8.',
      [{ point: 'Slot allocation table', marks: 3 }, { point: 'Probe count calculation', marks: 2 }]),
    makeQ('q_24itc301_p10', dsa, 5, 'Binary Search Trace', 'Paragraph', 5, 'Easy', 'Apply', 'CO5',
      'Write iterative Binary Search pseudocode and trace the comparisons to search for key 42 in [8, 15, 23, 31, 42, 56, 70].',
      'Check mid indices: mid=3(31 < 42), mid=5(56 > 42), mid=4(42 == 42 found in 3 comparisons). Complexity O(log n).',
      [{ point: 'Iterative pseudocode', marks: 3 }, { point: 'Low/high/mid trace', marks: 2 }]),

    // 6 Essay 10M questions for 24ITC301
    makeQ('q_24itc301_e1', dsa, 1, 'Polynomial ADT', 'Essay', 10, 'Hard', 'Apply', 'CO1',
      'Design a singly linked list representation for two-variable polynomials and write an algorithm to add two polynomials in O(m + n) time.',
      'Define node(coeff, exp, next). Merge two sorted exponent lists in descending order, summing coefficients when exponents match.',
      [{ point: 'Node structure & representation', marks: 3 }, { point: 'Addition merge algorithm', marks: 5 }, { point: 'Complexity analysis', marks: 2 }]),
    makeQ('q_24itc301_e2', dsa, 2, 'Postfix Evaluation & Deque', 'Essay', 10, 'Medium', 'Apply', 'CO2',
      'Explain array and linked implementations of Double-Ended Queues (Deque) and write an algorithm to evaluate a multi-digit postfix expression.',
      'Support insertFront, insertRear, deleteFront, deleteRear in O(1) using circular array or doubly linked list; scan tokens pushing operands and applying operators.',
      [{ point: 'Deque operations & circular logic', marks: 5 }, { point: 'Postfix evaluation algorithm & trace', marks: 5 }]),
    makeQ('q_24itc301_e3', dsa, 3, 'AVL Tree Construction', 'Essay', 10, 'Hard', 'Apply', 'CO3',
      'Construct an AVL tree by inserting keys 45, 20, 65, 10, 30, 50, 70, 25, 28 sequentially, labeling every balance factor and rotation.',
      'Balanced up to 70; inserting 25 and 28 causes LR imbalance requiring a Left-Right double rotation to restore balance.',
      [{ point: 'Tree before imbalance', marks: 3 }, { point: 'Balance factor audit', marks: 3 }, { point: 'LR double rotation & final AVL tree', marks: 4 }]),
    makeQ('q_24itc301_e4', dsa, 4, 'Dijkstra Shortest Path', 'Essay', 10, 'Hard', 'Evaluate', 'CO4',
      'Write Dijkstra’s single-source shortest path algorithm using a priority queue, trace it on a 5-vertex graph, and prove why negative edges break it.',
      'Extract minimum tentative vertex u, relax outgoing edges. Greedy settlement invariant fails if a later negative edge lowers an already finalized vertex distance.',
      [{ point: 'Algorithm pseudocode', marks: 4 }, { point: '5-vertex distance table trace', marks: 4 }, { point: 'Negative weight counterexample', marks: 2 }]),
    makeQ('q_24itc301_e5', dsa, 5, 'Quick Sort vs Merge Sort', 'Essay', 10, 'Medium', 'Analyze', 'CO5',
      'Write the Hoare or Lomuto partitioning algorithm for Quick Sort, derive its best and worst-case recurrences, and compare it with Merge Sort.',
      'Partition runs in Θ(n). Best/Avg O(n log n); worst O(n^2) on skewed pivots. Quick Sort is in-place; Merge Sort is stable and external-memory friendly.',
      [{ point: 'Partition algorithm & trace', marks: 4 }, { point: 'Recurrence derivations', marks: 3 }, { point: 'Comparative matrix', marks: 3 }]),
    makeQ('q_24itc301_e6', dsa, 5, 'Double Hashing & Rehashing', 'Essay', 10, 'Hard', 'Evaluate', 'CO5',
      'Contrast Separate Chaining, Quadratic Probing, and Double Hashing in handling primary and secondary clustering, with load-factor rehashing guidelines.',
      'Linear probing suffers primary clustering; quadratic eliminates primary but retains secondary clustering; double hashing uses a second hash step eliminating both.',
      [{ point: 'Clustering mechanics explained', marks: 4 }, { point: 'Double hashing formula & trace', marks: 4 }, { point: 'Rehashing threshold strategy', marks: 2 }]),

    // === 24ITC302 DBMS (IT Core) ===
    makeQ('q_24itc302_1', dbms, 1, 'Three-Schema Architecture', 'ShortAnswer', 2, 'Easy', 'Remember', 'CO1',
      'List the three levels of ANSI/SPARC database architecture and state the purpose of logical data independence.',
      'External, Conceptual, and Internal levels. Logical data independence allows modifying the conceptual schema without rewriting external user views.',
      [{ point: 'Three schema levels', marks: 1 }, { point: 'Logical independence role', marks: 1 }]),
    makeQ('q_24itc302_2', dbms, 3, 'BCNF vs 3NF', 'Paragraph', 5, 'Medium', 'Analyze', 'CO3',
      'Differentiate between Third Normal Form (3NF) and Boyce-Codd Normal Form (BCNF) using a concrete relational schema.',
      '3NF permits X->A when A is prime; BCNF insists X is a superkey for all nontrivial dependencies. R(Student, Course, Instructor) shows 3NF without BCNF.',
      [{ point: 'Formal 3NF & BCNF rules', marks: 2 }, { point: 'Counterexample schema', marks: 3 }]),
    makeQ('q_24itc302_3', dbms, 4, 'Two-Phase Locking', 'Essay', 10, 'Hard', 'Evaluate', 'CO4',
      'Explain Strict Two-Phase Locking (Strict 2PL), prove how it guarantees conflict serializability, and show how it prevents cascading aborts.',
      'Growing phase acquires locks; shrinking releases only after commit/abort in Strict 2PL, preventing dirty reads and guaranteeing acyclic precedence graphs.',
      [{ point: 'Growing/shrinking phases', marks: 4 }, { point: 'Serializability proof', marks: 3 }, { point: 'Cascading abort prevention', marks: 3 }]),

    // === 24ITC601 Web Technology (IT Core) ===
    makeQ('q_24itc601_1', web, 1, 'HTTP Methods', 'ShortAnswer', 2, 'Easy', 'Understand', 'CO1',
      'Explain why HTTP GET and PUT are idempotent while HTTP POST is non-idempotent.',
      'Repeating an identical GET or PUT leaves server resource state unchanged, whereas repeated POST requests create multiple new records or side effects.',
      [{ point: 'Idempotency definition', marks: 1 }, { point: 'GET/PUT vs POST distinction', marks: 1 }]),
    makeQ('q_24itc601_2', web, 4, 'CORS & CSRF Defense', 'Paragraph', 5, 'Medium', 'Analyze', 'CO4',
      'How do SameSite cookies and CSRF tokens protect stateful web applications against Cross-Site Request Forgery?',
      'SameSite=Lax/Strict restricts cross-origin cookie transmission; synchronizer CSRF tokens validate origin intent on state-changing requests.',
      [{ point: 'SameSite cookie behavior', marks: 2 }, { point: 'Synchronizer token check', marks: 3 }]),

    // === 24ITE501 Machine Learning (IT Elective - 60M: 1M MCQ, 2M Short, 10M Essay) ===
    makeQ('q_24ite501_m1', ml, 1, 'Bias-Variance Tradeoff', 'MCQ', 1, 'Easy', 'Understand', 'CO1',
      'Which condition typically indicates high variance (overfitting) in a supervised model?',
      'High training accuracy paired with low validation accuracy.',
      [{ point: 'Correct MCQ selection', marks: 1 }],
      {
        mcqOptions: [
          'High training error and high test error',
          'Low training error and high test error',
          'Low training error and low test error',
          'High bias across all polynomial degrees',
        ],
        correctOption: 'Low training error and high test error',
      }),
    makeQ('q_24ite501_m2', ml, 2, 'L1 Regularization', 'MCQ', 1, 'Medium', 'Remember', 'CO2',
      'Which regularization penalty drives irrelevant feature weights to exact zero?',
      'L1 (Lasso) regularization.',
      [{ point: 'Correct MCQ selection', marks: 1 }],
      {
        mcqOptions: ['L1 (Lasso)', 'L2 (Ridge)', 'Dropout', 'Batch Normalization'],
        correctOption: 'L1 (Lasso)',
      }),
    makeQ('q_24ite501_s1', ml, 3, 'SVM Margin', 'ShortAnswer', 2, 'Medium', 'Understand', 'CO3',
      'What are support vectors in a Support Vector Machine classifier?',
      'Data points closest to the separating hyperplane that define the maximum-margin decision boundary.',
      [{ point: 'Boundary-defining points', marks: 2 }]),
    makeQ('q_24ite501_e1', ml, 2, 'Regularization Diagnosis', 'Essay', 10, 'Hard', 'Create', 'CO2',
      'A placement prediction model scores 98% on training data and 64% on validation data across 120 features. Diagnose the error regime and formulate L1/L2 remedies.',
      'Diagnose overfitting (high variance). Formulate Ridge (λ∑w^2) shrinkage and Lasso (λ∑|w|) sparsity with cross-validated λ.',
      [{ point: 'Variance diagnosis', marks: 2 }, { point: 'L1 & L2 math formulations', marks: 5 }, { point: 'Sparsity comparison', marks: 3 }]),

    // === 24ITP501 DBMS Lab (IT Practical - 50M: 25M Problems) ===
    makeQ('q_24itp501_1', dbmsLab, 2, 'Hospital Relational Queries', 'Problem', 25, 'Medium', 'Apply', 'CO2',
      'Create normalized tables for Patient, Doctor, and Appointment with primary/foreign keys. Write SQL queries for monthly doctor revenue, unvisited patients, and a trigger preventing double-booked time slots.',
      'Includes DDL constraints, GROUP BY SUM revenue join, LEFT JOIN IS NULL unvisited filter, and BEFORE INSERT trigger checking overlapping slot timestamps.',
      [{ point: 'DDL schema & constraints', marks: 8 }, { point: 'Aggregate & outer join queries', marks: 9 }, { point: 'Double-booking trigger', marks: 8 }]),
    makeQ('q_24itp501_2', dbmsLab, 3, 'Payroll Stored Procedure', 'Problem', 25, 'Hard', 'Create', 'CO3',
      'Design an Employee Payroll schema and implement a PL/SQL stored procedure with cursor iteration to compute HRA, DA, tax slabs, and log net pay into a Salary_Audit table.',
      'Cursor iterates active employees, applies conditional slab logic, updates payroll table, and inserts timestamped audit trail rows inside an exception-safe block.',
      [{ point: 'Schema & sample records', marks: 6 }, { point: 'Cursor & tax slab calculation', marks: 12 }, { point: 'Exception handling & audit log', marks: 7 }]),

    // === CS Department Questions ===
    makeQ('q_24csc301_1', py, 2, 'Python Generators', 'ShortAnswer', 2, 'Medium', 'Understand', 'CO2',
      'How does the yield keyword differ from return inside a Python function?',
      'return terminates the function and sends back a value; yield suspends execution, preserving local state to produce a lazy iterator sequence.',
      [{ point: 'State suspension behavior', marks: 1 }, { point: 'Lazy memory efficiency', marks: 1 }]),
    makeQ('q_24csc402_1', os, 3, 'Banker Deadlock Avoidance', 'Paragraph', 5, 'Hard', 'Apply', 'CO3',
      'Explain the Safety Algorithm in Banker’s Deadlock Avoidance and distinguish between deadlock prevention and deadlock avoidance.',
      'Safety algorithm simulates granting Need[i] <= Work repeatedly to find a safe sequence; prevention blocks a Coffman condition statically while avoidance checks dynamic resource state.',
      [{ point: 'Safety sequence steps', marks: 3 }, { point: 'Prevention vs avoidance', marks: 2 }]),
    makeQ('q_24cse501_1', cyber, 4, 'SQL Injection Defense', 'ShortAnswer', 2, 'Easy', 'Apply', 'CO4',
      'Why do parameterized queries prevent SQL injection attacks compared to string concatenation?',
      'Database drivers bind parameters strictly as literal data values outside the parsed SQL command grammar, preventing injected syntax from altering query structure.',
      [{ point: 'Data vs code separation', marks: 2 }]),

    // === CM (Commerce) Department Questions ===
    makeQ('q_24cmc101_1', fa, 4, 'Depreciation Methods', 'Paragraph', 5, 'Medium', 'Analyze', 'CO4',
      'Compare the Straight-Line Method and Written-Down Value Method of depreciation with respect to annual charge and tax treatment.',
      'Straight-line charges fixed depreciation on original cost; WDV applies a constant percentage on reducing book value, yielding higher early-year charges aligned with Income Tax rules.',
      [{ point: 'Formula & annual pattern', marks: 3 }, { point: 'Suitability & tax impact', marks: 2 }]),
    makeQ('q_24cmc201_1', bl, 1, 'Void vs Voidable Contract', 'ShortAnswer', 2, 'Easy', 'Understand', 'CO1',
      'Differentiate between a void agreement and a voidable contract under the Indian Contract Act.',
      'A void agreement has no legal enforceability from inception; a voidable contract is valid unless rescinded at the option of the aggrieved party.',
      [{ point: 'Enforceability distinction', marks: 2 }]),
    makeQ('q_24cmc301_1', ca, 5, 'Break-Even Analysis', 'Paragraph', 5, 'Medium', 'Apply', 'CO5',
      'Given Fixed Cost = ₹1,20,000, Selling Price = ₹80/unit, and Variable Cost = ₹50/unit, compute the P/V Ratio and Break-Even Point in units and rupees.',
      'Contribution = 80 - 50 = ₹30. P/V Ratio = (30/80)*100 = 37.5%. BEP (units) = 120000/30 = 4,000 units; BEP (₹) = ₹3,20,000.',
      [{ point: 'Contribution & P/V ratio', marks: 2 }, { point: 'BEP in units and value', marks: 3 }]),

    // === MA (Mathematics) Department Questions (Unicode Math Symbols) ===
    makeQ('q_24mac101_1', calc, 4, 'Gamma Function', 'Paragraph', 5, 'Medium', 'Apply', 'CO4',
      'Evaluate the improper integral ∫₀^∞ x⁴ e^(-x) dx using the Gamma function property Γ(n + 1) = n!.',
      'By definition Γ(n) = ∫₀^∞ x^(n-1) e^(-x) dx. Setting n - 1 = 4 gives n = 5, so integral = Γ(5) = 4! = 24.',
      [{ point: 'Gamma integral identity', marks: 2 }, { point: 'Substitution & factorial value 24', marks: 3 }],
      { equationLatex: '∫₀^∞ x⁴ e^(-x) dx = Γ(5) = 4! = 24' }),
    makeQ('q_24mac201_1', linalg, 4, 'Eigenvalues & Trace', 'ShortAnswer', 2, 'Easy', 'Remember', 'CO4',
      'If a 3×3 matrix A has eigenvalues λ₁ = 2, λ₂ = -1, and λ₃ = 5, find tr(A) and det(A).',
      'Trace tr(A) = ∑λᵢ = 2 + (-1) + 5 = 6. Determinant det(A) = ∏λᵢ = 2 × (-1) × 5 = -10.',
      [{ point: 'Trace sum = 6', marks: 1 }, { point: 'Determinant product = -10', marks: 1 }],
      { equationLatex: 'tr(A) = 6, det(A) = -10' }),

    // === LN (Common Languages) Questions — Tamil, English & Hindi Unicode ===
    makeQ('q_24lna101_t1', tamil, 2, 'திருக்குறள் - அன்புடைமை', 'Paragraph', 5, 'Medium', 'Understand', 'CO2',
      'திருக்குறளின் "அன்புடைமை" அதிகாரம் உணர்த்தும் வாழ்வியல் அறநெறிகளைச் சான்றுகளுடன் விளக்குக.',
      'அன்பிலார் எல்லாம் தமக்குரியர் அன்புடையார் என்பும் உரியர் பிறர்க்கு என்ற குறளின் வழியே, பிறர் நலன் பேணும் அன்பே உயிர்நிலை எனத் திருவள்ளுவர் வலியுறுத்துகிறார்.',
      [{ point: 'குறள் மேற்கோள்', marks: 2 }, { point: 'அறநெறி விளக்கம்', marks: 3 }]),
    makeQ('q_24lna101_t2', tamil, 4, 'புணர்ச்சி விதிகள்', 'MCQ', 1, 'Easy', 'Remember', 'CO4',
      '"தமிழ் + அமுது" என்பது எவ்வாறு புணரும்?',
      'தமிழமுது (உடல்மேல் உயிர்வந்து ஒன்றுவது இயல்பே).',
      [{ point: 'சரியான விடை', marks: 1 }],
      {
        mcqOptions: ['தமிழ்அமுது', 'தமிழமுது', 'தமிளமுது', 'தமிழ்ளமுது'],
        correctOption: 'தமிழமுது',
      }),
    makeQ('q_24lna102_e1', eng, 5, 'Precis & Formal Tone', 'ShortAnswer', 2, 'Easy', 'Understand', 'CO5',
      'State two key differences between an executive summary and a precis in academic writing.',
      'A precis condenses the original passage strictly in third person without adding external commentary, whereas an executive summary highlights conclusions and recommendations.',
      [{ point: 'Third-person condensation rule', marks: 1 }, { point: 'Actionable summary distinction', marks: 1 }]),
    makeQ('q_24lna103_h1', hindi, 1, 'कबीर की सामाजिक चेतना', 'Paragraph', 5, 'Medium', 'Analyze', 'CO1',
      'कबीरदास के दोहों में निहित सामाजिक समरसता और आडंबर-विरोध के संदेश को स्पष्ट कीजिए।',
      'कबीरदास ने जाति-पाति और बाह्याडंबर का खंडन करते हुए प्रेम, सत्य और मानवतावादी समानता का संदेश दिया ("ढाई आखर प्रेम का, पढ़े सो पंडित होय")।',
      [{ point: 'प्रमुख दोहे का उल्लेख', marks: 2 }, { point: 'सामाजिक समरसता विश्लेषण', marks: 3 }]),
    makeQ('q_24lna103_h2', hindi, 4, 'संधि विच्छेद', 'MCQ', 1, 'Easy', 'Remember', 'CO4',
      '"विद्यालय" शब्द का सही संधि-विच्छेद चुनिए।',
      'विद्या + आलय (दीर्घ स्वर संधि)।',
      [{ point: 'सही विकल्प', marks: 1 }],
      {
        mcqOptions: ['विद् + आलय', 'विद्या + आलय', 'विद्य + आलय', 'विद्या + लय'],
        correctOption: 'विद्या + आलय',
      }),
    makeQ('q_24itc302_diag1', dbms, 1, 'ER Diagram Cardinality', 'DiagramBased', 5, 'Medium', 'Analyze', 'CO1',
      'Draw an Entity-Relationship (ER) diagram for a College Course Registration system showing weak entities, composite attributes, and M:N enrollment cardinality.',
      'Student and Course form an M:N Enrolls relationship with semester/grade attributes; Classroom or ExamSlot can be modeled with total participation and primary keys underlined.',
      [{ point: 'Entities & attributes with keys', marks: 2 }, { point: 'Cardinality & participation notation', marks: 3 }]),
    makeQ('q_24mac101_proof1', calc, 2, 'Lagrange Mean Value Theorem', 'ProofDerivation', 5, 'Medium', 'Evaluate', 'CO2',
      'State and prove Lagrange’s Mean Value Theorem for a function f(x) continuous on [a, b] and differentiable on (a, b).',
      'Construct auxiliary function g(x) = f(x) - kx with g(a) = g(b), apply Rolle’s theorem on [a, b] to obtain c ∈ (a, b) with f′(c) = (f(b) - f(a)) / (b - a).',
      [{ point: 'Statement & continuity conditions', marks: 2 }, { point: 'Auxiliary function & Rolle proof', marks: 3 }],
      { equationLatex: 'f′(c) = [f(b) - f(a)] / (b - a), c ∈ (a, b)' }),
    makeQ('q_24lna102_comp1', eng, 1, 'Reading Comprehension & Inference', 'Comprehension', 5, 'Medium', 'Analyze', 'CO1',
      'Read an academic passage on digital literacy and answer: (a) Identify the central thesis, (b) Explain two supporting arguments, (c) Supply an appropriate title.',
      'Award marks for accurate thesis extraction in own words, two concise textual inferences, and a relevant formal title.',
      [{ point: 'Central thesis', marks: 2 }, { point: 'Two supporting arguments', marks: 2 }, { point: 'Suitable title', marks: 1 }]),
  ];

  // Build 1 Approved paper in IT using blind confidential Paper Code (no Set A/B/C shown)
  const papers: Paper[] = [
    {
      id: 'paper_24itc301_approved',
      title: '24ITC301 Data Structures — Semester Exam (HC-301A-7K9M)',
      blueprintId: 'bp_24itc301',
      deptCode: 'IT',
      subjectId: dsa.id,
      subjectCode: dsa.code,
      subjectName: dsa.name,
      syllabusCode: dsa.syllabusCode,
      programme: 'UG',
      degree: 'B.Tech IT',
      semester: 3,
      regulation: 'R2024',
      academicYear: '2025-2026',
      examType: 'Semester Exam',
      examMonthYear: 'April / May 2026',
      duration: '3 Hours',
      maxMarks: 75,
      setCode: 'Set A',
      paperCode: 'HC-301A-7K9M',
      qrPayload: 'HINDUSTAN-QAPGS|CODE:HC-301A-7K9M|SUB:24ITC301|EXAM:Semester Exam|SESS:April / May 2026|VER:v1',
      instructions: [
        'Answer ALL questions in Part A (10 × 2 = 20 Marks).',
        'Answer ONE question from each Either/Or pair in Part B (5 × 5 = 25 Marks).',
        'Answer ANY THREE questions in Part C (3 × 10 = 30 Marks).',
      ],
      generationMode: 'Automatic',
      status: 'Approved',
      reviewRemarks: 'Full 75-mark Core blueprint verified across Units 1–5.',
      version: 1,
      watermarkText: 'CONFIDENTIAL',
      createdBy: 'demo_faculty_1',
      createdByName: 'Prof. R. Aravind Kumar',
      approvedBy: 'demo_hod_1',
      approvedByName: 'Dr. S. Priya Dharshini',
      downloadCount: 1,
      sections: [
        {
          part: 'A',
          label: 'Short Answer Questions (Answer All)',
          choiceMode: 'Answer All',
          questionsToAnswer: 10,
          marksEach: 2,
          totalMarks: 20,
          questions: questions.slice(0, 10).map((q, idx) => ({
            questionId: q.id,
            questionNo: String(idx + 1),
            unitNo: q.unitNo,
            topic: q.topic,
            questionType: q.questionType,
            questionText: q.questionText,
            marks: 2,
            difficulty: q.difficulty,
            bloomLevel: q.bloomLevel,
            coCode: q.coCode,
            modelAnswer: q.modelAnswer,
            markSplit: q.markSplit,
          })),
        },
        {
          part: 'B',
          label: 'Paragraph Questions (5 Either / Or Pairs)',
          choiceMode: 'Either / Or',
          questionsToAnswer: 5,
          marksEach: 5,
          totalMarks: 25,
          questions: [0, 1, 2, 3, 4].flatMap((pairIdx) => {
            const qA = questions[10 + pairIdx * 2];
            const qB = questions[10 + pairIdx * 2 + 1];
            const qNo = String(11 + pairIdx);
            return [
              {
                questionId: qA.id,
                questionNo: qNo,
                subLabel: 'a',
                isOrAlternative: false,
                unitNo: qA.unitNo,
                topic: qA.topic,
                questionType: qA.questionType,
                questionText: qA.questionText,
                marks: 5,
                difficulty: qA.difficulty,
                bloomLevel: qA.bloomLevel,
                coCode: qA.coCode,
                modelAnswer: qA.modelAnswer,
                markSplit: qA.markSplit,
              },
              {
                questionId: qB.id,
                questionNo: qNo,
                subLabel: 'b',
                isOrAlternative: true,
                unitNo: qB.unitNo,
                topic: qB.topic,
                questionType: qB.questionType,
                questionText: qB.questionText,
                marks: 5,
                difficulty: qB.difficulty,
                bloomLevel: qB.bloomLevel,
                coCode: qB.coCode,
                modelAnswer: qB.modelAnswer,
                markSplit: qB.markSplit,
              },
            ];
          }),
        },
        {
          part: 'C',
          label: 'Essay Questions (Any 3 of 5)',
          choiceMode: 'Any N of M',
          questionsToAnswer: 3,
          marksEach: 10,
          totalMarks: 30,
          questions: questions.slice(20, 25).map((q, idx) => ({
            questionId: q.id,
            questionNo: String(16 + idx),
            unitNo: q.unitNo,
            topic: q.topic,
            questionType: q.questionType,
            questionText: q.questionText,
            marks: 10,
            difficulty: q.difficulty,
            bloomLevel: q.bloomLevel,
            coCode: q.coCode,
            modelAnswer: q.modelAnswer,
            markSplit: q.markSplit,
          })),
        },
      ],
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'log_init_1',
      deptCode: 'IT',
      entityType: 'paper',
      entityId: 'paper_24itc301_approved',
      entityTitle: '24ITC301 Data Structures — Semester Exam (HC-301A-7K9M)',
      action: 'Paper Approved',
      remarks: 'Full 75-mark Core blueprint verified across Units 1–5.',
      actorUid: 'demo_hod_1',
      actorName: 'Dr. S. Priya Dharshini',
      actorRole: 'hod',
    },
    {
      id: 'log_init_2',
      deptCode: 'IT',
      entityType: 'subject',
      entityId: 'sub_24itc302',
      entityTitle: '24ITC302 Database Management Systems (SYL-24ITC302-R24)',
      action: 'Syllabus Locked',
      remarks: 'Approved for R2024 Semester III',
      actorUid: 'demo_hod_1',
      actorName: 'Dr. S. Priya Dharshini',
      actorRole: 'hod',
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif_init_1',
      deptCode: 'IT',
      recipientUid: '',
      targetRole: 'exam_cell',
      title: 'Approved paper ready: 24ITC301 (HC-301A-7K9M)',
      message: '75M Core Semester Exam approved by IT HOD and ready for printing.',
      category: 'approval',
      relatedId: 'paper_24itc301_approved',
      isRead: false,
      createdBy: 'demo_hod_1',
    },
    {
      id: 'notif_init_2',
      deptCode: 'IT',
      recipientUid: '',
      targetRole: 'hod',
      title: 'Multi-department catalog active',
      message: '16 subjects across IT, CS, CM, MA, and Common Languages (LN) initialized.',
      category: 'announcement',
      isRead: false,
      createdBy: 'demo_admin_1',
    },
  ];

  const staffCredentials: Record<string, string> = {};
  for (const acc of DEMO_ACCOUNTS) {
    staffCredentials[acc.uid] = acc.password;
  }

  return {
    departments: DEPARTMENTS,
    permissionMatrix: DEFAULT_PERMISSION_MATRIX,
    staffList,
    staffCredentials,
    subjects,
    questions,
    blueprints,
    papers,
    auditLogs,
    notifications,
  };
}

export function loadDemoState(): DemoStoreState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStoreState;
      if (
        parsed &&
        Array.isArray(parsed.subjects) &&
        Array.isArray(parsed.departments) &&
        parsed.permissionMatrix
      ) {
        return parsed;
      }
    }
  } catch {
    // ignore storage parse failure
  }
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}

export function saveDemoState(state: DemoStoreState): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota error
  }
}

export function resetDemoState(): DemoStoreState {
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}

export function createBlankDemoState(prev?: DemoStoreState | null): DemoStoreState {
  const baseStaff =
    prev?.staffList && prev.staffList.length > 0
      ? prev.staffList.map((u) => ({ ...u, assignedSubjectIds: [] }))
      : DEMO_ACCOUNTS.map((acc) => ({
          uid: acc.uid,
          displayName: acc.displayName,
          email: acc.email,
          role: acc.role,
          designation: acc.designation,
          departmentCode: acc.departmentCode,
          department: acc.department,
          assignedSubjectIds: [],
          status: 'active' as const,
        }));

  const staffCredentials: Record<string, string> = prev?.staffCredentials
    ? { ...prev.staffCredentials }
    : {};
  for (const acc of DEMO_ACCOUNTS) {
    if (!staffCredentials[acc.uid]) {
      staffCredentials[acc.uid] = acc.password;
    }
  }

  const blank: DemoStoreState = {
    departments: prev?.departments?.length ? prev.departments : DEPARTMENTS,
    permissionMatrix: prev?.permissionMatrix || DEFAULT_PERMISSION_MATRIX,
    staffList: baseStaff,
    staffCredentials,
    subjects: [],
    questions: [],
    blueprints: [],
    papers: [],
    auditLogs: [],
    notifications: [],
  };
  saveDemoState(blank);
  return blank;
}

export function clearDemoPapersOnly(prev: DemoStoreState): DemoStoreState {
  const next: DemoStoreState = {
    ...prev,
    questions: prev.questions.map((q) => ({
      ...q,
      usageCount: 0,
      lastUsedAt: undefined,
    })),
    papers: [],
  };
  saveDemoState(next);
  return next;
}

