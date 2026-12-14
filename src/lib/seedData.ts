import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { createInitialDemoState } from './demoData';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { UserProfile } from '../types/qapgs';

export async function seedHindustanItStarterData(user: UserProfile): Promise<void> {
  const uid = user.uid;
  const seed = createInitialDemoState();

  // Commit subjects + blueprints first so question subject exists() rules pass
  try {
    const batch1 = writeBatch(db);
    for (const sub of seed.subjects) {
      batch1.set(doc(db, 'subjects', sub.id), {
        ...sub,
        assignedFacultyIds: Array.from(new Set([...sub.assignedFacultyIds, uid])),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const bp of seed.blueprints) {
      batch1.set(doc(db, 'blueprints', bp.id), {
        ...bp,
        createdBy: uid,
        createdByName: user.displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'subjects');
  }

  try {
    const batch2 = writeBatch(db);
    for (const q of seed.questions) {
      batch2.set(doc(db, 'questions', q.id), {
        ...q,
        createdBy: uid,
        createdByName: user.displayName,
        reviewedBy: q.status === 'Approved' ? uid : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'questions');
  }
}
