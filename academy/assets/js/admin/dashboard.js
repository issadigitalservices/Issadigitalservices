"use strict";

/* ==========================================================
   ISSA ACADEMY
   OPTIMIZED ADMIN DASHBOARD
   ========================================================== */

import {
    auth,
    db
} from "../core/firebase-config.js";

import {
    requireAdmin
} from "../core/auth-guard.js";

import {
    signOut
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

import {
    collection,
    getDocsFromServer,
    getCountFromServer,
    query,
    where
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";


/* ==========================================================
   AUTHENTICATION
   ========================================================== */

await requireAdmin();


/* ==========================================================
   DOM ELEMENTS
   ========================================================== */

const $ = id => document.getElementById(id);

const totalStudents = $("totalStudents");

const totalCourses = $("totalCourses");

const totalLessons = $("totalLessons");

const totalRevenue = $("totalRevenue");

const totalDueAmount = $("totalDueAmount");

const refreshButton = $("refreshDashboardBtn");

const lastUpdated = $("dashboardLastUpdated");

const toastContainer = $("toastContainer");


/* ==========================================================
   CACHE SETTINGS
   ========================================================== */

const CACHE_KEY =

    `issa_admin_dashboard_v4_${auth.currentUser.uid}`;

const CACHE_DURATION = 5 * 60 * 1000;

let loadingDashboard = false;


/* ==========================================================
   HELPERS
   ========================================================== */

function roundMoney(value) {

    return Math.round(

        (Number(value) + Number.EPSILON) * 100

    ) / 100;

}


function formatMoney(value) {

    return "₹ " + Number(value).toLocaleString(

        "en-IN",

        {

            minimumFractionDigits: 0,

            maximumFractionDigits: 2

        }

    );

}


/* ==========================================================
   PAYMENT CALCULATION
   SAME LOGIC AS ADMIN PAYMENTS PAGE
   ========================================================== */

function getPaymentAmounts(enrollment) {

    /* ONLY APPROVED ENROLLMENTS */

    if (enrollment.approvalStatus !== "Approved") {

        return {

            received: 0,

            due: 0

        };

    }


    /* AUTOMATIC FREE BONUS */

    if (enrollment.enrollmentType === "Free Bonus") {

        return {

            received: 0,

            due: 0

        };

    }


    /* NEW PAYMENT RECORDS */

    const hasActualPayment =

        enrollment.paymentRecordVersion === 1 &&

        typeof enrollment.agreedFee === "number" &&

        typeof enrollment.amountPaid === "number" &&

        Number.isFinite(enrollment.agreedFee) &&

        Number.isFinite(enrollment.amountPaid) &&

        enrollment.agreedFee >= 0 &&

        enrollment.amountPaid >= 0 &&

        enrollment.amountPaid <= enrollment.agreedFee;


    if (hasActualPayment) {

        const fee = roundMoney(enrollment.agreedFee);

        const paid = roundMoney(enrollment.amountPaid);

        return {

            received: paid,

            due: roundMoney(

                Math.max(0, fee - paid)

            )

        };

    }


    /* HISTORICAL PAYMENTS - ASSUME FULLY PAID */

    const originalFee = Number(

        enrollment.originalCourseFee ??

        enrollment.coursePrice ??

        enrollment.price ??

        0

    );

    return {

        received:

            Number.isFinite(originalFee) && originalFee >= 0

                ? roundMoney(originalFee)

                : 0,

        due: 0

    };

}


/* ==========================================================
   CACHE
   ========================================================== */

function getCachedDashboard() {

    try {

        const raw = sessionStorage.getItem(CACHE_KEY);

        if (!raw) return null;

        const cached = JSON.parse(raw);

        const age = Date.now() - cached.updatedAt;

        if (

            !Number.isFinite(age) ||

            age < 0 ||

            age >= CACHE_DURATION

        ) {

            return null;

        }

        return cached;

    } catch (error) {

        return null;

    }

}


function saveDashboardCache(data) {

    try {

        sessionStorage.setItem(

            CACHE_KEY,

            JSON.stringify(data)

        );

    } catch (error) {

        console.warn("Dashboard cache unavailable.");

    }

}


/* ==========================================================
   DISPLAY STATISTICS
   ========================================================== */

function renderDashboard(data) {

    totalStudents.textContent =
        data.students.toLocaleString("en-IN");

    totalCourses.textContent =
        data.courses.toLocaleString("en-IN");

    totalLessons.textContent =
        data.lessons.toLocaleString("en-IN");

    totalRevenue.textContent =
        formatMoney(data.revenue);

    totalDueAmount.textContent =
        formatMoney(data.due);

        initializePerformanceReport(data.report);

    const date = new Date(data.updatedAt);

    lastUpdated.textContent =

        "Last updated: " +

        date.toLocaleString("en-IN", {

            day: "numeric",

            month: "short",

            hour: "2-digit",

            minute: "2-digit",

            hour12: true

        });

}


/* ==========================================================
   LOAD DASHBOARD
   ========================================================== */

async function loadDashboard(forceRefresh = false) {

    if (loadingDashboard) return;


    /* USE CACHE WHEN AVAILABLE */

    if (!forceRefresh) {

        const cached = getCachedDashboard();

        if (cached) {

            renderDashboard(cached);

            return;

        }

    }


    loadingDashboard = true;

    refreshButton.disabled = true;

    refreshButton.innerHTML = `

        <i class="fa-solid fa-spinner fa-spin"></i>

        Loading...

    `;


    try {

        /* ONLY FOUR QUERIES */

        const [

            studentsSnapshot,

            coursesSnapshot,

            lessonsSnapshot,

            enrollmentsSnapshot

        ] = await Promise.all([

            getDocsFromServer(

    collection(db, "students")

),

            getCountFromServer(

                collection(db, "courses")

            ),

            getCountFromServer(

                collection(db, "lessons")

            ),

            getDocsFromServer(

                query(

                    collection(db, "enrollments"),

                    where("approvalStatus", "==", "Approved")

                )

            )

        ]);


        /* REVENUE AND DUE FROM SAME QUERY */

        let revenue = 0;

        let due = 0;

        enrollmentsSnapshot.forEach(docSnap => {

            const enrollment = docSnap.data();

            const amounts = getPaymentAmounts(enrollment);

            revenue += amounts.received;

            due += amounts.due;

        });


        const dashboardData = {

            students: studentsSnapshot.size,

report: buildPerformanceReport(
    studentsSnapshot,
    enrollmentsSnapshot
),

            courses: coursesSnapshot.data().count,

            lessons: lessonsSnapshot.data().count,

            revenue: roundMoney(revenue),

            due: roundMoney(due),

            updatedAt: Date.now()

        };


        saveDashboardCache(dashboardData);

        renderDashboard(dashboardData);


        if (forceRefresh) {

            showToast("Dashboard updated successfully.");

        }

    } catch (error) {

        console.error(error);

        lastUpdated.textContent =

            "Unable to refresh. Displayed values may be outdated.";

        showToast(

            "Unable to refresh dashboard.",

            "error"

        );

    } finally {

        loadingDashboard = false;

        refreshButton.disabled = false;

        refreshButton.innerHTML = `

            <i class="fa-solid fa-rotate-right"></i>

            Refresh

        `;

    }

}


/* ==========================================================
   MANUAL REFRESH
   ========================================================== */

refreshButton.addEventListener("click", () => {

    loadDashboard(true);

});


/* ==========================================================
   TOAST
   ========================================================== */

function showToast(message, type = "success") {

    if (!toastContainer) {

        alert(message);

        return;

    }

    const toast = document.createElement("div");

    toast.className = `toast ${type}`;

    toast.textContent = message;

    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {

        toast.classList.add("show");

    });

    setTimeout(() => {

        toast.remove();

    }, 3000);

}


/* ==========================================================
   LOGOUT
   ========================================================== */

const logoutButton =

    document.querySelector("#logoutBtn") ||

    document.querySelector('a[href="../index.html"]');

if (logoutButton) {

    logoutButton.addEventListener("click", async event => {

        event.preventDefault();

        try {

            sessionStorage.removeItem(CACHE_KEY);

            await signOut(auth);

            location.replace("../student/login.html");

        } catch (error) {

            showToast("Logout failed.", "error");

        }

    });

}


/* ==========================================================
   INITIALIZE - NO AUTO REFRESH OR REAL-TIME LISTENERS
   ========================================================== */

/* ==========================================================
   MONTHLY AND YEARLY PERFORMANCE REPORT
   ========================================================== */

const REPORT_MONTHS = [
    "January", "February", "March",
    "April", "May", "June",
    "July", "August", "September",
    "October", "November", "December"
];

const reportType = $("reportType");
const reportMonth = $("reportMonth");
const reportYear = $("reportYear");

let performanceData = null;

reportMonth.value = String(new Date().getMonth() + 1);


/* ==========================================================
   REPORT DATE HELPERS - INDIA TIME
   ========================================================== */

function reportDate(value) {

    if (!value) return null;

    try {

        const date = typeof value.toDate === "function"
            ? value.toDate()
            : new Date(value);

        return Number.isFinite(date.getTime())
            ? date
            : null;

    } catch {

        return null;

    }

}


function reportMonthKey(value) {

    const date = reportDate(value);

    if (!date) return null;

    const parts = new Intl.DateTimeFormat("en-CA", {

        timeZone: "Asia/Kolkata",

        year: "numeric",

        month: "2-digit"

    }).formatToParts(date);

    const year = parts.find(p => p.type === "year").value;

    const month = parts.find(p => p.type === "month").value;

    return `${year}-${month}`;

}


function emptyReportMonth() {

    return {

        registrations: 0,

        admissions: 0,

        converted: 0,

        fees: 0,

        revenue: 0,

        due: 0,

        discount: 0,

        freeCourses: 0,

        courses: {}

    };

}


/* ==========================================================
   BUILD REPORT FROM EXISTING FIRESTORE SNAPSHOTS
   ========================================================== */

function buildPerformanceReport(
    studentsSnapshot,
    enrollmentsSnapshot
) {

    const months = {};

    const registrations = new Map();

    const firstAdmissions = new Map();

    const missing = {

        registrations: 0,

        admissions: 0,

        payments: 0,

        estimatedPayments: 0

    };


    function getMonth(key) {

        if (!months[key]) {

            months[key] = emptyReportMonth();

        }

        return months[key];

    }


    function getCourse(bucket, enrollment) {

        const courseId = String(
            enrollment.courseId || "unknown"
        );

        if (!bucket.courses[courseId]) {

            bucket.courses[courseId] = {

                name: enrollment.courseName || "Unknown Course",

                admissions: 0,

                fees: 0,

                revenue: 0,

                due: 0

            };

        }

        return bucket.courses[courseId];

    }


    /* STUDENT REGISTRATIONS */

    studentsSnapshot.forEach(docSnap => {

        const student = docSnap.data();

        const date = reportDate(

            student.createdAt ??

            student.registeredAt ??

            student.registrationDate

        );

        const key = reportMonthKey(date);

        if (!key) {

            missing.registrations++;

            return;

        }

        getMonth(key).registrations++;

        registrations.set(docSnap.id, date);

        if (student.uid) {

            registrations.set(student.uid, date);

        }

        if (student.studentId) {

            registrations.set(student.studentId, date);

        }

    });


    /* APPROVED ENROLLMENTS */

    enrollmentsSnapshot.forEach(docSnap => {

        const enrollment = docSnap.data();

        if (enrollment.approvalStatus !== "Approved") {

            return;

        }

        const admissionDate = reportDate(

            enrollment.approvedAt ??

            enrollment.createdAt

        );

        const admissionKey = reportMonthKey(admissionDate);


        /* FREE WORD BONUS */

        if (enrollment.enrollmentType === "Free Bonus") {

            if (admissionKey) {

                getMonth(admissionKey).freeCourses++;

            }

            return;

        }


        /* EXISTING PAYMENT CALCULATION */

        const amounts = getPaymentAmounts(enrollment);

        const agreedFee = roundMoney(

            amounts.received + amounts.due

        );

        const originalValue = Number(

            enrollment.originalCourseFee ??

            enrollment.coursePrice ??

            enrollment.price ??

            0

        );

        const originalFee = Number.isFinite(originalValue)

            ? Math.max(0, originalValue)

            : agreedFee;

        const discount = Math.max(

            0,

            originalFee - agreedFee

        );


        /* UNIQUE FIRST ADMISSION */

        if (admissionDate && enrollment.studentId) {

            const previous = firstAdmissions.get(

                enrollment.studentId

            );

            if (!previous || admissionDate < previous) {

                firstAdmissions.set(

                    enrollment.studentId,

                    admissionDate

                );

            }

        }


        /* COURSE FEES AND CURRENT OUTSTANDING */

        if (admissionKey) {

            const bucket = getMonth(admissionKey);

            bucket.fees += agreedFee;

            bucket.due += amounts.due;

            bucket.discount += discount;

            const course = getCourse(bucket, enrollment);

            course.admissions++;

            course.fees += agreedFee;

            course.due += amounts.due;

        } else {

            missing.admissions++;

        }


        /* RECORD PAYMENT IN ITS ACTUAL MONTH */

        function addRevenue(amount, date, estimated = false) {

            const key = reportMonthKey(date);

            if (!key) {

                missing.payments++;

                return;

            }

            const bucket = getMonth(key);

            bucket.revenue += amount;

            getCourse(bucket, enrollment).revenue += amount;

            if (estimated) {

                missing.estimatedPayments++;

            }

        }


        /* PAYMENT HISTORY */

        const history = Array.isArray(enrollment.paymentHistory)

            ? enrollment.paymentHistory

            : [];

        let recordedTotal = 0;

        if (enrollment.paymentRecordVersion === 1) {

            history.forEach(entry => {

                const amount = Number(entry.amount);

                if (!Number.isFinite(amount) || amount === 0) {

                    return;

                }

                recordedTotal += amount;

                const actualDate = reportDate(entry.paymentDate);

                if (entry.type === "Correction") {

                    addRevenue(

                        amount,

                        entry.recordedAt ?? admissionDate,

                        true

                    );

                } else if (actualDate) {

                    addRevenue(amount, actualDate);

                } else {

                    addRevenue(amount, admissionDate, true);

                }

            });

        }


        /* HISTORICAL PAYMENTS AND UNDATED BALANCES */

        const remaining = roundMoney(

            amounts.received - recordedTotal

        );

        if (remaining !== 0) {

            addRevenue(

                remaining,

                admissionDate,

                true

            );

        }

    });


    /* COUNT EACH NEW STUDENT ONLY ONCE */

    firstAdmissions.forEach((date, studentId) => {

        const key = reportMonthKey(date);

        if (key) {

            getMonth(key).admissions++;

        }

        const registeredDate = registrations.get(studentId);

        if (registeredDate && date >= registeredDate) {

            const registrationKey = reportMonthKey(

                registeredDate

            );

            if (registrationKey) {

                getMonth(registrationKey).converted++;

            }

        }

    });


    return {

        months,

        missing

    };

}


/* ==========================================================
   INITIALIZE REPORT FILTERS
   ========================================================== */

function initializePerformanceReport(data) {

    if (!data || !data.months) return;

    performanceData = data;

    const currentKey = reportMonthKey(new Date());

    const currentYear = Number(currentKey.slice(0, 4));

    const previousYear = reportYear.value;

    const years = [

        ...new Set([

            currentYear,

            ...Object.keys(data.months).map(

                key => Number(key.slice(0, 4))

            )

        ])

    ].sort((a, b) => b - a);

    reportYear.innerHTML = "";

    years.forEach(year => {

        const option = document.createElement("option");

        option.value = String(year);

        option.textContent = year;

        reportYear.appendChild(option);

    });

    reportYear.value = years.includes(Number(previousYear))

        ? previousYear

        : String(currentYear);

    renderPerformanceReport();

}


/* ==========================================================
   GET SELECTED PERIOD TOTALS
   ========================================================== */

function getSelectedReport() {

    const result = emptyReportMonth();

    if (!performanceData) return result;

    const year = reportYear.value;

    const month = reportMonth.value.padStart(2, "0");

    const selectedKey = `${year}-${month}`;

    Object.entries(performanceData.months)

        .forEach(([key, data]) => {

            const include = reportType.value === "yearly"

                ? key.startsWith(`${year}-`)

                : key === selectedKey;

            if (!include) return;

            [

                "registrations",

                "admissions",

                "converted",

                "fees",

                "revenue",

                "due",

                "discount",

                "freeCourses"

            ].forEach(field => {

                result[field] += data[field] || 0;

            });

            Object.entries(data.courses).forEach(

                ([courseId, course]) => {

                    if (!result.courses[courseId]) {

                        result.courses[courseId] = {

                            name: course.name,

                            admissions: 0,

                            fees: 0,

                            revenue: 0,

                            due: 0

                        };

                    }

                    const target = result.courses[courseId];

                    [

                        "admissions",

                        "fees",

                        "revenue",

                        "due"

                    ].forEach(field => {

                        target[field] += course[field] || 0;

                    });

                }

            );

        });

    return result;

}


/* ==========================================================
   DISPLAY REPORT
   ========================================================== */

function renderPerformanceReport() {

    if (!performanceData) return;

    $("reportMonthGroup").hidden =

        reportType.value === "yearly";

    const report = getSelectedReport();

    $("reportRegistrations").textContent =

        report.registrations;

    $("reportAdmissions").textContent =

        report.admissions;

    $("reportConversion").textContent =

        report.registrations > 0

            ? (

                report.converted /

                report.registrations * 100

            ).toFixed(1) + "%"

            : "—";

    $("reportFees").textContent =

        formatMoney(roundMoney(report.fees));

    $("reportRevenue").textContent =

        formatMoney(roundMoney(report.revenue));

    $("reportDue").textContent =

        formatMoney(roundMoney(report.due));

    $("reportDiscount").textContent =

        formatMoney(roundMoney(report.discount));

    $("reportFreeCourses").textContent =

        report.freeCourses;

    

    renderCourseReport(report);

    renderMonthlyBreakdown();

    const missing = performanceData.missing;

    $("reportDataNote").textContent =

        "Historical payments without receipt dates are estimated " +

        "using enrollment approval dates. Payment corrections " +

        "are included in their recorded month. Outstanding " +

        "amounts reflect current balances grouped by admission month. " +

        "Conversion shows the percentage of registrations in the " +

        "selected period that have since been admitted. " +

        `Missing dates: ${missing.registrations} registrations, ` +

        `${missing.admissions} enrollments, ` +

        `${missing.payments} payment entries. ` +

        `Estimated or adjusted payment entries: ` +

        `${missing.estimatedPayments}.`;

}


/* ==========================================================
   MONTHLY DATA
   ========================================================== */

function getYearMonths() {

    return REPORT_MONTHS.map((name, index) => {

        const key =

            `${reportYear.value}-` +

            String(index + 1).padStart(2, "0");

        return {

            name,

            ...(performanceData.months[key] ||

                emptyReportMonth())

        };

    });

}


/* ==========================================================
   TABLE HELPERS
   ========================================================== */

function reportEscape(value) {

    return String(value ?? "").replace(

        /[&<>"']/g,

        character => ({

            "&": "&amp;",

            "<": "&lt;",

            ">": "&gt;",

            '"': "&quot;",

            "'": "&#39;"

        })[character]

    );

}


/* ==========================================================
   COURSE-WISE REPORT
   ========================================================== */

function renderCourseReport(report) {

    const courses = Object.values(report.courses)

        .sort((a, b) => b.admissions - a.admissions);

    $("courseReportBody").innerHTML = courses.length

        ? courses.map(course => `

            <tr>

                <td>${reportEscape(course.name)}</td>

                <td>${course.admissions}</td>

                <td>${formatMoney(course.fees)}</td>

                <td class="report-positive">

                    ${formatMoney(course.revenue)}

                </td>

                <td class="report-pending">

                    ${formatMoney(course.due)}

                </td>

            </tr>

        `).join("")

        : `<tr>

            <td colspan="5">No records for this period.</td>

           </tr>`;

}


/* ==========================================================
   MONTHLY BREAKDOWN TABLE
   ========================================================== */

function renderMonthlyBreakdown() {

    const months = getYearMonths();

    $("monthlyReportBody").innerHTML = months.map(item => `

        <tr>

            <td>${item.name}</td>

            <td>${item.registrations}</td>

            <td>${item.admissions}</td>

            <td>${formatMoney(item.fees)}</td>

            <td class="report-positive">

                ${formatMoney(item.revenue)}

            </td>

            <td class="report-pending">

                ${formatMoney(item.due)}

            </td>

        </tr>

    `).join("");

}


/* ==========================================================
   FILTER EVENTS - ZERO FIRESTORE READS
   ========================================================== */

[reportType, reportMonth, reportYear].forEach(element => {

    element.addEventListener(

        "change",

        renderPerformanceReport

    );

});


/* ==========================================================
   EXPORT EXCEL-COMPATIBLE CSV
   ========================================================== */

$("exportReportBtn").addEventListener("click", () => {

    if (!performanceData) {

        alert("Report data is not available.");

        return;

    }

    const report = getSelectedReport();

    const period = reportType.value === "yearly"

        ? reportYear.value

        : `${REPORT_MONTHS[Number(reportMonth.value) - 1]} ` +

          reportYear.value;

    const rows = [

        ["ISSA Academy - Performance Report"],

        ["Period", period],

        [],

        ["Metric", "Value"],

        ["New Registrations", report.registrations],

        ["New Students Admitted", report.admissions],

        ["Registration Conversion",

            report.registrations

                ? (

                    report.converted /

                    report.registrations * 100

                ).toFixed(1) + "%"

                : "N/A"

        ],

        ["Agreed Fees", roundMoney(report.fees)],

        ["Amount Received", roundMoney(report.revenue)],

        ["Outstanding", roundMoney(report.due)],

        ["Discounts", roundMoney(report.discount)],

        ["Free Bonus Enrollments", report.freeCourses],

        [],

        ["Course-wise Report"],

        ["Course", "Admissions", "Agreed Fees",

            "Received", "Outstanding"],

        ...Object.values(report.courses).map(course => [

            course.name,

            course.admissions,

            roundMoney(course.fees),

            roundMoney(course.revenue),

            roundMoney(course.due)

        ]),

        [],

        ["Monthly Breakdown", reportYear.value],

        ["Month", "Registrations", "New Students",

            "Agreed Fees", "Received", "Outstanding"],

        ...getYearMonths().map(item => [

            item.name,

            item.registrations,

            item.admissions,

            roundMoney(item.fees),

            roundMoney(item.revenue),

            roundMoney(item.due)

        ]),

        [],

        ["Notes", $("reportDataNote").textContent]

    ];

    const csv = rows.map(row =>

        row.map(value => {

            let text = String(value ?? "");

            if (

                typeof value === "string" &&

                /^[\s]*[=+\-@]/.test(text)

            ) {

                text = "'" + text;

            }

            return '"' + text.replace(/"/g, '""') + '"';

        }).join(",")

    ).join("\r\n");

    const blob = new Blob(

        ["\uFEFF", csv],

        { type: "text/csv;charset=utf-8;" }

    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =

        `ISSA-Academy-Report-${period.replace(/\s+/g, "-")}.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

});


/* ==========================================================
   INITIALIZE DASHBOARD
   ========================================================== */

loadDashboard();