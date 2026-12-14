import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  FileCheck2,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AnalyticsAndStaff } from './components/AnalyticsAndStaff';
import { DepartmentSetup } from './components/DepartmentSetup';
import { LoginScreen } from './components/LoginScreen';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PaperGeneratorStudio } from './components/PaperGeneratorStudio';
import { QuestionBankStudio } from './components/QuestionBankStudio';
import { ReviewAndPapers } from './components/ReviewAndPapers';
import {
  authenticateDemoCredential,
  DEMO_ACCOUNTS,
  loadDemoState,
  resetDemoState,
  saveDemoState,
  type DemoAccount,
  type DemoStoreState,
} from './lib/demoData';
import {
  auth,
  db,
  generateDocId,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { canAccessTab, ROLE_DEFINITIONS, TAB_LABELS } from './lib/rbac';
import { seedHindustanItStarterData } from './lib/seedData';
import type {
  AuditLog,
  Blueprint,
  CourseOutcome,
  NotificationItem,
  Paper,
  Question,
  Subject,
  SyllabusUnit,
  UserProfile,
  UserRole,
  WorkspaceTab,
} from './types/qapgs';

const BOOTSTRAP_ADMIN_EMAIL = 'muthaiya.cbe@gmail.com';
const DEMO_UID_STORAGE_KEY = 'hindustan_it_qapgs_demo_uid';

const TAB_ICONS: Record<WorkspaceTab, React.ReactNode> = {
  overview: <LayoutDashboard className="w-4 h-4" />,
  department: <BookOpen className="w-4 h-4" />,
  question_bank: <FolderKanban className="w-4 h-4" />,
  paper_generator: <FilePlus2 className="w-4 h-4" />,
  reviews_papers: <FileCheck2 className="w-4 h-4" />,
  analytics_admin: <BarChart3 className="w-4 h-4" />,
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoStore, setDemoStore] = useState<DemoStoreState | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const effectiveRole: UserRole =
    profile?.role === 'admin' && previewRole
      ? previewRole
      : profile?.role || 'faculty';

  useEffect(() => {
    testConnection();
  }, []);

  const syncVisibleDemoData = useCallback(
    (store: DemoStoreState, userProf: UserProfile) => {
      const role = userProf.role;
      const visibleNotifs = store.notifications.filter(
        (n) =>
          role === 'admin' ||
          n.targetRole === 'all' ||
          n.targetRole === role ||
          n.recipientUid === userProf.uid
      );
      setNotifications(visibleNotifs);

      if (role === 'exam_cell') {
        setSubjects([]);
        setQuestions([]);
        setBlueprints([]);
        setPapers(
          store.papers.filter(
            (p) =>
              p.status === 'Approved' ||
              p.status === 'Finalized' ||
              p.status === 'Printed'
          )
        );
        setStaffList([]);
        setAuditLogs([]);
        return;
      }

      if (role === 'admin' || role === 'hod') {
        setSubjects(store.subjects);
        setQuestions(store.questions);
        setBlueprints(store.blueprints);
        setPapers(store.papers);
        setStaffList(store.staffList);
        setAuditLogs(store.auditLogs);
        return;
      }

      // Faculty scoped view
      const assignedSubs = store.subjects.filter((s) =>
        s.assignedFacultyIds.includes(userProf.uid)
      );
      const assignedSubIds = new Set(assignedSubs.map((s) => s.id));
      setSubjects(assignedSubs);
      setBlueprints(store.blueprints);
      setQuestions(
        store.questions.filter(
          (q) => q.createdBy === userProf.uid || assignedSubIds.has(q.subjectId)
        )
      );
      setPapers(
        store.papers.filter(
          (p) => p.createdBy === userProf.uid || assignedSubIds.has(p.subjectId)
        )
      );
      setStaffList([]);
      setAuditLogs([]);
    },
    []
  );

  const commitDemoStore = useCallback(
    (nextStore: DemoStoreState, activeProf?: UserProfile) => {
      saveDemoState(nextStore);
      setDemoStore(nextStore);
      const targetProf = activeProf || profile;
      if (targetProf) {
        const latestProf =
          nextStore.staffList.find((s) => s.uid === targetProf.uid) || targetProf;
        setProfile(latestProf);
        syncVisibleDemoData(nextStore, latestProf);
      }
    },
    [profile, syncVisibleDemoData]
  );

  const enterDemoSession = useCallback(
    (account: DemoAccount) => {
      const store = loadDemoState();
      const matchedStaff = store.staffList.find((s) => s.uid === account.uid) || {
        uid: account.uid,
        displayName: account.displayName,
        email: account.email,
        role: account.role,
        designation: account.designation,
        department: 'Information Technology',
        assignedSubjectIds: account.assignedSubjectIds,
        status: 'active',
      };
      localStorage.setItem(DEMO_UID_STORAGE_KEY, account.uid);
      setIsDemoMode(true);
      setDemoStore(store);
      setProfile(matchedStaff);
      setPreviewRole(null);
      setAuthError(null);
      setActiveTab('overview');
      syncVisibleDemoData(store, matchedStaff);
    },
    [syncVisibleDemoData]
  );

  const loadWorkspaceData = useCallback(async (userProf: UserProfile) => {
    if (userProf.status !== 'active') return;
    setLoadingData(true);
    try {
      const role = userProf.role;

      try {
        const notifSnap = await getDocs(
          query(
            collection(db, 'notifications'),
            where('targetRole', 'in', ['all', role]),
            limit(30)
          )
        );
        setNotifications(notifSnap.docs.map((d) => d.data() as NotificationItem));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'notifications');
      }

      if (role === 'exam_cell') {
        try {
          const papersSnap = await getDocs(
            query(
              collection(db, 'papers'),
              where('status', 'in', ['Approved', 'Finalized', 'Printed']),
              limit(80)
            )
          );
          setPapers(papersSnap.docs.map((d) => d.data() as Paper));
          setSubjects([]);
          setQuestions([]);
          setBlueprints([]);
          setStaffList([]);
          setAuditLogs([]);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'papers');
        }
        return;
      }

      if (role === 'admin' || role === 'hod') {
        try {
          const [subSnap, qSnap, bpSnap, pSnap, uSnap, logSnap] = await Promise.all([
            getDocs(query(collection(db, 'subjects'), limit(80))),
            getDocs(query(collection(db, 'questions'), limit(200))),
            getDocs(query(collection(db, 'blueprints'), limit(50))),
            getDocs(query(collection(db, 'papers'), limit(100))),
            getDocs(query(collection(db, 'users'), limit(100))),
            getDocs(
              query(
                collection(db, 'auditLogs'),
                orderBy('timestamp', 'desc'),
                limit(60)
              )
            ),
          ]);
          setSubjects(subSnap.docs.map((d) => d.data() as Subject));
          setQuestions(qSnap.docs.map((d) => d.data() as Question));
          setBlueprints(bpSnap.docs.map((d) => d.data() as Blueprint));
          setPapers(pSnap.docs.map((d) => d.data() as Paper));
          setStaffList(uSnap.docs.map((d) => d.data() as UserProfile));
          setAuditLogs(logSnap.docs.map((d) => d.data() as AuditLog));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'department-collections');
        }
      } else {
        try {
          const [subSnap, bpSnap, myQSnap, myPSnap] = await Promise.all([
            getDocs(
              query(
                collection(db, 'subjects'),
                where('assignedFacultyIds', 'array-contains', userProf.uid),
                limit(30)
              )
            ),
            getDocs(query(collection(db, 'blueprints'), limit(40))),
            getDocs(
              query(
                collection(db, 'questions'),
                where('createdBy', '==', userProf.uid),
                limit(150)
              )
            ),
            getDocs(
              query(
                collection(db, 'papers'),
                where('createdBy', '==', userProf.uid),
                limit(80)
              )
            ),
          ]);
          setSubjects(subSnap.docs.map((d) => d.data() as Subject));
          setBlueprints(bpSnap.docs.map((d) => d.data() as Blueprint));
          setQuestions(myQSnap.docs.map((d) => d.data() as Question));
          setPapers(myPSnap.docs.map((d) => d.data() as Paper));
          setStaffList([]);
          setAuditLogs([]);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'faculty-collections');
        }
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const savedDemoUid = localStorage.getItem(DEMO_UID_STORAGE_KEY);
    if (savedDemoUid) {
      const demoAcc = DEMO_ACCOUNTS.find((a) => a.uid === savedDemoUid);
      if (demoAcc) {
        enterDemoSession(demoAcc);
        setAuthReady(true);
      }
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        if (!localStorage.getItem(DEMO_UID_STORAGE_KEY)) {
          setProfile(null);
        }
        setAuthReady(true);
        return;
      }

      localStorage.removeItem(DEMO_UID_STORAGE_KEY);
      setIsDemoMode(false);
      setDemoStore(null);

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        let snap = await getDoc(userRef);
        if (!snap.exists()) {
          const email = (fbUser.email || '').toLowerCase();
          const initialRole: UserRole =
            email === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : 'faculty';
          const newProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
            uid: fbUser.uid,
            displayName: fbUser.displayName || email.split('@')[0] || 'IT Staff',
            email,
            role: initialRole,
            designation:
              initialRole === 'admin' ? 'QAPGS Coordinator' : 'Assistant Professor',
            department: 'Information Technology',
            assignedSubjectIds: [],
            status: 'active',
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          snap = await getDoc(userRef);
        }

        const loadedProfile = snap.data() as UserProfile;
        setProfile(loadedProfile);
        setAuthReady(true);
        await loadWorkspaceData(loadedProfile);
      } catch (err) {
        setAuthReady(true);
        handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
      }
    });

    return unsub;
  }, [enterDemoSession, loadWorkspaceData]);

  function handleDemoLogin(identifier: string, password: string) {
    const matched = authenticateDemoCredential(identifier, password);
    if (!matched) {
      setAuthError(
        'Invalid demo credentials. Try admin@hindustan.edu, hod@hindustan.edu, faculty@hindustan.edu, or examcell@hindustan.edu with password "demo123".'
      );
      return;
    }
    enterDemoSession(matched);
  }

  function handleQuickDemoLogin(account: DemoAccount) {
    enterDemoSession(account);
  }

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not complete Google Sign-In.'
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    if (isDemoMode) {
      localStorage.removeItem(DEMO_UID_STORAGE_KEY);
      setIsDemoMode(false);
      setDemoStore(null);
      setProfile(null);
      setPreviewRole(null);
      setActiveTab('overview');
      return;
    }
    await signOut(auth);
    setProfile(null);
    setPreviewRole(null);
    setActiveTab('overview');
  }

  function handleResetDemo() {
    if (!isDemoMode || !profile) return;
    const fresh = resetDemoState();
    commitDemoStore(fresh, profile);
  }

  async function appendAuditLog(
    entityType: AuditLog['entityType'],
    entityId: string,
    entityTitle: string,
    action: string,
    remarks: string
  ) {
    if (!profile) return;
    const id = generateDocId('log');
    if (isDemoMode && demoStore) {
      const logItem: AuditLog = {
        id,
        entityType,
        entityId,
        entityTitle: entityTitle.slice(0, 190),
        action: action.slice(0, 75),
        remarks: remarks.slice(0, 950),
        actorUid: profile.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
      };
      commitDemoStore({
        ...demoStore,
        auditLogs: [logItem, ...demoStore.auditLogs],
      });
      return;
    }

    try {
      await setDoc(doc(db, 'auditLogs', id), {
        id,
        entityType,
        entityId,
        entityTitle: entityTitle.slice(0, 190),
        action: action.slice(0, 75),
        remarks: remarks.slice(0, 950),
        actorUid: profile.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        timestamp: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
    }
  }

  async function pushNotification(
    targetRole: NotificationItem['targetRole'],
    title: string,
    message: string,
    category: NotificationItem['category'],
    relatedId?: string
  ) {
    if (!profile) return;
    const id = generateDocId('notif');
    if (isDemoMode && demoStore) {
      const nItem: NotificationItem = {
        id,
        recipientUid: '',
        targetRole,
        title: title.slice(0, 150),
        message: message.slice(0, 580),
        category,
        ...(relatedId ? { relatedId } : {}),
        isRead: false,
        createdBy: profile.uid,
      };
      commitDemoStore({
        ...demoStore,
        notifications: [nItem, ...demoStore.notifications],
      });
      return;
    }

    try {
      await setDoc(doc(db, 'notifications', id), {
        id,
        recipientUid: '',
        targetRole,
        title: title.slice(0, 150),
        message: message.slice(0, 580),
        category,
        ...(relatedId ? { relatedId } : {}),
        isRead: false,
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
    }
  }

  async function handleSeedStarterData() {
    if (!profile) return;
    if (isDemoMode) {
      handleResetDemo();
      return;
    }
    setSeeding(true);
    try {
      await seedHindustanItStarterData(profile);
      await appendAuditLog(
        'subject',
        'starter_catalog',
        'Hindustan IT Starter Catalog',
        'Initialized Starter Data',
        'Seeded 3 IT subjects, 3 blueprints, and 14 approved questions.'
      );
      await loadWorkspaceData(profile);
    } finally {
      setSeeding(false);
    }
  }

  async function handleMarkNotificationRead(notifId: string) {
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        notifications: demoStore.notifications.map((n) =>
          n.id === notifId ? { ...n, isRead: true } : n
        ),
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
      setNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, isRead: true } : n))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  }

  async function handleSaveSubject(
    sub: Omit<Subject, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      const nextSubjects = isNew
        ? [...demoStore.subjects, sub]
        : demoStore.subjects.map((s) => (s.id === sub.id ? sub : s));
      commitDemoStore({ ...demoStore, subjects: nextSubjects });
      return;
    }

    try {
      if (isNew) {
        await setDoc(doc(db, 'subjects', sub.id), {
          ...sub,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await appendAuditLog(
          'subject',
          sub.id,
          `${sub.code} ${sub.name}`,
          'Subject Created',
          `${sub.degree} Sem ${sub.semester}`
        );
      } else {
        await updateDoc(doc(db, 'subjects', sub.id), {
          code: sub.code,
          name: sub.name,
          programme: sub.programme,
          degree: sub.degree,
          semester: sub.semester,
          regulation: sub.regulation,
          credits: sub.credits,
          subjectType: sub.subjectType,
          academicYear: sub.academicYear,
          assignedFacultyIds: sub.assignedFacultyIds,
          syllabusLocked: sub.syllabusLocked,
          courseOutcomes: sub.courseOutcomes,
          units: sub.units,
          minQuestionThreshold: sub.minQuestionThreshold,
          status: sub.status,
          updatedAt: serverTimestamp(),
        });
      }
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `subjects/${sub.id}`);
    }
  }

  async function handleToggleSyllabusLock(sub: Subject) {
    if (!profile) return;
    const nextLock = !sub.syllabusLocked;
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        subjects: demoStore.subjects.map((s) =>
          s.id === sub.id ? { ...s, syllabusLocked: nextLock } : s
        ),
        auditLogs: [
          {
            id: generateDocId('log'),
            entityType: 'subject',
            entityId: sub.id,
            entityTitle: `${sub.code} ${sub.name}`,
            action: nextLock ? 'Syllabus Locked' : 'Syllabus Unlocked',
            remarks: nextLock ? 'Finalized by HOD/Admin' : 'Reopened for updates',
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          },
          ...demoStore.auditLogs,
        ],
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'subjects', sub.id), {
        syllabusLocked: nextLock,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(
        'subject',
        sub.id,
        `${sub.code} ${sub.name}`,
        nextLock ? 'Syllabus Locked' : 'Syllabus Unlocked',
        nextLock ? 'Finalized by HOD/Admin' : 'Reopened for faculty updates'
      );
      setSubjects((prev) =>
        prev.map((s) => (s.id === sub.id ? { ...s, syllabusLocked: nextLock } : s))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subjects/${sub.id}`);
    }
  }

  async function handleUpdateSubjectSyllabus(
    sub: Subject,
    units: SyllabusUnit[],
    courseOutcomes: CourseOutcome[]
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        subjects: demoStore.subjects.map((s) =>
          s.id === sub.id ? { ...s, units, courseOutcomes } : s
        ),
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'subjects', sub.id), {
        units,
        courseOutcomes,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(
        'subject',
        sub.id,
        `${sub.code} ${sub.name}`,
        'Syllabus Updated',
        'Updated syllabus units and CO mappings'
      );
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === sub.id ? { ...s, units, courseOutcomes } : s
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subjects/${sub.id}`);
    }
  }

  async function handleSaveQuestion(
    q: Omit<Question, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      const nextQuestions = isNew
        ? [q, ...demoStore.questions]
        : demoStore.questions.map((item) => (item.id === q.id ? q : item));
      const nextNotifs =
        q.status === 'Submitted'
          ? [
              {
                id: generateDocId('notif'),
                recipientUid: '',
                targetRole: 'hod' as const,
                title: `Question submitted (${q.subjectCode})`,
                message: `${profile.displayName} submitted a ${q.marks}M question for review.`,
                category: 'review' as const,
                relatedId: q.id,
                isRead: false,
                createdBy: profile.uid,
              },
              ...demoStore.notifications,
            ]
          : demoStore.notifications;
      commitDemoStore({
        ...demoStore,
        questions: nextQuestions,
        notifications: nextNotifs,
      });
      return;
    }

    try {
      if (isNew) {
        await setDoc(doc(db, 'questions', q.id), {
          ...q,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (q.status === 'Submitted') {
          await pushNotification(
            'hod',
            `Question submitted (${q.subjectCode})`,
            `${profile.displayName} submitted a ${q.marks}M question for review.`,
            'review',
            q.id
          );
        }
      } else {
        const updatePayload: Record<string, unknown> = {
          unitNo: q.unitNo,
          topic: q.topic,
          questionType: q.questionType,
          questionText: q.questionText,
          marks: q.marks,
          difficulty: q.difficulty,
          bloomLevel: q.bloomLevel,
          coCode: q.coCode,
          modelAnswer: q.modelAnswer,
          markSplit: q.markSplit,
          status: q.status,
          updatedAt: serverTimestamp(),
        };
        if (q.mcqOptions) updatePayload.mcqOptions = q.mcqOptions;
        if (q.correctOption) updatePayload.correctOption = q.correctOption;
        if (q.alternativeAnswers) updatePayload.alternativeAnswers = q.alternativeAnswers;
        if (q.reference) updatePayload.reference = q.reference;
        if (q.equationLatex) updatePayload.equationLatex = q.equationLatex;
        if (q.eitherOrPairCode) updatePayload.eitherOrPairCode = q.eitherOrPairCode;
        if (q.reviewedBy) updatePayload.reviewedBy = q.reviewedBy;

        await updateDoc(doc(db, 'questions', q.id), updatePayload);
      }
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `questions/${q.id}`);
    }
  }

  async function handleDeleteQuestion(questionId: string) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        questions: demoStore.questions.filter((q) => q.id !== questionId),
      });
      return;
    }

    try {
      await deleteDoc(doc(db, 'questions', questionId));
      setQuestions((prev) => prev.filter((q) => q.id !== questionId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `questions/${questionId}`);
    }
  }

  async function handleReviewQuestion(
    q: Question,
    decision: 'Approved' | 'Rejected',
    remarks: string
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        questions: demoStore.questions.map((item) =>
          item.id === q.id
            ? {
                ...item,
                status: decision,
                reviewRemarks: remarks,
                reviewedBy: profile.uid,
              }
            : item
        ),
        auditLogs: [
          {
            id: generateDocId('log'),
            entityType: 'question',
            entityId: q.id,
            entityTitle: `${q.subjectCode} U${q.unitNo} (${q.marks}M)`,
            action: `Question ${decision}`,
            remarks,
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          },
          ...demoStore.auditLogs,
        ],
        notifications: [
          {
            id: generateDocId('notif'),
            recipientUid: '',
            targetRole: 'faculty',
            title: `Question ${decision} (${q.subjectCode})`,
            message: remarks,
            category: decision === 'Approved' ? 'approval' : 'rejection',
            relatedId: q.id,
            isRead: false,
            createdBy: profile.uid,
          },
          ...demoStore.notifications,
        ],
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'questions', q.id), {
        status: decision,
        reviewRemarks: remarks,
        reviewedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(
        'question',
        q.id,
        `${q.subjectCode} U${q.unitNo} (${q.marks}M)`,
        `Question ${decision}`,
        remarks
      );
      await pushNotification(
        'faculty',
        `Question ${decision} (${q.subjectCode})`,
        remarks,
        decision === 'Approved' ? 'approval' : 'rejection',
        q.id
      );
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `questions/${q.id}`);
    }
  }

  async function handleBulkImportQuestions(
    items: Array<Omit<Question, 'createdAt' | 'updatedAt'>>
  ) {
    if (!profile || items.length === 0) return;
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        questions: [...items, ...demoStore.questions],
        auditLogs: [
          {
            id: generateDocId('log'),
            entityType: 'question',
            entityId: items[0].subjectId,
            entityTitle: `${items[0].subjectCode} Bulk Import`,
            action: `Imported ${items.length} Questions`,
            remarks: 'Added via AI/CSV batch',
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          },
          ...demoStore.auditLogs,
        ],
      });
      return;
    }

    try {
      const batch = writeBatch(db);
      for (const item of items) {
        batch.set(doc(db, 'questions', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await appendAuditLog(
        'question',
        items[0].subjectId,
        `${items[0].subjectCode} Bulk Import`,
        `Imported ${items.length} Questions`,
        `Added via AI/CSV batch`
      );
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'questions');
    }
  }

  async function handleSaveBlueprint(
    bp: Omit<Blueprint, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      const nextBps = isNew
        ? [...demoStore.blueprints, bp]
        : demoStore.blueprints.map((b) => (b.id === bp.id ? bp : b));
      commitDemoStore({ ...demoStore, blueprints: nextBps });
      return;
    }

    try {
      if (isNew) {
        await setDoc(doc(db, 'blueprints', bp.id), {
          ...bp,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'blueprints', bp.id), {
          ...bp,
          updatedAt: serverTimestamp(),
        });
      }
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `blueprints/${bp.id}`);
    }
  }

  async function handleSavePaper(
    paper: Omit<Paper, 'createdAt' | 'updatedAt'>,
    usedQuestionIds: string[]
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      const usedSet = new Set(usedQuestionIds);
      const updatedQuestions = demoStore.questions.map((q) =>
        usedSet.has(q.id) ? { ...q, usageCount: q.usageCount + 1 } : q
      );
      const nextLogs: AuditLog[] = [
        {
          id: generateDocId('log'),
          entityType: 'paper',
          entityId: paper.id,
          entityTitle: paper.title,
          action: paper.status === 'Submitted' ? 'Paper Submitted' : 'Paper Drafted',
          remarks: `${paper.generationMode} mode · ${paper.maxMarks} Marks`,
          actorUid: profile.uid,
          actorName: profile.displayName,
          actorRole: profile.role,
        },
        ...demoStore.auditLogs,
      ];
      const nextNotifs =
        paper.status === 'Submitted'
          ? [
              {
                id: generateDocId('notif'),
                recipientUid: '',
                targetRole: 'hod' as const,
                title: `Paper submitted: ${paper.subjectCode} (${paper.setCode})`,
                message: `${profile.displayName} submitted ${paper.examType} paper for approval.`,
                category: 'review' as const,
                relatedId: paper.id,
                isRead: false,
                createdBy: profile.uid,
              },
              ...demoStore.notifications,
            ]
          : demoStore.notifications;
      commitDemoStore({
        ...demoStore,
        questions: updatedQuestions,
        papers: [paper, ...demoStore.papers],
        auditLogs: nextLogs,
        notifications: nextNotifs,
      });
      setActiveTab('reviews_papers');
      return;
    }

    try {
      await setDoc(doc(db, 'papers', paper.id), {
        ...paper,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const qId of usedQuestionIds.slice(0, 25)) {
        try {
          await updateDoc(doc(db, 'questions', qId), {
            usageCount: increment(1),
            lastUsedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking if ad-hoc AI question
        }
      }

      await appendAuditLog(
        'paper',
        paper.id,
        paper.title,
        paper.status === 'Submitted' ? 'Paper Submitted' : 'Paper Drafted',
        `${paper.generationMode} mode · ${paper.maxMarks} Marks`
      );
      if (paper.status === 'Submitted') {
        await pushNotification(
          'hod',
          `Paper submitted: ${paper.subjectCode} (${paper.setCode})`,
          `${profile.displayName} submitted ${paper.examType} paper for approval.`,
          'review',
          paper.id
        );
      }
      await loadWorkspaceData(profile);
      setActiveTab('reviews_papers');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `papers/${paper.id}`);
    }
  }

  async function handleReviewPaper(
    paper: Paper,
    decision: 'Approved' | 'Rejected' | 'Finalized' | 'Printed' | 'Submitted',
    remarks: string
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      const nextPapers = demoStore.papers.map((p) => {
        if (p.id !== paper.id) return p;
        return {
          ...p,
          status: decision,
          ...(decision !== 'Printed' ? { reviewRemarks: remarks } : {}),
          ...(decision === 'Approved' || decision === 'Finalized'
            ? { approvedBy: profile.uid, approvedByName: profile.displayName }
            : {}),
          ...(decision === 'Printed' ? { printedBy: profile.uid } : {}),
          ...(decision === 'Submitted' ? { version: (p.version || 1) + 1 } : {}),
        };
      });
      const extraNotif: NotificationItem[] =
        decision === 'Approved' || decision === 'Finalized'
          ? [
              {
                id: generateDocId('notif'),
                recipientUid: '',
                targetRole: 'exam_cell',
                title: `Ready for Print: ${paper.subjectCode} (${paper.setCode})`,
                message: `Approved by ${profile.displayName}.`,
                category: 'approval',
                relatedId: paper.id,
                isRead: false,
                createdBy: profile.uid,
              },
            ]
          : decision === 'Rejected'
            ? [
                {
                  id: generateDocId('notif'),
                  recipientUid: '',
                  targetRole: 'faculty',
                  title: `Revision Requested: ${paper.subjectCode} (${paper.setCode})`,
                  message: remarks,
                  category: 'rejection',
                  relatedId: paper.id,
                  isRead: false,
                  createdBy: profile.uid,
                },
              ]
            : [];

      commitDemoStore({
        ...demoStore,
        papers: nextPapers,
        auditLogs: [
          {
            id: generateDocId('log'),
            entityType: 'paper',
            entityId: paper.id,
            entityTitle: paper.title,
            action: `Paper ${decision}`,
            remarks,
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          },
          ...demoStore.auditLogs,
        ],
        notifications: [...extraNotif, ...demoStore.notifications],
      });
      return;
    }

    try {
      const patch: Record<string, unknown> = {
        status: decision,
        updatedAt: serverTimestamp(),
      };
      if (decision !== 'Printed') {
        patch.reviewRemarks = remarks;
      }
      if (decision === 'Approved' || decision === 'Finalized') {
        patch.approvedBy = profile.uid;
        patch.approvedByName = profile.displayName;
      }
      if (decision === 'Printed') {
        patch.printedBy = profile.uid;
        patch.printedAt = serverTimestamp();
      }
      if (decision === 'Submitted') {
        patch.version = (paper.version || 1) + 1;
      }

      await updateDoc(doc(db, 'papers', paper.id), patch);
      await appendAuditLog('paper', paper.id, paper.title, `Paper ${decision}`, remarks);

      if (decision === 'Approved' || decision === 'Finalized') {
        await pushNotification(
          'exam_cell',
          `Ready for Print: ${paper.subjectCode} (${paper.setCode})`,
          `Approved by ${profile.displayName}.`,
          'approval',
          paper.id
        );
      } else if (decision === 'Rejected') {
        await pushNotification(
          'faculty',
          `Revision Requested: ${paper.subjectCode} (${paper.setCode})`,
          remarks,
          'rejection',
          paper.id
        );
      }
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `papers/${paper.id}`);
    }
  }

  async function handleTrackDownload(paper: Paper, formatLabel: string) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        papers: demoStore.papers.map((p) =>
          p.id === paper.id
            ? { ...p, downloadCount: (p.downloadCount || 0) + 1 }
            : p
        ),
        auditLogs: [
          {
            id: generateDocId('log'),
            entityType: 'paper',
            entityId: paper.id,
            entityTitle: paper.title,
            action: `Exported ${formatLabel}`,
            remarks: `Downloaded by ${profile.displayName}`,
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          },
          ...demoStore.auditLogs,
        ],
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'papers', paper.id), {
        downloadCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(
        'paper',
        paper.id,
        paper.title,
        `Exported ${formatLabel}`,
        `Downloaded by ${profile.displayName}`
      );
      setPapers((prev) =>
        prev.map((p) =>
          p.id === paper.id ? { ...p, downloadCount: (p.downloadCount || 0) + 1 } : p
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `papers/${paper.id}`);
    }
  }

  async function handleClonePaper(paper: Paper) {
    if (!profile) return;
    const newId = generateDocId('paper_clone');
    const cloned: Paper = {
      ...paper,
      id: newId,
      title: `${paper.title} (Copy)`,
      status: 'Draft',
      version: 1,
      downloadCount: 0,
      approvedBy: null,
      approvedByName: null,
      printedBy: null,
      printedAt: null,
      reviewRemarks: '',
      createdBy: profile.uid,
      createdByName: profile.displayName,
    };

    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        papers: [cloned, ...demoStore.papers],
      });
      return;
    }

    try {
      await setDoc(doc(db, 'papers', newId), {
        ...cloned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `papers/${newId}`);
    }
  }

  async function handleUpdateStaffMember(
    targetUser: UserProfile,
    updates: Partial<Pick<UserProfile, 'role' | 'status' | 'assignedSubjectIds'>>
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        staffList: demoStore.staffList.map((u) =>
          u.uid === targetUser.uid ? { ...u, ...updates } : u
        ),
        auditLogs: [
          {
            id: generateDocId('log'),
            entityType: 'user',
            entityId: targetUser.uid,
            entityTitle: targetUser.displayName,
            action: 'Staff Permissions Updated',
            remarks: `Role: ${updates.role || targetUser.role} · Status: ${updates.status || targetUser.status}`,
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          },
          ...demoStore.auditLogs,
        ],
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(
        'user',
        targetUser.uid,
        targetUser.displayName,
        'Staff Permissions Updated',
        `Role: ${updates.role || targetUser.role} · Status: ${updates.status || targetUser.status}`
      );
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-600">Loading Hindustan IT QAPGS...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <LoginScreen
        onDemoLogin={handleDemoLogin}
        onQuickDemoLogin={handleQuickDemoLogin}
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        error={authError}
      />
    );
  }

  if (profile.status === 'inactive') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h1 className="text-lg font-semibold text-slate-900">
            Account Deactivated
          </h1>
          <p className="text-sm text-slate-600">
            Your staff account ({profile.email}) is currently inactive. Please contact the IT Department Admin.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const allowedTabs = ROLE_DEFINITIONS[effectiveRole].allowedTabs;
  const currentTab: WorkspaceTab = canAccessTab(effectiveRole, activeTab)
    ? activeTab
    : 'overview';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-6 py-5 border-b border-slate-200">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 block">
            Hindustan IT · QAPGS
          </span>
          <span className="text-xs text-slate-500 mt-0.5 block">
            {ROLE_DEFINITIONS[effectiveRole].label}
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {allowedTabs.map((tab) => {
            const active = currentTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {TAB_ICONS[tab]}
                <span>{TAB_LABELS[tab]}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {isDemoMode ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-500">
                  Switch Demo Login
                </label>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  title="Reset demo data"
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
              <select
                value={profile.uid}
                onChange={(e) => {
                  const nextAcc = DEMO_ACCOUNTS.find((a) => a.uid === e.target.value);
                  if (nextAcc) enterDemoSession(nextAcc);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50"
              >
                {DEMO_ACCOUNTS.map((acc) => (
                  <option key={acc.uid} value={acc.uid}>
                    {ROLE_DEFINITIONS[acc.role].shortLabel} ({acc.email})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            profile.role === 'admin' && (
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Preview Role View
                </label>
                <select
                  value={previewRole || 'admin'}
                  onChange={(e) => {
                    const val = e.target.value as UserRole;
                    setPreviewRole(val === 'admin' ? null : val);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50"
                >
                  <option value="admin">Admin (Full Access)</option>
                  <option value="hod">HOD / Reviewer View</option>
                  <option value="faculty">Faculty View</option>
                  <option value="exam_cell">Exam Cell View</option>
                </select>
              </div>
            )
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {profile.displayName}
              </p>
              <p className="text-xs text-slate-500 truncate">{profile.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-xs bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                Hindustan IT · QAPGS
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {allowedTabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg ${
                    currentTab === tab
                      ? 'bg-blue-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {TAB_ICONS[tab]}
                  <span>{TAB_LABELS[tab]}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              {isDemoMode && (
                <select
                  value={profile.uid}
                  onChange={(e) => {
                    const nextAcc = DEMO_ACCOUNTS.find((a) => a.uid === e.target.value);
                    if (nextAcc) enterDemoSession(nextAcc);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50"
                >
                  {DEMO_ACCOUNTS.map((acc) => (
                    <option key={acc.uid} value={acc.uid}>
                      Switch: {ROLE_DEFINITIONS[acc.role].shortLabel}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 whitespace-nowrap">Hindustan IT</span>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {TAB_LABELS[currentTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {loadingData ? (
              <span className="text-xs text-slate-500">Syncing...</span>
            ) : (
              <span className="text-xs text-slate-500 hidden sm:inline">
                {isDemoMode
                  ? `Demo Session · ${ROLE_DEFINITIONS[effectiveRole].shortLabel}`
                  : `${ROLE_DEFINITIONS[effectiveRole].shortLabel} Workspace`}
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
          {currentTab === 'overview' && (
            <OverviewDashboard
              profile={profile}
              effectiveRole={effectiveRole}
              subjects={subjects}
              questions={questions}
              papers={papers}
              notifications={notifications}
              seeding={seeding}
              onSeedStarterData={handleSeedStarterData}
              onMarkNotificationRead={handleMarkNotificationRead}
              onNavigate={setActiveTab}
            />
          )}

          {currentTab === 'department' && (
            <DepartmentSetup
              profile={profile}
              effectiveRole={effectiveRole}
              subjects={subjects}
              staffList={staffList}
              onSaveSubject={handleSaveSubject}
              onToggleSyllabusLock={handleToggleSyllabusLock}
              onUpdateSubjectSyllabus={handleUpdateSubjectSyllabus}
            />
          )}

          {currentTab === 'question_bank' && (
            <QuestionBankStudio
              profile={profile}
              effectiveRole={effectiveRole}
              subjects={subjects}
              questions={questions}
              onSaveQuestion={handleSaveQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onReviewQuestion={handleReviewQuestion}
              onBulkImportQuestions={handleBulkImportQuestions}
            />
          )}

          {currentTab === 'paper_generator' && (
            <PaperGeneratorStudio
              profile={profile}
              subjects={subjects}
              blueprints={blueprints}
              questions={questions}
              onSaveBlueprint={handleSaveBlueprint}
              onSavePaper={handleSavePaper}
            />
          )}

          {currentTab === 'reviews_papers' && (
            <ReviewAndPapers
              profile={profile}
              effectiveRole={effectiveRole}
              papers={papers}
              auditLogs={auditLogs}
              onReviewPaper={handleReviewPaper}
              onTrackDownload={handleTrackDownload}
              onClonePaper={handleClonePaper}
            />
          )}

          {currentTab === 'analytics_admin' && (
            <AnalyticsAndStaff
              profile={profile}
              effectiveRole={effectiveRole}
              subjects={subjects}
              questions={questions}
              papers={papers}
              staffList={staffList}
              auditLogs={auditLogs}
              onUpdateStaffMember={handleUpdateStaffMember}
            />
          )}
        </main>
      </div>
    </div>
  );
}
