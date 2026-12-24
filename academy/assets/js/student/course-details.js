"use strict";

/* ==========================================================
   ISSA ACADEMY
   COMPACT MALAYALAM COURSE LANDING PAGE
   ========================================================== */

import {
    auth,
    db
} from "../core/firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

import {
    doc,
    getDoc,
    getDocs,
    collection,
    query,
    where
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";


/* ==========================================================
   COURSE MARKETING CONTENT
   ========================================================== */

const COURSE_CONTENT = {


    /* MICROSOFT EXCEL */

    "microsoft-excel-mastery-basic-to-advanced": {

        theme: "excel",

        headline:
            "MS Excel പഠിക്കാം, MS Word Classes സൗജന്യമായി നേടാം!",

        description:
            "MS Excel അറിയില്ലേ? വിഷമിക്കേണ്ട! Basic മുതൽ Advanced വരെ മലയാളത്തിൽ എളുപ്പത്തിൽ പഠിക്കാം. ജോലിക്കും ബിസിനസിനും ആവശ്യമായ Excel Skills സ്വന്തമാക്കൂ. ഒപ്പം Microsoft Word കോഴ്‌സും സൗജന്യമായി നേടാം!",

        outcomes: [

            "Excel Formulas & Functions",

            "VLOOKUP, HLOOKUP & Lookup Functions",

            "Data Formatting & Management",

            "Pivot Tables & Data Analysis",

            "Charts & Professional Dashboards",

            "Advanced Excel Productivity Skills"

        ],

        beginnerFAQ: {

            question:
                "Excel ഒട്ടും അറിയാത്തവർക്കും പഠിക്കാമോ?",

            answer:
                "തീർച്ചയായും! Excel Basic മുതൽ Advanced വരെ ഘട്ടം ഘട്ടമായി മലയാളത്തിൽ പഠിപ്പിക്കുന്ന കോഴ്‌സാണിത്."

        },

        finalHeadline:
            "നിങ്ങളുടെ കരിയറിലേക്കുള്ള മികച്ചൊരു നിക്ഷേപം!",

        finalDescription:
            "നാളേക്ക് മാറ്റിവയ്ക്കേണ്ട. ഇന്നുതന്നെ Excel പഠിച്ചു തുടങ്ങാം."

    },


    /* MICROSOFT WORD */

    "ms-word-basic-to-advanced": {

        theme: "word",

        headline:
            "Word പഠിക്കാം, പ്രൊഫഷണലായി മാറാം!",

        description:
            "Professional Documents തയ്യാറാക്കാൻ ഇനി മറ്റൊരാളുടെ സഹായം വേണ്ട. Microsoft Word Basic മുതൽ Advanced വരെ മലയാളത്തിൽ എളുപ്പത്തിൽ പഠിക്കാം.",

        outcomes: [

            "Microsoft Word Fundamentals",

            "Professional Document Creation",

            "Text & Paragraph Formatting",

            "Page Layout & Document Design",

            "Office Letters & Reports",

            "Professional Document Editing"

        ],

        beginnerFAQ: {

            question:
                "Word അറിയാത്തവർക്കും ഈ കോഴ്‌സ് പഠിക്കാമോ?",

            answer:
                "അതെ. Microsoft Word ഉപയോഗിക്കാൻ തുടങ്ങുന്നവർക്കും നിലവിലുള്ള അറിവ് മെച്ചപ്പെടുത്താൻ ആഗ്രഹിക്കുന്നവർക്കും ഈ കോഴ്‌സ് അനുയോജ്യമാണ്."

        },

        finalHeadline:
            "ഇനി ഓരോ ഡോക്യുമെന്റും പ്രൊഫഷണലായി തയ്യാറാക്കാം!",

        finalDescription:
            "നിങ്ങളുടെ ഓഫീസ് ജോലികൾ കൂടുതൽ ആത്മവിശ്വാസത്തോടെ ചെയ്യാൻ ഇന്നുതന്നെ പഠനം ആരംഭിക്കൂ."

    },


    /* CAREER DEVELOPMENT */

    "career-development-mastery": {

        theme: "career",

        headline:
            "നിങ്ങളുടെ സ്വപ്ന ജോലിയിലേക്കുള്ള ആദ്യ ചുവട്!",

        description:
            "ATS CV, Professional CV, Cover Letter, LinkedIn Profile എന്നിവ ഇനി സ്വന്തമായി തയ്യാറാക്കാം. നിങ്ങളുടെ സ്വപ്ന ജോലിക്കായി ആത്മവിശ്വാസത്തോടെ ഒരുങ്ങൂ. ഒപ്പം Microsoft Word കോഴ്‌സും സൗജന്യമായി നേടാം!",

        outcomes: [

            "ATS-Friendly CV Creation",

            "Professional Double-Column CV",

            "Fresher & Experienced CV Preparation",

            "Job-Specific CV Customization",

            "Professional Cover Letter Preparation",

            "LinkedIn Profile Optimization"

        ],

        beginnerFAQ: {

            question:
                "Freshers-നും Experienced Professionals-നും ഈ കോഴ്‌സ് അനുയോജ്യമാണോ?",

            answer:
                "അതെ. ആദ്യമായി ജോലിക്ക് അപേക്ഷിക്കുന്നവർക്കും നിലവിലുള്ള CV, Cover Letter, LinkedIn Profile എന്നിവ മെച്ചപ്പെടുത്താൻ ആഗ്രഹിക്കുന്നവർക്കും ഈ കോഴ്‌സ് അനുയോജ്യമാണ്."

        },

        finalHeadline:
            "നിങ്ങളുടെ കരിയറിന് ഒരു പുതിയ തുടക്കം നൽകാം!",

        finalDescription:
            "മികച്ച CVയും Professional Profileഉം സ്വന്തമായി തയ്യാറാക്കാനുള്ള കഴിവ് ഇന്നുതന്നെ നേടൂ."

    },


    /* MS OFFICE COMPLETE BUNDLE */

    "ms-office-complete-bundle": {

        theme: "excel",

        headline:
            "Excel, Word, PowerPoint, Outlook — 4 Courses in One Bundle!",

        description:
            "Dec 31, 2026 വരെ Rs. 1,499-ന് 4 കോഴ്‌സുകളും ഒന്നിച്ച് നേടാം. AI workflows, dashboards, documents, presentations, email management എന്നിവ 5 വർഷത്തെ ആക്‌സസോടെ പഠിക്കാം.",

        outcomes: [

            "MS Excel (Basic to Advanced) + AI Module & Dashboards",

            "MS Word (Basic to Advanced) Documents & Reports",

            "MS PowerPoint Presentations & Slide Design",

            "MS Outlook Email, Calendar & Productivity",

            "5-Year Course Access on Mobile & Desktop",

            "Eligible Course Certificates & Practical Workflows"

        ],

        beginnerFAQ: {

            question:
                "ഈ Bundle-ൽ ഏതൊക്കെ Courses ആണ് ഉൾപ്പെടുന്നത്?",

            answer:
                "MS Excel, MS Word, MS PowerPoint, MS Outlook എന്നീ 4 കോഴ്‌സുകളും ഇതിൽ ഉൾപ്പെടുന്നു."

        },

        finalHeadline:
            "4 കോഴ്‌സുകൾ, ഒരു ഓഫർ — Dec 31 വരെ!",

        finalDescription:
            "ഇന്നുതന്നെ Bundle Enroll ചെയ്ത് 5 വർഷത്തേക്ക് പഠനം ആരംഭിക്കൂ."

    }

};


/* ==========================================================
   DOM REFERENCES
   ========================================================== */

const $ = id => document.getElementById(id);

const params = new URLSearchParams(location.search);

const courseId = params.get("id");

const loadingState = $("loadingState");

const errorState = $("errorState");

const landingContent = $("landingContent");

const actionButtons = [

    $("enrollButton"),

    $("bottomEnrollButton"),

    $("mobileEnrollButton")

];

$("currentYear").textContent =
    new Date().getFullYear();


/* ==========================================================
   AUTHENTICATION
   ========================================================== */

onAuthStateChanged(auth, async user => {

    if (!user) {

        location.replace("login.html");

        return;

    }

    if (!courseId || courseId.includes("/")) {

        showError("No valid course selected.");

        return;

    }

    try {

        await loadCourse(user.uid);

    } catch (error) {

        console.error(
            "Course details error:",
            error
        );

        showError(
            "Course details could not be loaded. Please try again."
        );

    }

});


/* ==========================================================
   LOAD COURSE
   ========================================================== */

async function loadCourse(studentId) {

    loadingState.hidden = false;

    errorState.hidden = true;

    landingContent.hidden = true;

    $("mobileEnrollmentBar").hidden = true;


    const courseSnapshot = await getDoc(

        doc(db, "courses", courseId)

    );


    if (!courseSnapshot.exists()) {

        showError("This course is not available.");

        return;

    }


    const course = courseSnapshot.data();


    const marketing = COURSE_CONTENT[courseId] || {

        theme: "word",

        headline:
            course.title || "Explore This Course",

        description:
            course.shortDescription ||
            course.description ||
            "Develop your professional skills with ISSA Academy.",

        outcomes: [],

        beginnerFAQ: null,

        finalHeadline:
            "ഇന്നുതന്നെ പഠനം ആരംഭിക്കൂ!",

        finalDescription:
            "Learn with ISSA Academy."

    };


    const BUNDLE_FALLBACK_COURSES = [

        "microsoft-excel-mastery-basic-to-advanced",

        "ms-word-basic-to-advanced",

        "ms-powerpoint",

        "ms-outlook"

    ];

    const isBundle =
        course.isBundle === true ||
        courseId === "ms-office-complete-bundle";

    const curriculumCourseIds = isBundle
        ? (Array.isArray(course.bundleCourses) && course.bundleCourses.length
            ? course.bundleCourses
            : BUNDLE_FALLBACK_COURSES)
        : [courseId];

    /* Fetch course curriculum and enrollment */

    const [

        moduleSnapshots,

        lessonSnapshots,

        enrollmentSnapshot

    ] = await Promise.all([

        Promise.all(
            curriculumCourseIds.map(id =>
                getDocs(
                    query(
                        collection(db, "modules"),
                        where("courseId", "==", id)
                    )
                )
            )
        ),

        Promise.all(
            curriculumCourseIds.map(id =>
                getDocs(
                    query(
                        collection(db, "lessons"),
                        where("courseId", "==", id)
                    )
                )
            )
        ),

        getDocs(

            query(

                collection(db, "enrollments"),

                where("studentId", "==", studentId),

                where("courseId", "==", courseId)

            )

        )

    ]);

    const moduleDocs = moduleSnapshots.flatMap(snap => snap.docs);
    const lessonDocs = lessonSnapshots.flatMap(snap => snap.docs);


    /* Sort modules locally */

    const modules = moduleDocs.map(item => ({

        ...item.data(),

        id: item.id

    })).sort((a, b) =>

        Number(a.order || 0) -
        Number(b.order || 0)

    );


    /* Sort lessons locally */

    const lessons = lessonDocs.map(item => ({

        ...item.data(),

        id: item.id

    })).sort((a, b) =>

        Number(a.order || 0) -
        Number(b.order || 0)

    );


    const enrollments = enrollmentSnapshot.docs.map(

        item => item.data()

    );


    renderCourse(

        course,

        marketing,

        modules,

        lessons

    );


    renderEnrollmentStatus(enrollments);
    renderComboOffer(enrollments);


    loadingState.hidden = true;

    landingContent.hidden = false;

    $("mobileEnrollmentBar").hidden = false;

}


/* ==========================================================
   RENDER COURSE
   ========================================================== */

function renderCourse(

    course,

    marketing,

    modules,

    lessons

) {

    const title =
        course.title || "Course Details";


    document.title =
        `${title} | ISSA Academy`;


    document.body.dataset.theme =
        marketing.theme || "word";


    /* Hero content */

    $("courseName").textContent = title;

    $("marketingHeadline").textContent =
        marketing.headline || title;

    $("heroDescription").textContent =
        marketing.description || "";


    /* Actual counts */

    $("moduleCount").textContent =
        modules.length;

    $("lessonCount").textContent =
        lessons.length;


    /* Course thumbnail */

    const thumbnail = $("courseThumbnail");

    thumbnail.onerror = () => {

        thumbnail.onerror = null;

        thumbnail.src =
            "../assets/images/Issa-Logo.png";

    };

    thumbnail.src =
        course.thumbnail ||
        "../assets/images/Issa-Logo.png";

    thumbnail.alt = title;


    /* Pricing */

    renderPricing(course);


    /* Existing course settings */

    const isExcelCourse =

        courseId ===

        "microsoft-excel-mastery-basic-to-advanced";


    const hasCertificate =
        course.certificate ?? isExcelCourse;


    const hasModuleExam =
        course.moduleExamRequired ?? isExcelCourse;


    const hasFinalExam =
        course.finalExamRequired ?? isExcelCourse;


    /* Show certificate only for eligible courses */

    $("certificateBenefit").hidden =
        !hasCertificate;

    $("practicalBenefit").hidden =
        hasCertificate;


    /* Course content */

    renderOutcomes(marketing.outcomes || []);

    renderCurriculum(modules, lessons);

    renderFAQs(

        marketing,

        hasCertificate,

        hasModuleExam,

        hasFinalExam

    );


    /* Final CTA */

    $("finalHeadline").textContent =
        marketing.finalHeadline;

    $("finalDescription").textContent =
        marketing.finalDescription;

}

/* ==========================================================
   COURSE COMBO OFFER
   ========================================================== */

function renderComboOffer(enrollments) {

    const comboCourses = new Set([

        "microsoft-excel-mastery-basic-to-advanced",

        "career-development-mastery"

    ]);

    const isBundle =
        courseId === "ms-office-complete-bundle";

    const isComboCourse = comboCourses.has(courseId);

    const isWordCourse =
        courseId === "ms-word-basic-to-advanced";

    const now = Date.now();


    // Check existing valid enrollment

    const alreadyEnrolled = enrollments.some(item => {

        if (item.approvalStatus !== "Approved") {

            return false;

        }

        if (!("expiresAt" in item)) {

            return true;

        }

        return (

            typeof item.expiresAt?.toMillis === "function" &&

            item.expiresAt.toMillis() > now

        );

    });


    // Show promotional offers only when needed

    const showCombo =
        isComboCourse && !isBundle && !alreadyEnrolled;

    const showWordAlternative =
        isWordCourse && !alreadyEnrolled;


    $("heroComboOffer").hidden = !showCombo;

    $("purchaseBonusOffer").hidden = !showCombo;

    $("finalComboOffer").hidden = !showCombo;

    $("mobileBonusNote").hidden = !showCombo;

    $("wordAlternativeOffer").hidden =
        !showWordAlternative;


    // Update purchase card heading

    const offerLabel =
        document.querySelector(".offer-label");

    if (offerLabel) {

        if (isBundle) {

            offerLabel.textContent =
                "4 Courses Bundle • Special Offer";

        } else if (showCombo) {

            offerLabel.textContent =
                "2 Courses • One Special Price";

        }

    }


    // Update bottom CTA payment information

    const finalPriceNote =
        document.querySelector(".final-price small");

    if (finalPriceNote && (showCombo || isBundle)) {

        finalPriceNote.textContent = isBundle
            ? "4 Courses • One-time Payment • 5-Year Access"
            : "2 Courses • One-time Payment • 5-Year Access";

    }


    // Update mobile price label

    const mobilePriceLabel =
        document.querySelector(".mobile-price-area > small");

    if (mobilePriceLabel && (showCombo || isBundle)) {

        mobilePriceLabel.textContent = isBundle
            ? "Bundle Offer Price"
            : "Combo Offer Price";

    }

}

/* ==========================================================
   COURSE PRICING
   ========================================================== */

function renderPricing(course) {

    const regularPrice = Number(

        course.price || 0

    );

    const now = Date.now();
    const expiryMs = course.offerExpiresAt?.toMillis
        ? course.offerExpiresAt.toMillis()
        : (course.offerExpiresAt ? new Date(course.offerExpiresAt).getTime() : null);
    const offerExpired = Number.isFinite(expiryMs) && now > expiryMs;

    const hasOffer =
        !offerExpired &&
        course.offerPrice !== undefined &&
        course.offerPrice !== null &&
        course.offerPrice !== "";

    const sellingPrice = Number(
        hasOffer ? course.offerPrice : course.price || 0
    );


    const currency =
        course.currency || "INR";


    const validPrice =

        Number.isFinite(sellingPrice) &&

        sellingPrice >= 0;


    const formattedPrice = validPrice

        ? formatCurrency(sellingPrice, currency)

        : "Contact Academy";


    $("offerPrice").textContent =
        formattedPrice;

    $("bottomPrice").textContent =
        formattedPrice;

    $("mobilePrice").textContent =
        formattedPrice;


    $("originalPrice").hidden = true;

    $("discountBadge").hidden = true;


    if (

        validPrice &&

        Number.isFinite(regularPrice) &&

        regularPrice > sellingPrice &&

        sellingPrice > 0

    ) {

        $("originalPrice").textContent =

            formatCurrency(

                regularPrice,

                currency

            );


        $("originalPrice").hidden = false;


        const discount = Math.round(

            (

                (regularPrice - sellingPrice) /

                regularPrice

            ) * 100

        );


        $("discountBadge").textContent =
            `${discount}% OFF`;


        $("discountBadge").hidden = false;

    }

}


/* ==========================================================
   CURRENCY FORMATTER
   ========================================================== */

function formatCurrency(amount, currency) {

    const currencyCode =

        currency === "₹"

            ? "INR"

            : currency;


    try {

        return new Intl.NumberFormat(

            "en-IN",

            {

                style: "currency",

                currency: currencyCode,

                minimumFractionDigits: 0,

                maximumFractionDigits: 2

            }

        ).format(amount);

    } catch {

        return `${currency} ${amount.toLocaleString("en-IN")}`;

    }

}


/* ==========================================================
   ENROLLMENT STATUS
   ========================================================== */

function renderEnrollmentStatus(enrollments) {

    const now = Date.now();


    const approved = enrollments.some(item => {

        if (item.approvalStatus !== "Approved") {

            return false;

        }


        if (!("expiresAt" in item)) {

            return true;

        }


        return (

            typeof item.expiresAt?.toMillis === "function" &&

            item.expiresAt.toMillis() > now

        );

    });


    const pending = enrollments.some(

        item => item.approvalStatus === "Pending"

    );


    const expired = !approved && enrollments.some(

        item => item.approvalStatus === "Approved"

    );


    let buttonText = "Enroll Now";

    let destination =
        `enroll.html?courseId=${encodeURIComponent(courseId)}`;

    let note =
        "Course access after admin approval.";

    let iconClass =
        "fa-solid fa-arrow-right";


    if (approved) {

        buttonText = "Go to Course";

        destination =
            `course.html?id=${encodeURIComponent(courseId)}`;

        note =
            "You are already enrolled in this course.";

        iconClass =
            "fa-solid fa-circle-play";

    } else if (pending) {

        buttonText = "Approval Pending";

        destination = null;

        note =
            "Your enrollment request is awaiting approval.";

        iconClass =
            "fa-solid fa-clock";

    } else if (expired) {

        buttonText = "View Enrollment";

        note =
            "Your previous course access has expired.";

    }


    actionButtons.forEach(button => {

        button.replaceChildren(

            document.createTextNode(buttonText),

            createIcon(iconClass)

        );


        button.classList.toggle(

            "is-disabled",

            destination === null

        );


        if (destination) {

            button.href = destination;

            button.removeAttribute("aria-disabled");

        } else {

            button.removeAttribute("href");

            button.setAttribute(

                "aria-disabled",

                "true"

            );

        }

    });


    $("enrollmentNote").textContent = note;

}


/* ==========================================================
   LEARNING OUTCOMES
   ========================================================== */

function renderOutcomes(outcomes) {

    const container = $("learningOutcomes");

    const section = $("outcomesSection");


    container.replaceChildren();


    section.hidden = outcomes.length === 0;


    outcomes.slice(0, 6).forEach(outcome => {

        const item = document.createElement("div");

        item.className = "outcome-item";


        item.append(

            createIcon("fa-solid fa-circle-check"),

            createText("span", outcome)

        );


        container.appendChild(item);

    });

}


/* ==========================================================
   COURSE CURRICULUM
   ========================================================== */

function renderCurriculum(modules, lessons) {

    const container = $("curriculumList");


    container.replaceChildren();


    /* Entire curriculum collapsed by default */

    $("curriculumAccordion").open = false;


    $("curriculumSummary").textContent =

        `${modules.length} Modules • ${lessons.length} Video Lessons`;


    $("expandAllBtn").hidden =
        modules.length === 0;


    if (modules.length === 0) {

        container.appendChild(

            createText(

                "p",

                "Course curriculum will be available soon.",

                "curriculum-message"

            )

        );

        return;

    }


    /* Group lessons by module */

    const lessonsByModule = new Map();


    lessons.forEach(lesson => {

        if (!lessonsByModule.has(lesson.moduleId)) {

            lessonsByModule.set(

                lesson.moduleId,

                []

            );

        }


        lessonsByModule.get(

            lesson.moduleId

        ).push(lesson);

    });


    /* Render module accordion */

    modules.forEach((module, index) => {

        const moduleLessons =

            lessonsByModule.get(module.id) || [];


        const details =

            document.createElement("details");


        details.className = "module-accordion";


        const summary =

            document.createElement("summary");


        const number = createText(

            "span",

            String(

                module.order || index + 1

            ).padStart(2, "0"),

            "module-number"

        );


        const heading =

            document.createElement("div");


        heading.className = "module-heading";


        heading.append(

            createText(

                "span",

                module.title ||

                module.name ||

                `Module ${index + 1}`

            ),

            createText(

                "small",

                `${moduleLessons.length} Lessons`

            )

        );


        summary.append(

            number,

            heading,

            createIcon(

                "fa-solid fa-chevron-down accordion-arrow"

            )

        );


        const lessonList =

            document.createElement("div");


        lessonList.className = "module-lessons";


        /* Display lesson names only */

        moduleLessons.forEach((lesson, lessonIndex) => {

            const row =

                document.createElement("div");


            row.className = "curriculum-lesson";


            row.append(

                createIcon(

                    "fa-solid fa-circle-play"

                ),

                createText(

                    "span",

                    lesson.title ||

                    lesson.name ||

                    `Lesson ${lessonIndex + 1}`

                ),

                createIcon(

                    "fa-solid fa-lock"

                )

            );


            lessonList.appendChild(row);

        });


        if (moduleLessons.length === 0) {

            lessonList.appendChild(

                createText(

                    "p",

                    "Lessons will be available soon.",

                    "curriculum-message"

                )

            );

        }


        details.append(

            summary,

            lessonList

        );


        /* Every module collapsed by default */

        details.open = false;


        details.addEventListener(

            "toggle",

            updateExpandButton

        );


        container.appendChild(details);

    });


    updateExpandButton();

}


/* ==========================================================
   EXPAND / COLLAPSE MODULES
   ========================================================== */

$("expandAllBtn").addEventListener(

    "click",

    () => {

        const modules = [

            ...document.querySelectorAll(

                ".module-accordion"

            )

        ];


        const allExpanded =

            modules.length > 0 &&

            modules.every(module => module.open);


        modules.forEach(module => {

            module.open = !allExpanded;

        });


        updateExpandButton();

    }

);


function updateExpandButton() {

    const modules = [

        ...document.querySelectorAll(

            ".module-accordion"

        )

    ];


    const allExpanded =

        modules.length > 0 &&

        modules.every(module => module.open);


    $("expandAllBtn").textContent =

        allExpanded

            ? "Collapse All"

            : "Expand All";

}


/* ==========================================================
   FREQUENTLY ASKED QUESTIONS
   ========================================================== */

function renderFAQs(

    marketing,

    hasCertificate,

    hasModuleExam,

    hasFinalExam

) {

    const faqs = [];


    /* Course-specific question */

    if (marketing.beginnerFAQ) {

        faqs.push(marketing.beginnerFAQ);

    }


    /* Common Malayalam FAQs */

    faqs.push(

        {

            question:
                "എത്ര കാലം കോഴ്‌സ് ലഭ്യമാകും?",

            answer:
                "Enrollment അംഗീകരിച്ച തീയതി മുതൽ 5 വർഷത്തേക്ക് കോഴ്‌സ് ലഭ്യമാണ്. ഈ കാലയളവിൽ പൂർത്തിയാക്കിയ ക്ലാസുകൾ വീണ്ടും കാണാനും പഠിക്കാനും സാധിക്കും."

        },

        {

            question:
                "മൊബൈലിൽ ക്ലാസുകൾ കാണാൻ സാധിക്കുമോ?",

            answer:
                "അതെ. മൊബൈൽ, ടാബ്‌ലെറ്റ്, ലാപ്‌ടോപ്പ്, കമ്പ്യൂട്ടർ എന്നിവയിൽ ക്ലാസുകൾ കാണാം. പ്രായോഗിക പരിശീലനത്തിന് കമ്പ്യൂട്ടർ ഉപയോഗിക്കുന്നത് നല്ലതാണ്."

        }

    );


    /* Certificate and examination information */

    let assessmentAnswer;


    if (hasCertificate) {

        assessmentAnswer =
            "കോഴ്‌സ് പൂർത്തിയാക്കി ആവശ്യമായ യോഗ്യതകൾ നേടിയ ശേഷം Admin Approval അടിസ്ഥാനത്തിൽ സർട്ടിഫിക്കറ്റ് ലഭിക്കും.";


        if (hasModuleExam && hasFinalExam) {

            assessmentAnswer +=
                " Module Exams, Final Exam എന്നിവ പൂർത്തിയാക്കേണ്ടതാണ്.";

        } else if (hasModuleExam) {

            assessmentAnswer +=
                " Module Exams പൂർത്തിയാക്കേണ്ടതാണ്.";

        } else if (hasFinalExam) {

            assessmentAnswer +=
                " Final Exam പൂർത്തിയാക്കേണ്ടതാണ്.";

        }

    } else {

        assessmentAnswer =
            "ഈ കോഴ്‌സിൽ നിലവിൽ സർട്ടിഫിക്കറ്റ് ഉൾപ്പെടുത്തിയിട്ടില്ല.";


        if (hasModuleExam && hasFinalExam) {

            assessmentAnswer +=
                " Module Exams, Final Exam എന്നിവ ഉൾപ്പെടുത്തിയിട്ടുണ്ട്.";

        } else if (hasModuleExam) {

            assessmentAnswer +=
                " Module Exams ഉൾപ്പെടുത്തിയിട്ടുണ്ട്.";

        } else if (hasFinalExam) {

            assessmentAnswer +=
                " Final Exam ഉൾപ്പെടുത്തിയിട്ടുണ്ട്.";

        } else {

            assessmentAnswer +=
                " പരീക്ഷകൾ ഇല്ലാതെ നിങ്ങളുടെ സമയത്തിനനുസരിച്ച് പഠിക്കാം.";

        }

    }


    faqs.push({

        question:
            "പരീക്ഷയും സർട്ടിഫിക്കറ്റും ഉണ്ടോ?",

        answer: assessmentAnswer

    });

    /* Bonus Course FAQ */

if (

    courseId === "microsoft-excel-mastery-basic-to-advanced" ||

    courseId === "career-development-mastery"

) {

    faqs.push({

        question:
            "Microsoft Word കോഴ്‌സ് സൗജന്യമായി ലഭിക്കുമോ?",

        answer:
            "അതെ! ഈ കോഴ്‌സിന്റെ Enrollment അംഗീകരിക്കുമ്പോൾ Microsoft Word കോഴ്‌സും അധിക ഫീസ് ഇല്ലാതെ ലഭിക്കും. നിലവിൽ Word ആക്സസ് ഉള്ളവർക്ക് വീണ്ടും Enrollment ചെയ്യേണ്ടതില്ല."

    });

} else if (

    courseId === "ms-word-basic-to-advanced"

) {

    faqs.push({

        question:
            "Microsoft Word സൗജന്യമായി ലഭിക്കാൻ എന്ത് ചെയ്യണം?",

        answer:
            "Microsoft Excel Mastery അല്ലെങ്കിൽ Career Development Mastery കോഴ്‌സിൽ ജോയിൻ ചെയ്താൽ Microsoft Word സൗജന്യമായി ലഭിക്കും. Word മാത്രം പഠിക്കാൻ ആഗ്രഹിക്കുന്നവർക്ക് പ്രത്യേകം Enrollment ചെയ്യാവുന്നതാണ്."

    });

}

    /* Render maximum four FAQs */

    const container = $("faqList");


    container.replaceChildren();


    faqs.slice(0, 5).forEach(faq => {

        const details =

            document.createElement("details");


        details.className = "faq-accordion";


        const summary =

            document.createElement("summary");


        summary.append(

            createText(

                "span",

                faq.question

            ),

            createIcon(

                "fa-solid fa-chevron-down accordion-arrow"

            )

        );


        const answer = createText(

            "div",

            faq.answer,

            "faq-answer"

        );


        details.append(

            summary,

            answer

        );


        container.appendChild(details);

    });

}


/* ==========================================================
   DOM HELPERS
   ========================================================== */

function createText(

    tag,

    text,

    className = ""

) {

    const element =

        document.createElement(tag);


    element.textContent = text;


    if (className) {

        element.className = className;

    }


    return element;

}


function createIcon(className) {

    const icon =

        document.createElement("i");


    icon.className = className;


    icon.setAttribute(

        "aria-hidden",

        "true"

    );


    return icon;

}


/* ==========================================================
   ERROR HANDLER
   ========================================================== */

function showError(message) {

    loadingState.hidden = true;

    landingContent.hidden = true;

    $("mobileEnrollmentBar").hidden = true;


    $("errorMessage").textContent = message;


    errorState.hidden = false;

}


/* ==========================================================
   END OF FILE
   ========================================================== */