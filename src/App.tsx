import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  FilePlus2,
  FolderKanban,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sliders,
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
import { AcademicSetup } from './components/AcademicSetup';
import { AnalyticsAndStaff } from './components/AnalyticsAndStaff';
import { DepartmentSetup } from './components/DepartmentSetup';
import { LoginScreen } from './components/LoginScreen';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PaperGeneratorStudio } from './components/PaperGeneratorStudio';
import { PaperPatternsStudio } from './components/PaperPatternsStudio';
import { QuestionBankStudio } from './components/QuestionBankStudio';
import { ReviewAndPapers } from './components/ReviewAndPapers';
import { ResetWorkspaceModal, type ResetMode } from './components/ResetWorkspaceModal';
import {
  authenticateDemoCredentialDetailed,
  buildDefaultPatternForSubject,
  clearDemoPapersOnly,
  createBlankDemoState,
  DEMO_ACCOUNTS,
  DEPARTMENTS,
  loadDemoState,
  resetDemoState,
  saveDemoState,
  type DemoAccount,
  type DemoStoreState,
} from './lib/demoData';
import { getDisplayPaperCode } from './lib/qr';
import {
  auth,
  db,
  generateDocId,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  DEFAULT_PERMISSION_MATRIX,
  getAllowedModules,
  hasModulePermission,
  isSubjectVisibleToUser,
  MODULE_META,
  normalizeQuestionText,
  ROLE_DEFINITIONS,
} from './lib/rbac';
import { seedHindustanItStarterData } from './lib/seedData';
import type {
  AuditLog,
  Blueprint,
  CourseOutcome,
  Department,
  ExamType,
  ModuleKey,
  NotificationItem,
  Paper,
  PermissionMatrix,
  ProgrammeType,
  Question,
  Subject,
  SyllabusUnit,
  UserProfile,
  UserRole,
  WorkspaceTab,
} from './types/qapgs';

const BOOTSTRAP_ADMIN_EMAIL = 'muthaiya.cbe@gmail.com';
const DEMO_UID_STORAGE_KEY = 'hindustan_qapgs_demo_uid_v2';
const DEMO_DEPT_STORAGE_KEY = 'hindustan_qapgs_demo_dept_v2';
const DEMO_SIGNED_OUT_KEY = 'hindustan_qapgs_signed_out_v2';

