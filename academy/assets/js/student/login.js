"use strict";

/* ==========================================================================
   ISSA Academy
   Student Login
   ========================================================================== */

import {
    auth
} from "../core/firebase-config.js";

import {
    recordStudentLogin
} from "../core/firestore-service.js";

import {
    signInWithEmailAndPassword,
    sendEmailVerification,
    signOut,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

/* ==========================================================================
   DOM
   ========================================================================== */

const form = document.getElementById("loginForm");
const email = document.getElementById("email");
const password = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
const loader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");
const submitBtn = form ? form.querySelector('button[type="submit"]') : null;

// Auto focus email input on page load
if (email) {
    email.focus();
}

/* ==========================================================================
   HIDDEN ADMIN LOGIN SHORTCUT
   ========================================================================== */

const academyLogo = document.getElementById("academyLogo");

let logoTapCount = 0;
let logoTapTimer = null;

if (academyLogo) {

    academyLogo.addEventListener("click", () => {

        logoTapCount++;

        clearTimeout(logoTapTimer);

        if (logoTapCount === 6) {

            logoTapCount = 0;

            window.location.href = "../admin/login.html";

            return;
        }

        logoTapTimer = setTimeout(() => {

            logoTapCount = 0;

        }, 3000);

    });

}

/* ==========================================================================
   PASSWORD
   ========================================================================== */

if (togglePassword && password) {

    togglePassword.addEventListener("click", (event) => {

        event.preventDefault();
        event.stopPropagation();

        const isPassword = password.type === "password";

        password.type = isPassword ? "text" : "password";

        const icon = togglePassword.querySelector("i");

        if (icon) {
            icon.classList.toggle("fa-eye", !isPassword);
            icon.classList.toggle("fa-eye-slash", isPassword);
        }

        togglePassword.setAttribute(
            "aria-label",
            isPassword ? "Hide password" : "Show password"
        );

    });

}


function getDeviceInfo() {

    let deviceId = localStorage.getItem("issa_device_id");

    if (!deviceId) {
        deviceId = crypto.randomUUID();
        localStorage.setItem("issa_device_id", deviceId);
    }

    const ua = navigator.userAgent;

    let deviceType = "Desktop";

    if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) {
        deviceType = "Mobile";
    }

    let browser = "Unknown";

    if (/Edg\//i.test(ua)) {
        browser = "Microsoft Edge";
    } else if (/Chrome\//i.test(ua)) {
        browser = "Google Chrome";
    } else if (/Firefox\//i.test(ua)) {
        browser = "Mozilla Firefox";
    } else if (/Safari\//i.test(ua)) {
        browser = "Safari";
    }

    let operatingSystem = "Unknown";

    if (/Windows NT/i.test(ua)) {
        operatingSystem = "Windows";
    } else if (/Android/i.test(ua)) {
        operatingSystem = "Android";
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
        operatingSystem = "iOS";
    } else if (/Mac OS X/i.test(ua)) {
        operatingSystem = "macOS";
    } else if (/Linux/i.test(ua)) {
        operatingSystem = "Linux";
    }

    return {
        deviceId,
        deviceType,
        browser,
        operatingSystem
    };
}

/* ==========================================================================
   LOGIN HANDLER
   ========================================================================== */

form.addEventListener("submit", async event => {
    event.preventDefault();

    showLoader();
    if (submitBtn) submitBtn.disabled = true;

    try {
        // Set persistence based on "Remember Me" checkbox
        await setPersistence(auth, browserLocalPersistence);

        // Authenticate User
        const userCredential = await signInWithEmailAndPassword(
            auth,
            email.value.trim().toLowerCase(),
            password.value
        );

        const user = userCredential.user;

        // CHECK EMAIL VERIFICATION
        if (!user.emailVerified) {
            // Automatically send a fresh verification email link
            await sendEmailVerification(user);

            // Log out unverified session
            await signOut(auth);

            showToast(
                "Your email is not verified. A new verification link has been sent to your inbox.",
                "error"
            );

            if (submitBtn) submitBtn.disabled = false;
            hideLoader();
            return;
        }

        // Email Verified -> Record Login Activity
try {

    const deviceInfo = getDeviceInfo();

    recordStudentLogin({
        studentId: user.uid,
        email: user.email,
        ...deviceInfo
    })
    .then(result => {

        if (!result.success) {
            console.error(
                "Login activity recording failed:",
                result.error
            );
        } else {
            console.log(
                "Login activity recorded successfully:",
                result.data
            );
        }

    })
    .catch(error => {

        console.error(
            "Login activity error:",
            error
        );

    });

} catch (error) {

    console.error(
        "Login activity error:",
        error
    );

}

// Continue normally to Dashboard
showToast("Login successful. Redirecting...");

setTimeout(() => {
    location.href = "dashboard.html";
}, 1000);

    } catch (error) {
        console.error("Login Error:", error);

        showToast(
            getErrorMessage(error.code),
            "error"
        );

        if (submitBtn) submitBtn.disabled = false;
        hideLoader();
    }
});

/* ==========================================================================
   FIREBASE ERRORS
   ========================================================================== */

function getErrorMessage(code) {
    switch (code) {
        case "auth/invalid-email":
            return "Invalid email address.";

        case "auth/user-not-found":
            return "Account not found.";

        case "auth/wrong-password":
            return "Incorrect password.";

        case "auth/invalid-credential":
            return "Incorrect email or password.";

        case "auth/too-many-requests":
            return "Too many failed attempts. Please try again later.";

        default:
            return "Unable to login. Please try again.";
    }
}

/* ==========================================================================
   LOADER UI
   ========================================================================== */

function showLoader() {
    if (loader) loader.classList.remove("hidden");
}

function hideLoader() {
    if (loader) loader.classList.add("hidden");
}

/* ==========================================================================
   TOAST NOTIFICATION SYSTEM
   ========================================================================== */

function showToast(message, type = "success") {
    if (!toastContainer) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;

    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add("show");
    });

    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}