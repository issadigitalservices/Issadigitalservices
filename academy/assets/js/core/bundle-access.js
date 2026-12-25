"use strict";

/* ==========================================================================
   ISSA Academy
   Bundle Access & Course Resolution Helper
   ========================================================================== */

import { db } from "./firebase-config.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    where
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

const BUNDLE_CACHE_TTL_MS = 5 * 60 * 1000;
const courseCache = new Map();

export async function getCourseCached(courseId) {
    if (!courseId) return null;

    const cached = courseCache.get(courseId);
    if (cached && Date.now() - cached.ts < BUNDLE_CACHE_TTL_MS) {
        return cached.data;
    }

    const snap = await getDoc(doc(db, "courses", courseId));
    const data = snap.exists() ? { id: snap.id, ...snap.data() } : null;
    courseCache.set(courseId, { data, ts: Date.now() });
    return data;
}

export function getBundleChildIds(course) {
    if (!course) return [];
    if (Array.isArray(course.includedCourseIds)) {
        return course.includedCourseIds.filter(Boolean);
    }
    if (Array.isArray(course.bundleCourses)) {
        return course.bundleCourses.filter(Boolean);
    }
    return [];
}

/**
 * Resolves approved direct enrollments and expands any bundle course
 * into its linked child courses.
 *
 * Returns:
 * - directEnrollments: Map<courseId, enrollmentData>
 * - grantedByBundle: Map<childCourseId, { bundleId, bundleTitle, enrollment }>
 * - bundleCourseIds: Set<bundleCourseId>
 */
export async function resolveStudentCourseAccess(studentId) {
    const directEnrollments = new Map(); // courseId -> enrollment data
    const grantedByBundle = new Map();   // childCourseId -> { bundleId, bundleTitle, enrollment }
    const bundleCourseIds = new Set();   // IDs of bundle courses expanded into child courses

    if (!studentId) {
        return { directEnrollments, grantedByBundle, bundleCourseIds };
    }

    const snapshot = await getDocs(
        query(
            collection(db, "enrollments"),
            where("studentId", "==", studentId),
            where("approvalStatus", "==", "Approved")
        )
    );

    snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data.courseId) {
            directEnrollments.set(data.courseId, { id: docSnap.id, ...data });
        }
    });

    const uniqueIds = [...directEnrollments.keys()];
    const courseDocs = await Promise.all(uniqueIds.map(id => getCourseCached(id)));

    for (const course of courseDocs) {
        if (!course) continue;
        const children = getBundleChildIds(course);
        if (course.isBundle || children.length > 0) {
            bundleCourseIds.add(course.id);
            const parentEnrollment = directEnrollments.get(course.id);
            for (const childId of children) {
                if (!grantedByBundle.has(childId)) {
                    grantedByBundle.set(childId, {
                        bundleId: course.id,
                        bundleTitle: course.title || "Bundle",
                        enrollment: parentEnrollment
                    });
                }
            }
        }
    }

    return { directEnrollments, grantedByBundle, bundleCourseIds };
}