const TAB_ICONS: Record<ModuleKey, React.ReactNode> = {
  dashboard: <LayoutDashboard className="w-4 h-4" />,
  academic_setup: <Building2 className="w-4 h-4" />,
  syllabus: <BookOpen className="w-4 h-4" />,
  question_bank: <FolderKanban className="w-4 h-4" />,
  paper_patterns: <Sliders className="w-4 h-4" />,
  generate_paper: <FilePlus2 className="w-4 h-4" />,
  review_approval: <ClipboardCheck className="w-4 h-4" />,
  paper_history: <History className="w-4 h-4" />,
  reports: <BarChart3 className="w-4 h-4" />,
  roles_permissions: <Settings className="w-4 h-4" />,
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const isLocked = failedAttempts >= 5;

  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoStore, setDemoStore] = useState<DemoStoreState | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeDeptCode, setActiveDeptCode] = useState<string>('IT');

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [generatorPreset, setGeneratorPreset] = useState<{
    programme?: ProgrammeType | 'ALL';
    semester?: number | 'ALL';
    examType?: ExamType;
  } | null>(null);
  const [settingsInitialTab, setSettingsInitialTab] = useState<
    'general' | 'permissions' | 'staff' | 'logs'
  >('general');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resettingWorkspace, setResettingWorkspace] = useState(false);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);

  const [departments, setDepartments] = useState<Department[]>(DEPARTMENTS);
  const [permissionMatrix, setPermissionMatrix] = useState<PermissionMatrix>(
    DEFAULT_PERMISSION_MATRIX
  );
  const [allSubjects, setAllSubjects] = useState<Subject[]>([]);
  const [allQuestions, setAllQuestions] = useState<Question[]>([]);
  const [allBlueprints, setAllBlueprints] = useState<Blueprint[]>([]);
  const [allPapers, setAllPapers] = useState<Paper[]>([]);
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const effectiveRole: UserRole = profile?.role || 'faculty';

  useEffect(() => {
    testConnection();
  }, []);

  const syncFromDemoStore = useCallback(
    (store: DemoStoreState, userProf: UserProfile) => {
      setDepartments(store.departments);
      setPermissionMatrix(store.permissionMatrix);
      setAllSubjects(store.subjects);
      setAllQuestions(store.questions);
      setAllBlueprints(store.blueprints);
      setAllPapers(store.papers);
      setStaffList(store.staffList);
      setAuditLogs(store.auditLogs);
      setNotifications(
        store.notifications.filter(
          (n) =>
            userProf.role === 'admin' ||
            n.targetRole === 'all' ||
            n.targetRole === userProf.role ||
            n.recipientUid === userProf.uid
        )
      );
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
        syncFromDemoStore(nextStore, latestProf);
      }
    },
    [profile, syncFromDemoStore]
  );

  const enterDemoSession = useCallback(
    (account: DemoAccount, preferredDeptCode?: string) => {
      const store = loadDemoState();
      const matchedStaff = store.staffList.find((s) => s.uid === account.uid) || {
        uid: account.uid,
        displayName: account.displayName,
        email: account.email,
        role: account.role,
        designation: account.designation,
        departmentCode: account.departmentCode,
        department: account.department,
        assignedSubjectIds: account.assignedSubjectIds,
        status: 'active',
      };
      const dept =
        preferredDeptCode ||
        localStorage.getItem(DEMO_DEPT_STORAGE_KEY) ||
        matchedStaff.departmentCode ||
        'IT';

      sessionStorage.removeItem(DEMO_SIGNED_OUT_KEY);
      localStorage.setItem(DEMO_UID_STORAGE_KEY, account.uid);
      localStorage.setItem(DEMO_DEPT_STORAGE_KEY, dept);

      setIsDemoMode(true);
      setDemoStore(store);
      setProfile(matchedStaff);
      setActiveDeptCode(dept);
      setAuthError(null);
      setFailedAttempts(0);
      syncFromDemoStore(store, matchedStaff);
    },
    [syncFromDemoStore]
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
          setAllPapers(papersSnap.docs.map((d) => d.data() as Paper));
          setAllSubjects([]);
          setAllQuestions([]);
          setAllBlueprints([]);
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
            getDocs(query(collection(db, 'subjects'), limit(120))),
            getDocs(query(collection(db, 'questions'), limit(350))),
            getDocs(query(collection(db, 'blueprints'), limit(120))),
            getDocs(query(collection(db, 'papers'), limit(120))),
            getDocs(query(collection(db, 'users'), limit(120))),
            getDocs(
              query(
                collection(db, 'auditLogs'),
                orderBy('timestamp', 'desc'),
                limit(80)
              )
            ),
          ]);
          setAllSubjects(subSnap.docs.map((d) => d.data() as Subject));
          setAllQuestions(qSnap.docs.map((d) => d.data() as Question));
          setAllBlueprints(bpSnap.docs.map((d) => d.data() as Blueprint));
          setAllPapers(pSnap.docs.map((d) => d.data() as Paper));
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
                limit(40)
              )
            ),
            getDocs(query(collection(db, 'blueprints'), limit(60))),
            getDocs(
              query(
                collection(db, 'questions'),
                where('createdBy', '==', userProf.uid),
                limit(200)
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
          setAllSubjects(subSnap.docs.map((d) => d.data() as Subject));
          setAllBlueprints(bpSnap.docs.map((d) => d.data() as Blueprint));
          setAllQuestions(myQSnap.docs.map((d) => d.data() as Question));
          setAllPapers(myPSnap.docs.map((d) => d.data() as Paper));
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
    const savedDept = localStorage.getItem(DEMO_DEPT_STORAGE_KEY) || 'IT';

    if (savedDemoUid) {
      const store = loadDemoState();
      const staffMatch = store.staffList.find(
        (u) => u.uid === savedDemoUid && u.status === 'active'
      );
      const demoAcc =
        DEMO_ACCOUNTS.find((a) => a.uid === savedDemoUid) ||
        (staffMatch
          ? {
              uid: staffMatch.uid,
              email: staffMatch.email,
              username: staffMatch.email.split('@')[0],
              password: store.staffCredentials?.[staffMatch.uid] || 'demo123',
              displayName: staffMatch.displayName,
              role: staffMatch.role,
              departmentCode: staffMatch.departmentCode,
              department: staffMatch.department,
              designation: staffMatch.designation || 'Faculty',
              assignedSubjectIds: staffMatch.assignedSubjectIds,
            }
          : null);
      if (demoAcc) {
        enterDemoSession(demoAcc, savedDept);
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

      sessionStorage.removeItem(DEMO_SIGNED_OUT_KEY);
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
            departmentCode: 'IT',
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
        setActiveDeptCode(loadedProfile.departmentCode || 'IT');
        setAuthReady(true);
        await loadWorkspaceData(loadedProfile);
      } catch (err) {
        setAuthReady(true);
        handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
      }
    });

    return unsub;
  }, [enterDemoSession, loadWorkspaceData]);

  function handleDemoLogin(identifier: string, password: string, deptCode?: string) {
    if (isLocked) return;
    setLogoutNotice(null);
    const result = authenticateDemoCredentialDetailed(identifier, password);
    if (!result.account) {
      if (result.error) {
        setAuthError(result.error);
        return;
      }
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      setAuthError(
        nextFails >= 5
          ? 'Account temporarily locked after 5 failed login attempts.'
          : `Invalid credentials (${nextFails}/5 attempts). Try admin@hindustan.edu, hod@hindustan.edu, faculty@hindustan.edu, or examcell@hindustan.edu with password "demo123".`
      );
      return;
    }
    setActiveTab('dashboard');
    enterDemoSession(result.account, deptCode || result.account.departmentCode);
  }

  function handleQuickDemoLogin(account: DemoAccount, deptCode?: string) {
    setLogoutNotice(null);
    setActiveTab('dashboard');
    enterDemoSession(account, deptCode || account.departmentCode);
  }

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    setLogoutNotice(null);
    try {
      sessionStorage.removeItem(DEMO_SIGNED_OUT_KEY);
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
    sessionStorage.setItem(DEMO_SIGNED_OUT_KEY, '1');
    localStorage.removeItem(DEMO_UID_STORAGE_KEY);
    setAuthError(null);
    setLogoutNotice('You have logged out. Sign in below to continue.');
    if (isDemoMode) {
      setIsDemoMode(false);
      setDemoStore(null);
      setProfile(null);
      setActiveTab('dashboard');
      return;
    }
    await signOut(auth);
    setProfile(null);
    setActiveTab('dashboard');
  }

  function handleResetDemo() {
    if (!isDemoMode || !profile) return;
    const fresh = resetDemoState();
    setActiveDeptCode('IT');
    localStorage.setItem(DEMO_DEPT_STORAGE_KEY, 'IT');
    commitDemoStore(fresh, profile);
    setWorkspaceNotice('Default Hindustan College multi-department starter catalog restored.');
  }

  async function deleteCollectionDocs(collectionName: string) {
    const snap = await getDocs(collection(db, collectionName));
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  }

  async function handleResetWorkspace(mode: ResetMode) {
    if (!profile) return;
    setResettingWorkspace(true);
    try {
      if (isDemoMode && demoStore) {
        if (mode === 'scratch') {
          const blank = createBlankDemoState(demoStore);
          const resetLog: AuditLog = {
            id: generateDocId('log'),
            deptCode: activeDeptCode || 'IT',
            entityType: 'subject',
            entityId: 'workspace_scratch',
            entityTitle: 'Workspace Reset (Start from Scratch)',
            action: 'Reset to Blank Workspace',
            remarks: 'Cleared all subjects, patterns, questions, and papers to start from scratch.',
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          };
          const nextBlank: DemoStoreState = { ...blank, auditLogs: [resetLog] };
          saveDemoState(nextBlank);
          commitDemoStore(nextBlank, { ...profile, assignedSubjectIds: [] });
          setActiveTab('dashboard');
          setWorkspaceNotice(
            'Workspace cleared. You can now create your own departments, subjects, patterns, and questions from scratch.'
          );
        } else if (mode === 'papers_only') {
          const cleared = clearDemoPapersOnly(demoStore);
          const clearLog: AuditLog = {
            id: generateDocId('log'),
            deptCode: activeDeptCode || 'IT',
            entityType: 'paper',
            entityId: 'papers_reset',
            entityTitle: 'Generated Papers Cleared',
            action: 'Cleared All Papers',
            remarks: 'Removed generated/approved papers and reset question usage counters.',
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          };
          const nextCleared: DemoStoreState = {
            ...cleared,
            auditLogs: [clearLog, ...cleared.auditLogs],
          };
          saveDemoState(nextCleared);
          commitDemoStore(nextCleared, profile);
          setWorkspaceNotice(
            'All generated papers and question usage counts have been cleared. Subjects, patterns, and question bank items remain intact.'
          );
        } else {
          handleResetDemo();
          setActiveTab('dashboard');
        }
        setShowResetModal(false);
        return;
      }

      // Live Firebase Firestore mode (Admin)
      if (mode === 'scratch') {
        await Promise.all([
          deleteCollectionDocs('papers'),
          deleteCollectionDocs('questions'),
          deleteCollectionDocs('blueprints'),
          deleteCollectionDocs('subjects'),
          deleteCollectionDocs('notifications'),
        ]);
        for (const member of staffList) {
          if (member.assignedSubjectIds.length > 0) {
            await updateDoc(doc(db, 'users', member.uid), {
              assignedSubjectIds: [],
              updatedAt: serverTimestamp(),
            });
          }
        }
        await appendAuditLog(
          'subject',
          'workspace_scratch',
          'Workspace Reset (Start from Scratch)',
          'Reset to Blank Workspace',
          'Cleared all subjects, patterns, questions, and papers to start from scratch.'
        );
        setAllSubjects([]);
        setAllQuestions([]);
        setAllBlueprints([]);
        setAllPapers([]);
        setNotifications([]);
        setStaffList((prev) => prev.map((s) => ({ ...s, assignedSubjectIds: [] })));
        setActiveTab('dashboard');
        setWorkspaceNotice(
          'Workspace cleared. You can now add your own subjects, patterns, and questions from scratch.'
        );
      } else if (mode === 'papers_only') {
        await deleteCollectionDocs('papers');
        const qSnap = await getDocs(collection(db, 'questions'));
        const qDocs = qSnap.docs;
        for (let i = 0; i < qDocs.length; i += 400) {
          const batch = writeBatch(db);
          for (const qd of qDocs.slice(i, i + 400)) {
            batch.update(qd.ref, {
              usageCount: 0,
              lastUsedAt: null,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        await appendAuditLog(
          'paper',
          'papers_reset',
          'Generated Papers Cleared',
          'Cleared All Papers',
          'Removed generated papers and reset question usage counters.'
        );
        await loadWorkspaceData(profile);
        setWorkspaceNotice(
          'Generated papers and question usage counts cleared. Your question bank and patterns remain intact.'
        );
      } else {
        await Promise.all([
          deleteCollectionDocs('papers'),
          deleteCollectionDocs('questions'),
          deleteCollectionDocs('blueprints'),
          deleteCollectionDocs('subjects'),
          deleteCollectionDocs('notifications'),
        ]);
        await seedHindustanItStarterData(profile);
        await appendAuditLog(
          'subject',
          'starter_catalog',
          'Hindustan Multi-Department Catalog',
          'Restored Starter Data',
          'Reset workspace to default Hindustan College starter catalog.'
        );
        await loadWorkspaceData(profile);
        setActiveTab('dashboard');
        setWorkspaceNotice('Default Hindustan College multi-department starter catalog restored.');
      }
      setShowResetModal(false);
    } finally {
      setResettingWorkspace(false);
    }
  }

  function handleSwitchDept(nextDeptCode: string) {
    setActiveDeptCode(nextDeptCode);
    localStorage.setItem(DEMO_DEPT_STORAGE_KEY, nextDeptCode);
  }

  async function appendAuditLog(
    entityType: AuditLog['entityType'],
    entityId: string,
    entityTitle: string,
    action: string,
    remarks: string,
    deptCodeOverride?: string
  ) {
    if (!profile) return;
    const id = generateDocId('log');
    const deptCode = deptCodeOverride || activeDeptCode || profile.departmentCode || 'IT';
    if (isDemoMode && demoStore) {
      const logItem: AuditLog = {
        id,
        deptCode,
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
        deptCode,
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
    relatedId?: string,
    deptCodeOverride?: string
  ) {
    if (!profile) return;
    const id = generateDocId('notif');
    const deptCode = deptCodeOverride || activeDeptCode || 'IT';
    if (isDemoMode && demoStore) {
      const nItem: NotificationItem = {
        id,
        deptCode,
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
        deptCode,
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
        'Hindustan Multi-Department Catalog',
        'Initialized Starter Data',
        'Seeded 16 subjects across IT, CS, CM, MA, and LN along with default patterns and unique questions.'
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

  async function handleSaveDepartment(dept: Department, isNew: boolean) {
    if (!profile) return;
    const cleanDept: Department = {
      ...dept,
      code: dept.code.trim().toUpperCase(),
      name: dept.name.trim(),
    };
    if (isDemoMode && demoStore) {
      const nextDepts = isNew
        ? [...demoStore.departments, cleanDept]
        : demoStore.departments.map((d) =>
            d.code === cleanDept.code ? cleanDept : d
          );
      const nextLog: AuditLog = {
        id: generateDocId('log'),
        deptCode: cleanDept.code,
        entityType: 'subject',
        entityId: cleanDept.code,
        entityTitle: `${cleanDept.code} — ${cleanDept.name}`,
        action: isNew ? 'Department Added' : 'Department Updated',
        remarks: `Status: ${cleanDept.status}${cleanDept.isCommonLanguage ? ' (Shared Languages)' : ''}`,
        actorUid: profile.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
      };
      commitDemoStore({
        ...demoStore,
        departments: nextDepts,
        auditLogs: [nextLog, ...demoStore.auditLogs],
      });
      return;
    }

    setDepartments((prev) =>
      isNew
        ? [...prev, cleanDept]
        : prev.map((d) => (d.code === cleanDept.code ? cleanDept : d))
    );
    await appendAuditLog(
      'subject',
      cleanDept.code,
      `${cleanDept.code} — ${cleanDept.name}`,
      isNew ? 'Department Added' : 'Department Updated',
      `Status: ${cleanDept.status}`,
      cleanDept.code
    );
  }

  async function handleSaveSubject(
    sub: Omit<Subject, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) {
    if (!profile) return;
    const normalizedSub: Omit<Subject, 'createdAt' | 'updatedAt'> = {
      ...sub,
      deptCode: sub.deptCode.toUpperCase(),
      code: sub.code.toUpperCase(),
      isCommonLanguage: sub.deptCode.toUpperCase() === 'LN' || Boolean(sub.isCommonLanguage),
    };

    if (isDemoMode && demoStore) {
      const nextSubjects = isNew
        ? [...demoStore.subjects, normalizedSub]
        : demoStore.subjects.map((s) =>
            s.id === normalizedSub.id ? normalizedSub : s
          );

      const defaultBp = isNew
        ? buildDefaultPatternForSubject(
            normalizedSub,
            profile.uid,
            profile.displayName
          )
        : null;
      const nextBlueprints = defaultBp
        ? [...demoStore.blueprints, defaultBp]
        : demoStore.blueprints;

      const nextLog: AuditLog = {
        id: generateDocId('log'),
        deptCode: normalizedSub.deptCode,
        entityType: 'subject',
        entityId: normalizedSub.id,
        entityTitle: `${normalizedSub.code} ${normalizedSub.name}`,
        action: isNew ? 'Subject Created' : 'Subject Updated',
        remarks: `${normalizedSub.syllabusCode} · ${normalizedSub.subjectType} · Sem ${normalizedSub.semester}`,
        actorUid: profile.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
      };

      commitDemoStore({
        ...demoStore,
        subjects: nextSubjects,
        blueprints: nextBlueprints,
        auditLogs: [nextLog, ...demoStore.auditLogs],
      });
      return;
    }

    try {
      if (isNew) {
        await setDoc(doc(db, 'subjects', normalizedSub.id), {
          ...normalizedSub,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const defaultBp = buildDefaultPatternForSubject(
          normalizedSub,
          profile.uid,
          profile.displayName
        );
        await setDoc(doc(db, 'blueprints', defaultBp.id), {
          ...defaultBp,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await appendAuditLog(
          'subject',
          normalizedSub.id,
          `${normalizedSub.code} ${normalizedSub.name}`,
          'Subject Created',
          `${normalizedSub.syllabusCode} · ${normalizedSub.subjectType}`,
          normalizedSub.deptCode
        );
      } else {
        await updateDoc(doc(db, 'subjects', normalizedSub.id), {
          deptCode: normalizedSub.deptCode,
          code: normalizedSub.code,
          syllabusCode: normalizedSub.syllabusCode,
          name: normalizedSub.name,
          programme: normalizedSub.programme,
          degree: normalizedSub.degree,
          semester: normalizedSub.semester,
          regulation: normalizedSub.regulation,
          credits: normalizedSub.credits,
          subjectType: normalizedSub.subjectType,
          isCommonLanguage: Boolean(normalizedSub.isCommonLanguage),
          academicYear: normalizedSub.academicYear,
          assignedFacultyIds: normalizedSub.assignedFacultyIds,
          syllabusLocked: normalizedSub.syllabusLocked,
          courseOutcomes: normalizedSub.courseOutcomes,
          units: normalizedSub.units,
          minQuestionThreshold: normalizedSub.minQuestionThreshold,
          status: normalizedSub.status,
          updatedAt: serverTimestamp(),
        });
      }
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `subjects/${normalizedSub.id}`);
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
            deptCode: sub.deptCode,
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
        nextLock ? 'Finalized by HOD/Admin' : 'Reopened for faculty updates',
        sub.deptCode
      );
      setAllSubjects((prev) =>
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
        'Updated syllabus units and CO mappings',
        sub.deptCode
      );
      setAllSubjects((prev) =>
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
    const norm = normalizeQuestionText(q.questionText);
    const duplicate = allQuestions.find(
      (existing) =>
        existing.id !== q.id &&
        (existing.normalizedText || normalizeQuestionText(existing.questionText)) ===
          norm
    );
    if (duplicate) {
      throw new Error(
        `Duplicate question blocked: matches existing ${duplicate.deptCode} / ${duplicate.subjectCode} question.`
      );
    }

    const preparedQ: Omit<Question, 'createdAt' | 'updatedAt'> = {
      ...q,
      normalizedText: norm,
    };

    if (isDemoMode && demoStore) {
      const nextQuestions = isNew
        ? [preparedQ, ...demoStore.questions]
        : demoStore.questions.map((item) =>
            item.id === preparedQ.id ? preparedQ : item
          );
      const nextNotifs =
        preparedQ.status === 'Submitted'
          ? [
              {
                id: generateDocId('notif'),
                deptCode: preparedQ.deptCode,
                recipientUid: '',
                targetRole: 'hod' as const,
                title: `Question submitted (${preparedQ.subjectCode})`,
                message: `${profile.displayName} submitted a ${preparedQ.marks}M question for review.`,
                category: 'review' as const,
                relatedId: preparedQ.id,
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
        await setDoc(doc(db, 'questions', preparedQ.id), {
          ...preparedQ,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (preparedQ.status === 'Submitted') {
          await pushNotification(
            'hod',
            `Question submitted (${preparedQ.subjectCode})`,
            `${profile.displayName} submitted a ${preparedQ.marks}M question for review.`,
            'review',
            preparedQ.id,
            preparedQ.deptCode
          );
        }
      } else {
        const updatePayload: Record<string, unknown> = {
          deptCode: preparedQ.deptCode,
          unitNo: preparedQ.unitNo,
          topic: preparedQ.topic,
          questionType: preparedQ.questionType,
          questionText: preparedQ.questionText,
          normalizedText: preparedQ.normalizedText,
          marks: preparedQ.marks,
          difficulty: preparedQ.difficulty,
          bloomLevel: preparedQ.bloomLevel,
          coCode: preparedQ.coCode,
          modelAnswer: preparedQ.modelAnswer,
          markSplit: preparedQ.markSplit,
          status: preparedQ.status,
          updatedAt: serverTimestamp(),
        };
        if (preparedQ.mcqOptions) updatePayload.mcqOptions = preparedQ.mcqOptions;
        if (preparedQ.correctOption) updatePayload.correctOption = preparedQ.correctOption;
        if (preparedQ.alternativeAnswers)
          updatePayload.alternativeAnswers = preparedQ.alternativeAnswers;
        if (preparedQ.reference) updatePayload.reference = preparedQ.reference;
        if (preparedQ.equationLatex) updatePayload.equationLatex = preparedQ.equationLatex;
        if (preparedQ.diagramImage !== undefined)
          updatePayload.diagramImage = preparedQ.diagramImage;
        if (preparedQ.diagramNote !== undefined)
          updatePayload.diagramNote = preparedQ.diagramNote;
        if (preparedQ.eitherOrPairCode)
          updatePayload.eitherOrPairCode = preparedQ.eitherOrPairCode;
        if (preparedQ.reviewedBy) updatePayload.reviewedBy = preparedQ.reviewedBy;

        await updateDoc(doc(db, 'questions', preparedQ.id), updatePayload);
      }
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `questions/${preparedQ.id}`);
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
      setAllQuestions((prev) => prev.filter((q) => q.id !== questionId));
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
            deptCode: q.deptCode,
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
            deptCode: q.deptCode,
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
        remarks,
        q.deptCode
      );
      await pushNotification(
        'faculty',
        `Question ${decision} (${q.subjectCode})`,
        remarks,
        decision === 'Approved' ? 'approval' : 'rejection',
        q.id,
        q.deptCode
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

    const existingNorms = new Set(
      allQuestions.map(
        (item) => item.normalizedText || normalizeQuestionText(item.questionText)
      )
    );
    const uniqueItems: Array<Omit<Question, 'createdAt' | 'updatedAt'>> = [];
    for (const item of items) {
      const norm = normalizeQuestionText(item.questionText);
      if (!norm || existingNorms.has(norm)) continue;
      existingNorms.add(norm);
      uniqueItems.push({ ...item, normalizedText: norm });
    }
    if (uniqueItems.length === 0) return;

    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        questions: [...uniqueItems, ...demoStore.questions],
        auditLogs: [
          {
            id: generateDocId('log'),
            deptCode: uniqueItems[0].deptCode,
            entityType: 'question',
            entityId: uniqueItems[0].subjectId,
            entityTitle: `${uniqueItems[0].subjectCode} Bulk Import`,
            action: `Imported ${uniqueItems.length} Unique Questions`,
            remarks: 'Cross-department uniqueness verified before import',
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
      for (const item of uniqueItems) {
        batch.set(doc(db, 'questions', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await appendAuditLog(
        'question',
        uniqueItems[0].subjectId,
        `${uniqueItems[0].subjectCode} Bulk Import`,
        `Imported ${uniqueItems.length} Unique Questions`,
        'Cross-department uniqueness verified before import',
        uniqueItems[0].deptCode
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
    const nextTab: WorkspaceTab = hasModulePermission(
      permissionMatrix,
      effectiveRole,
      'review_approval'
    )
      ? 'review_approval'
      : 'paper_history';

    if (isDemoMode && demoStore) {
      const usedSet = new Set(usedQuestionIds);
      const updatedQuestions = demoStore.questions.map((q) =>
        usedSet.has(q.id) ? { ...q, usageCount: q.usageCount + 1 } : q
      );
      const nextLogs: AuditLog[] = [
        {
          id: generateDocId('log'),
          deptCode: paper.deptCode,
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
                deptCode: paper.deptCode,
                recipientUid: '',
                targetRole: 'hod' as const,
                title: `Paper submitted: ${paper.subjectCode} (${getDisplayPaperCode(paper)})`,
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
      setActiveTab(nextTab);
      return;
    }

    try {
      await setDoc(doc(db, 'papers', paper.id), {
        ...paper,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const qId of usedQuestionIds.slice(0, 30)) {
        try {
          await updateDoc(doc(db, 'questions', qId), {
            usageCount: increment(1),
            lastUsedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking
        }
      }

      await appendAuditLog(
        'paper',
        paper.id,
        paper.title,
        paper.status === 'Submitted' ? 'Paper Submitted' : 'Paper Drafted',
        `${paper.generationMode} mode · ${paper.maxMarks} Marks`,
        paper.deptCode
      );
      if (paper.status === 'Submitted') {
        await pushNotification(
          'hod',
          `Paper submitted: ${paper.subjectCode} (${getDisplayPaperCode(paper)})`,
          `${profile.displayName} submitted ${paper.examType} paper for approval.`,
          'review',
          paper.id,
          paper.deptCode
        );
      }
      await loadWorkspaceData(profile);
      setActiveTab(nextTab);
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
                deptCode: paper.deptCode,
                recipientUid: '',
                targetRole: 'exam_cell',
                title: `Ready for Print: ${paper.subjectCode} (${getDisplayPaperCode(paper)})`,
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
                  deptCode: paper.deptCode,
                  recipientUid: '',
                  targetRole: 'faculty',
                  title: `Revision Requested: ${paper.subjectCode} (${getDisplayPaperCode(paper)})`,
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
            deptCode: paper.deptCode,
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
      await appendAuditLog(
        'paper',
        paper.id,
        paper.title,
        `Paper ${decision}`,
        remarks,
        paper.deptCode
      );

      if (decision === 'Approved' || decision === 'Finalized') {
        await pushNotification(
          'exam_cell',
          `Ready for Print: ${paper.subjectCode} (${getDisplayPaperCode(paper)})`,
          `Approved by ${profile.displayName}.`,
          'approval',
          paper.id,
          paper.deptCode
        );
      } else if (decision === 'Rejected') {
        await pushNotification(
          'faculty',
          `Revision Requested: ${paper.subjectCode} (${getDisplayPaperCode(paper)})`,
          remarks,
          'rejection',
          paper.id,
          paper.deptCode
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
            deptCode: paper.deptCode,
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
        `Downloaded by ${profile.displayName}`,
        paper.deptCode
      );
      setAllPapers((prev) =>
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

  async function handleUpdatePermissionMatrix(next: PermissionMatrix) {
    if (!profile) return;
    setPermissionMatrix(next);
    if (isDemoMode && demoStore) {
      commitDemoStore({
        ...demoStore,
        permissionMatrix: next,
        auditLogs: [
          {
            id: generateDocId('log'),
            deptCode: 'IT',
            entityType: 'permissions',
            entityId: 'permission_matrix',
            entityTitle: 'Role & Module Permission Matrix',
            action: 'Permissions Updated',
            remarks: `Updated by ${profile.displayName}`,
            actorUid: profile.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
          },
          ...demoStore.auditLogs,
        ],
      });
      return;
    }
    await appendAuditLog(
      'permissions',
      'permission_matrix',
      'Role & Module Permission Matrix',
      'Permissions Updated',
      `Updated by ${profile.displayName}`
    );
  }

  async function handleResetPermissionMatrix() {
    await handleUpdatePermissionMatrix(DEFAULT_PERMISSION_MATRIX);
  }

  async function handleUpdateStaffMember(
    targetUser: UserProfile,
    updates: Partial<
      Pick<
        UserProfile,
        'role' | 'status' | 'departmentCode' | 'department' | 'assignedSubjectIds'
      >
    >
  ) {
    if (!profile) return;
    if (isDemoMode && demoStore) {
      let nextSubjects = demoStore.subjects;
      if (updates.assignedSubjectIds) {
        const assignedSet = new Set(updates.assignedSubjectIds);
        nextSubjects = demoStore.subjects.map((sub) => {
          const hasUser = sub.assignedFacultyIds.includes(targetUser.uid);
          if (assignedSet.has(sub.id) && !hasUser) {
            return {
              ...sub,
              assignedFacultyIds: [...sub.assignedFacultyIds, targetUser.uid],
            };
          }
          if (!assignedSet.has(sub.id) && hasUser) {
            return {
              ...sub,
              assignedFacultyIds: sub.assignedFacultyIds.filter(
                (id) => id !== targetUser.uid
              ),
            };
          }
          return sub;
        });
      }

      commitDemoStore({
        ...demoStore,
        subjects: nextSubjects,
        staffList: demoStore.staffList.map((u) =>
          u.uid === targetUser.uid ? { ...u, ...updates } : u
        ),
        auditLogs: [
          {
            id: generateDocId('log'),
            deptCode: updates.departmentCode || targetUser.departmentCode || 'IT',
            entityType: 'user',
            entityId: targetUser.uid,
            entityTitle: targetUser.displayName,
            action: 'Staff Permissions Updated',
            remarks: `Role: ${updates.role || targetUser.role} · Dept: ${updates.departmentCode || targetUser.departmentCode} · Status: ${updates.status || targetUser.status}`,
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
      if (updates.assignedSubjectIds) {
        const assignedSet = new Set(updates.assignedSubjectIds);
        for (const sub of allSubjects) {
          const hasUser = sub.assignedFacultyIds.includes(targetUser.uid);
          if (assignedSet.has(sub.id) && !hasUser) {
            await updateDoc(doc(db, 'subjects', sub.id), {
              assignedFacultyIds: [...sub.assignedFacultyIds, targetUser.uid],
              updatedAt: serverTimestamp(),
            });
          } else if (!assignedSet.has(sub.id) && hasUser) {
            await updateDoc(doc(db, 'subjects', sub.id), {
              assignedFacultyIds: sub.assignedFacultyIds.filter(
                (id) => id !== targetUser.uid
              ),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      await appendAuditLog(
        'user',
        targetUser.uid,
        targetUser.displayName,
        'Staff Permissions Updated',
        `Role: ${updates.role || targetUser.role} · Status: ${updates.status || targetUser.status}`,
        updates.departmentCode || targetUser.departmentCode
      );
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  }

  async function handleCreateStaffMember(
    newMember: Omit<UserProfile, 'createdAt' | 'updatedAt'>,
    demoPassword: string
  ) {
    if (!profile) return;
    if (
      staffList.some(
        (s) => s.email.toLowerCase() === newMember.email.trim().toLowerCase()
      )
    ) {
      throw new Error(
        `A staff account with email "${newMember.email}" already exists.`
      );
    }

    const cleanMember: UserProfile = {
      ...newMember,
      email: newMember.email.trim().toLowerCase(),
      displayName: newMember.displayName.trim(),
      departmentCode: newMember.departmentCode.toUpperCase(),
    };

    if (isDemoMode && demoStore) {
      const assignedSet = new Set(cleanMember.assignedSubjectIds);
      const nextSubjects = demoStore.subjects.map((sub) =>
        assignedSet.has(sub.id) && !sub.assignedFacultyIds.includes(cleanMember.uid)
          ? {
              ...sub,
              assignedFacultyIds: [...sub.assignedFacultyIds, cleanMember.uid],
            }
          : sub
      );
      commitDemoStore({
        ...demoStore,
        staffList: [...demoStore.staffList, cleanMember],
        staffCredentials: {
          ...(demoStore.staffCredentials || {}),
          [cleanMember.uid]: demoPassword.trim() || 'demo123',
        },
        subjects: nextSubjects,
        auditLogs: [
          {
            id: generateDocId('log'),
            deptCode: cleanMember.departmentCode,
            entityType: 'user',
            entityId: cleanMember.uid,
            entityTitle: cleanMember.displayName,
            action: 'Staff Account Created',
            remarks: `${cleanMember.role.toUpperCase()} · ${cleanMember.departmentCode} · ${cleanMember.assignedSubjectIds.length} subject(s)`,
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
      await setDoc(doc(db, 'users', cleanMember.uid), {
        ...cleanMember,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const assignedSet = new Set(cleanMember.assignedSubjectIds);
      for (const sub of allSubjects) {
        if (assignedSet.has(sub.id) && !sub.assignedFacultyIds.includes(cleanMember.uid)) {
          await updateDoc(doc(db, 'subjects', sub.id), {
            assignedFacultyIds: [...sub.assignedFacultyIds, cleanMember.uid],
            updatedAt: serverTimestamp(),
          });
        }
      }
      await appendAuditLog(
        'user',
        cleanMember.uid,
        cleanMember.displayName,
        'Staff Account Created',
        `${cleanMember.role.toUpperCase()} · ${cleanMember.departmentCode}`,
        cleanMember.departmentCode
      );
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${cleanMember.uid}`);
    }
  }

  async function handleReassignStaffSubjects(params: {
    subjectIds: string[];
    fromUserUid?: string;
    toUserUid?: string;
    perSubjectTargets?: Record<string, string>;
    deactivateFromUser?: boolean;
  }) {
    if (!profile) return;
    const {
      subjectIds,
      fromUserUid,
      toUserUid,
      perSubjectTargets,
      deactivateFromUser,
    } = params;
    const subjectIdSet = new Set(subjectIds);
    const getTargetUidForSubject = (subId: string) =>
      perSubjectTargets ? perSubjectTargets[subId] || '' : toUserUid || '';

    const sourceStaff = staffList.find((u) => u.uid === fromUserUid);
    const assignedToMap = new Map<string, string[]>();
    for (const subId of subjectIds) {
      const targetUid = getTargetUidForSubject(subId);
      if (targetUid) {
        assignedToMap.set(targetUid, [
          ...(assignedToMap.get(targetUid) || []),
          subId,
        ]);
      }
    }
    const primaryTargetUid =
      toUserUid || Array.from(assignedToMap.keys())[0] || '';
    const targetStaff = staffList.find((u) => u.uid === primaryTargetUid);

    if (isDemoMode && demoStore) {
      const nextSubjects = demoStore.subjects.map((sub) => {
        if (!subjectIdSet.has(sub.id)) return sub;
        let nextIds = fromUserUid
          ? sub.assignedFacultyIds.filter((id) => id !== fromUserUid)
          : [...sub.assignedFacultyIds];
        const targetUid = getTargetUidForSubject(sub.id);
        if (targetUid && !nextIds.includes(targetUid)) {
          nextIds = [...nextIds, targetUid];
        }
        return { ...sub, assignedFacultyIds: nextIds };
      });

      const nextStaffList = demoStore.staffList.map((u) => {
        if (fromUserUid && u.uid === fromUserUid) {
          return {
            ...u,
            assignedSubjectIds: u.assignedSubjectIds.filter(
              (sid) => !subjectIdSet.has(sid)
            ),
            ...(deactivateFromUser ? { status: 'inactive' as const } : {}),
          };
        }
        const addedForUser = assignedToMap.get(u.uid);
        if (addedForUser && addedForUser.length > 0) {
          return {
            ...u,
            assignedSubjectIds: Array.from(
              new Set([...u.assignedSubjectIds, ...addedForUser])
            ),
          };
        }
        return u;
      });

      const actionLabel = deactivateFromUser
        ? 'Staff Deactivated'
        : 'Subjects Reassigned';
      const remarksText = [
        sourceStaff ? `Staff: ${sourceStaff.displayName}` : '',
        assignedToMap.size > 0
          ? `Reassigned ${Array.from(assignedToMap.values()).flat().length} subject(s)`
          : 'No subjects reassigned',
      ]
        .filter(Boolean)
        .join(' · ');

      commitDemoStore({
        ...demoStore,
        subjects: nextSubjects,
        staffList: nextStaffList,
        auditLogs: [
          {
            id: generateDocId('log'),
            deptCode:
              targetStaff?.departmentCode ||
              sourceStaff?.departmentCode ||
              activeDeptCode,
            entityType: 'user',
            entityId: fromUserUid || primaryTargetUid || 'reassignment',
            entityTitle:
              sourceStaff?.displayName ||
              targetStaff?.displayName ||
              'Subject Reassignment',
            action: actionLabel,
            remarks: remarksText,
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
      for (const sub of allSubjects) {
        if (!subjectIdSet.has(sub.id)) continue;
        let nextIds = fromUserUid
          ? sub.assignedFacultyIds.filter((id) => id !== fromUserUid)
          : [...sub.assignedFacultyIds];
        const targetUid = getTargetUidForSubject(sub.id);
        if (targetUid && !nextIds.includes(targetUid)) {
          nextIds = [...nextIds, targetUid];
        }
        await updateDoc(doc(db, 'subjects', sub.id), {
          assignedFacultyIds: nextIds,
          updatedAt: serverTimestamp(),
        });
      }

      if (sourceStaff) {
        await updateDoc(doc(db, 'users', sourceStaff.uid), {
          assignedSubjectIds: sourceStaff.assignedSubjectIds.filter(
            (sid) => !subjectIdSet.has(sid)
          ),
          ...(deactivateFromUser ? { status: 'inactive' } : {}),
          updatedAt: serverTimestamp(),
        });
      }

      for (const [targetUid, addedSubIds] of assignedToMap.entries()) {
        const tUser = staffList.find((u) => u.uid === targetUid);
        if (!tUser) continue;
        await updateDoc(doc(db, 'users', tUser.uid), {
          assignedSubjectIds: Array.from(
            new Set([...tUser.assignedSubjectIds, ...addedSubIds])
          ),
          updatedAt: serverTimestamp(),
        });
      }

      await appendAuditLog(
        'user',
        fromUserUid || primaryTargetUid || 'reassignment',
        sourceStaff?.displayName || targetStaff?.displayName || 'Subject Reassignment',
        deactivateFromUser ? 'Staff Deactivated' : 'Subjects Reassigned',
        `${subjectIds.length} subject(s) updated`,
        targetStaff?.departmentCode || sourceStaff?.departmentCode || activeDeptCode
      );
      await loadWorkspaceData(profile);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users');
    }
  }

  // Scoped datasets driven by active department (+ LN shared languages) and role
  const scopedSubjects = useMemo(() => {
    if (!profile || effectiveRole === 'exam_cell') return [];
    return allSubjects.filter((s) => {
      const matchesDeptScope =
        s.deptCode === activeDeptCode ||
        s.deptCode === 'LN' ||
        Boolean(s.isCommonLanguage);
      if (!matchesDeptScope) return false;
      return isSubjectVisibleToUser(s, effectiveRole, activeDeptCode, profile.uid);
    });
  }, [allSubjects, profile, effectiveRole, activeDeptCode]);

  const scopedSubjectIds = useMemo(
    () => new Set(scopedSubjects.map((s) => s.id)),
    [scopedSubjects]
  );

  const scopedQuestions = useMemo(() => {
    if (!profile || effectiveRole === 'exam_cell') return [];
    return allQuestions.filter((q) => scopedSubjectIds.has(q.subjectId));
  }, [allQuestions, scopedSubjectIds, profile, effectiveRole]);

  const scopedBlueprints = useMemo(() => {
    if (!profile || effectiveRole === 'exam_cell') return [];
    return allBlueprints.filter(
      (bp) =>
        scopedSubjectIds.has(bp.subjectId) ||
        bp.deptCode === activeDeptCode ||
        bp.deptCode === 'LN'
    );
  }, [allBlueprints, scopedSubjectIds, profile, effectiveRole, activeDeptCode]);

  const scopedPapers = useMemo(() => {
    if (!profile) return [];
    if (effectiveRole === 'exam_cell') {
      return allPapers.filter(
        (p) =>
          p.status === 'Approved' ||
          p.status === 'Finalized' ||
          p.status === 'Printed'
      );
    }
    return allPapers.filter((p) => scopedSubjectIds.has(p.subjectId));
  }, [allPapers, scopedSubjectIds, profile, effectiveRole]);

  const activeDept: Department = useMemo(
    () =>
      departments.find((d) => d.code === activeDeptCode) || {
        code: activeDeptCode,
        name: activeDeptCode,
        status: 'active',
      },
    [departments, activeDeptCode]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-600">Loading Hindustan College QAPGS...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <LoginScreen
        onDemoLogin={handleDemoLogin}
        onQuickDemoLogin={handleQuickDemoLogin}
        onGoogleSignIn={handleGoogleSignIn}
        onResetLockout={() => {
          setFailedAttempts(0);
          setAuthError(null);
        }}
        signingIn={signingIn}
        error={authError}
        logoutMessage={logoutNotice}
        failedAttempts={failedAttempts}
        isLocked={isLocked}
      />
    );
  }

  if (profile.status === 'inactive') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h1 className="text-lg font-semibold text-slate-900">
            Account deactivated
          </h1>
          <p className="text-sm text-slate-600">
            Your staff account ({profile.email}) is currently inactive. Please contact the QAPGS Administrator.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const allowedModules = getAllowedModules(permissionMatrix, effectiveRole);
  const currentTab: WorkspaceTab = hasModulePermission(
    permissionMatrix,
    effectiveRole,
    activeTab
  )
    ? activeTab
    : allowedModules[0] || 'dashboard';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-50 text-slate-900 flex">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
            <span className="font-display text-base font-extrabold tracking-tight text-slate-900 block">
              Hindustan College · QAPGS
            </span>
            <span className="text-xs font-bold text-blue-900 mt-0.5 block">
              {ROLE_DEFINITIONS[effectiveRole].label} · {activeDept.code}
            </span>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {allowedModules.map((mod) => {
              const active = currentTab === mod;
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setActiveTab(mod)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg transition-all whitespace-nowrap ${
                    active
                      ? 'bg-blue-900 text-white font-bold shadow-sm'
                      : 'text-slate-700 font-semibold hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {TAB_ICONS[mod]}
                  <span>{MODULE_META[mod].label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200 bg-slate-50/60">
            <p className="text-xs font-bold text-slate-900 truncate">
              {profile.displayName}
            </p>
            <p className="text-xs font-medium text-slate-600 truncate mt-0.5">
              {profile.email}
            </p>
          </div>
        </aside>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="no-print fixed inset-0 z-50 lg:hidden flex">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 bg-slate-900/45"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.aside
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-72 max-w-xs bg-white h-full flex flex-col border-r border-slate-200 z-10"
              >
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
                  <div>
                    <span className="font-display text-base font-extrabold text-slate-900 block">
                      Hindustan College · QAPGS
                    </span>
                    <span className="text-xs font-bold text-blue-900">
                      {ROLE_DEFINITIONS[effectiveRole].label} · {activeDept.code}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 text-slate-600 hover:text-slate-900 rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                  {allowedModules.map((mod) => {
                    const active = currentTab === mod;
                    return (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => {
                          setActiveTab(mod);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg whitespace-nowrap ${
                          active
                            ? 'bg-blue-900 text-white font-bold shadow-sm'
                            : 'text-slate-700 font-semibold hover:bg-slate-100'
                        }`}
                      >
                        {TAB_ICONS[mod]}
                        <span>{MODULE_META[mod].label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="p-4 border-t border-slate-200 bg-slate-50/60">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {profile.displayName}
                  </p>
                  <p className="text-xs font-medium text-slate-600 truncate mt-0.5">
                    {profile.email}
                  </p>
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <header className="no-print h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-700 hover:text-slate-900 rounded-lg"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  {MODULE_META[currentTab].label}
                </h2>
                <p className="text-xs font-medium text-slate-600 hidden sm:block truncate">
                  {MODULE_META[currentTab].description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {loadingData && (
                <span className="text-xs font-semibold text-blue-900">Syncing...</span>
              )}
              <span className="text-xs font-bold text-blue-950 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg hidden md:inline whitespace-nowrap">
                {effectiveRole === 'exam_cell'
                  ? 'Exam Cell Print Desk'
                  : `${activeDept.name} (${activeDept.code}) + Common Languages (LN)`}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 hover:border-slate-400 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {workspaceNotice && (
              <div className="mb-6 highlight-blue p-3.5 rounded-xl flex items-center justify-between gap-4 text-sm font-semibold">
                <span>{workspaceNotice}</span>
                <button
                  type="button"
                  onClick={() => setWorkspaceNotice(null)}
                  className="text-xs font-bold text-blue-950 hover:underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}
            <AnimatePresence mode="wait">
              <motion.div
                key={currentTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
          {currentTab === 'dashboard' && (
            <OverviewDashboard
              profile={profile}
              effectiveRole={effectiveRole}
              activeDept={activeDept}
              allowedModules={allowedModules}
              subjects={scopedSubjects}
              questions={scopedQuestions}
              papers={scopedPapers}
              notifications={notifications}
              seeding={seeding}
              onSeedStarterData={handleSeedStarterData}
              onMarkNotificationRead={handleMarkNotificationRead}
              onNavigate={(tab, preset) => {
                if (tab === 'roles_permissions') setSettingsInitialTab('general');
                if (tab === 'generate_paper' && preset) {
                  setGeneratorPreset(preset);
                }
                setActiveTab(tab);
              }}
            />
          )}

          {currentTab === 'academic_setup' && (
            <AcademicSetup
              profile={profile}
              departments={departments}
              subjects={allSubjects}
              staffList={staffList}
              onSaveDepartment={handleSaveDepartment}
              onSaveSubject={handleSaveSubject}
              onCreateStaffMember={handleCreateStaffMember}
            />
          )}

          {currentTab === 'syllabus' && (
            <DepartmentSetup
              profile={profile}
              effectiveRole={effectiveRole}
              activeDeptCode={activeDeptCode}
              subjects={scopedSubjects}
              onToggleSyllabusLock={handleToggleSyllabusLock}
              onUpdateSubjectSyllabus={handleUpdateSubjectSyllabus}
            />
          )}

          {currentTab === 'question_bank' && (
            <QuestionBankStudio
              profile={profile}
              effectiveRole={effectiveRole}
              subjects={scopedSubjects}
              questions={scopedQuestions}
              allBankQuestions={allQuestions}
              onSaveQuestion={handleSaveQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onReviewQuestion={handleReviewQuestion}
              onBulkImportQuestions={handleBulkImportQuestions}
            />
          )}

          {currentTab === 'paper_patterns' && (
            <PaperPatternsStudio
              profile={profile}
              subjects={scopedSubjects}
              blueprints={scopedBlueprints}
              onSaveBlueprint={handleSaveBlueprint}
            />
          )}

          {currentTab === 'generate_paper' && (
            <PaperGeneratorStudio
              profile={profile}
              subjects={scopedSubjects}
              blueprints={scopedBlueprints}
              questions={scopedQuestions}
              existingPapers={scopedPapers}
              initialPreset={generatorPreset}
              onSavePaper={handleSavePaper}
            />
          )}

          {currentTab === 'review_approval' && (
            <ReviewAndPapers
              mode="review_approval"
              profile={profile}
              effectiveRole={effectiveRole}
              papers={scopedPapers}
              auditLogs={auditLogs}
              onReviewPaper={handleReviewPaper}
              onTrackDownload={handleTrackDownload}
              onClonePaper={handleClonePaper}
            />
          )}

          {currentTab === 'paper_history' && (
            <ReviewAndPapers
              mode="paper_history"
              profile={profile}
              effectiveRole={effectiveRole}
              papers={scopedPapers}
              auditLogs={auditLogs}
              onReviewPaper={handleReviewPaper}
              onTrackDownload={handleTrackDownload}
              onClonePaper={handleClonePaper}
            />
          )}

          {currentTab === 'reports' && (
            <AnalyticsAndStaff
              mode="reports"
              profile={profile}
              effectiveRole={effectiveRole}
              activeDeptCode={activeDeptCode}
              onSwitchDept={handleSwitchDept}
              isDemoMode={isDemoMode}
              onResetDemo={handleResetDemo}
              departments={departments}
              subjects={scopedSubjects}
              questions={scopedQuestions}
              allBankQuestions={allQuestions}
              papers={scopedPapers}
              staffList={staffList}
              auditLogs={auditLogs}
              permissionMatrix={permissionMatrix}
              onUpdatePermissionMatrix={handleUpdatePermissionMatrix}
              onResetPermissionMatrix={handleResetPermissionMatrix}
              onUpdateStaffMember={handleUpdateStaffMember}
              onCreateStaffMember={handleCreateStaffMember}
              onReassignStaffSubjects={handleReassignStaffSubjects}
            />
          )}

          {currentTab === 'roles_permissions' && (
            <AnalyticsAndStaff
              key={`settings_${settingsInitialTab}`}
              mode="roles_permissions"
              profile={profile}
              effectiveRole={effectiveRole}
              activeDeptCode={activeDeptCode}
              onSwitchDept={handleSwitchDept}
              isDemoMode={isDemoMode}
              onResetDemo={handleResetDemo}
              onOpenResetModal={
                effectiveRole === 'admin'
                  ? () => setShowResetModal(true)
                  : undefined
              }
              departments={departments}
              subjects={allSubjects}
              questions={allQuestions}
              allBankQuestions={allQuestions}
              papers={allPapers}
              staffList={staffList}
              auditLogs={auditLogs}
              permissionMatrix={permissionMatrix}
              onUpdatePermissionMatrix={handleUpdatePermissionMatrix}
              onResetPermissionMatrix={handleResetPermissionMatrix}
              onUpdateStaffMember={handleUpdateStaffMember}
              onCreateStaffMember={handleCreateStaffMember}
              onReassignStaffSubjects={handleReassignStaffSubjects}
              initialSettingsTab={settingsInitialTab}
            />
          )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <ResetWorkspaceModal
          open={showResetModal}
          resetting={resettingWorkspace}
          counts={{
            subjects: allSubjects.length,
            blueprints: allBlueprints.length,
            questions: allQuestions.length,
            papers: allPapers.length,
          }}
          onClose={() => setShowResetModal(false)}
          onConfirmReset={handleResetWorkspace}
        />
      </div>
    </MotionConfig>
  );
}
