"use strict";

/* ==========================================================================
   ISSA Academy
   Admin Sidebar & Global Layout Handler
   ========================================================================== */

(() => {
    if (window.__issaAdminSidebarInitialized) return;
    window.__issaAdminSidebarInitialized = true;

    const currentPage = location.pathname.split("/").pop();
    const sidebar = document.getElementById("adminSidebar");

    if (sidebar && !sidebar.dataset.rendered) {
        sidebar.dataset.rendered = "1";
        sidebar.innerHTML = `
        <div class="logo-area">
            <img src="../assets/images/Issa-Logo.png" alt="ISSA Academy">
            <h2>ISSA Academy</h2>
        </div>
        <nav>
            <ul>
                <li class="${currentPage === "dashboard.html" ? "active" : ""}">
                    <i class="fa-solid fa-house"></i>
                    <a href="dashboard.html">Dashboard</a>
                </li>
                <li class="${currentPage === "enrollments.html" ? "active" : ""}">
                    <i class="fa-solid fa-square-plus"></i>
                    <a href="enrollments.html">Enrollments</a>
                </li>
                <li class="${currentPage === "courses.html" ? "active" : ""}">
                    <i class="fa-solid fa-book"></i>
                    <a href="courses.html">Courses</a>
                </li>
                <li class="${currentPage === "add-course.html" ? "active" : ""}">
                    <i class="fa-solid fa-square-plus"></i>
                    <a href="add-course.html">Add Course</a>
                </li>
                <li class="${currentPage === "modules.html" ? "active" : ""}">
                    <i class="fa-solid fa-layer-group"></i>
                    <a href="modules.html">Modules</a>
                </li>
                <li class="${currentPage === "add-module.html" ? "active" : ""}">
                    <i class="fa-solid fa-folder-plus"></i>
                    <a href="add-module.html">Add Module</a>
                </li>
                <li class="${currentPage === "lessons.html" ? "active" : ""}">
                    <i class="fa-solid fa-video"></i>
                    <a href="lessons.html">Lessons</a>
                </li>
                <li class="${currentPage === "add-lesson.html" ? "active" : ""}">
                    <i class="fa-solid fa-circle-plus"></i>
                    <a href="add-lesson.html">Add Lesson</a>
                </li>
                <li class="${currentPage === "exams.html" ? "active" : ""}">
                    <i class="fa-solid fa-file-circle-question"></i>
                    <a href="exams.html">Exams</a>
                </li>
                <li class="${currentPage === "exam-form.html" ? "active" : ""}">
                    <i class="fa-solid fa-square-plus"></i>
                    <a href="exam-form.html">Add Exam</a>
                </li>
                <li class="${currentPage === "students.html" ? "active" : ""}">
                    <i class="fa-solid fa-users"></i>
                    <a href="students.html">Students</a>
                </li>
                <li class="${currentPage === "payments.html" ? "active" : ""}">
                    <i class="fa-solid fa-credit-card"></i>
                    <a href="payments.html">Payments</a>
                </li>
                <li class="${currentPage === "certificates.html" ? "active" : ""}">
                    <i class="fa-solid fa-award"></i>
                    <a href="certificates.html">Certificates</a>
                </li>
                <li class="${currentPage === "resources.html" ? "active" : ""}">
                    <i class="fa-solid fa-folder-open"></i>
                    <a href="resources.html">Resources</a>
                </li>
                <li class="${currentPage === "login-activity.html" ? "active" : ""}">
                    <i class="fa-solid fa-clock-rotate-left"></i>
                    <a href="login-activity.html">Login Activity</a>
                </li>
                <li class="${currentPage === "settings.html" ? "active" : ""}">
                    <i class="fa-solid fa-gear"></i>
                    <a href="settings.html">Settings</a>
                </li>
                <li>
                    <i class="fa-solid fa-right-from-bracket"></i>
                    <a href="../student/login.html">Logout</a>
                </li>
            </ul>
        </nav>
        `;
    }

    /* ======================================================================
       Global Mobile Sidebar Toggle & Overlay Initialization
       ====================================================================== */
    document.addEventListener("DOMContentLoaded", () => {
        let overlay = document.getElementById("sidebarOverlay");
        if (!overlay) {
            overlay = document.createElement("div");
            overlay.id = "sidebarOverlay";
            overlay.className = "sidebar-overlay";
            document.body.appendChild(overlay);
        }

        const sidebarToggle = document.getElementById("sidebarToggle");
        const sidebarEl = document.querySelector(".sidebar");

        function toggleSidebar() {
            sidebarEl?.classList.toggle("show");
            overlay?.classList.toggle("show");
        }

        if (sidebarToggle && sidebarEl) {
            sidebarToggle.addEventListener("click", (e) => {
                e.stopPropagation();
                toggleSidebar();
            });
        }

        if (overlay) {
            overlay.addEventListener("click", toggleSidebar);
        }

        sidebarEl?.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", () => {
                if (window.innerWidth <= 992) {
                    toggleSidebar();
                }
            });
        });
    });
})();