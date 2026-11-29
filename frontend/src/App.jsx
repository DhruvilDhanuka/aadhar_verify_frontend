import { useState } from "react";
import "./App.css";
import VerifyForm from "./components/VerifyForm";
import Results from "./components/Results";
import { googleLoginAvailable, googleSignIn } from "./firebase";

const BACKEND_URL = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV
  ? "http://127.0.0.1:8000"
  : "https://aadhar-verify-backend.onrender.com");

const API_VERIFY_URL = `${BACKEND_URL}/api/verify`;
const API_EMAIL_CHECK_URL = `${BACKEND_URL}/emails/check`;
const API_SAVE_VERIFIED_URL = import.meta.env.VITE_SAVE_VERIFIED_URL || `${BACKEND_URL}/api/verified-user`;

function App() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [email, setEmail] = useState("");
  const [emailCallResult, setEmailCallResult] = useState(null);
  const [isCheckingEligibility, setIsCheckingEligibility] = useState(false);

  const notifyVerifiedUser = async ({ name, dob }) => {
    try {
      const res = await fetch(API_SAVE_VERIFIED_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, dob, email }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(
          errData?.detail || `Failed to save verification details (HTTP ${res.status})`
        );
      }
    } catch (err) {
      throw new Error(err?.message || "Failed to save verification details.", { cause: err });
    }
  };

  const handleVerify = async ({ name, dob, file, password }) => {
    setLoading(true);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append("aadhaar_image", file);
    formData.append("expected_name", name);
    formData.append("expected_dob", dob);
    if (password && password.trim()) {
      formData.append("password", password.trim());
    }

    try {
      const res = await fetch(API_VERIFY_URL, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const detail = data?.detail;
        const code = typeof detail === "object" ? detail?.code : null;
        const message = typeof detail === "object" ? detail?.message : (detail || `Server returned ${res.status}`);

        if (code === "PASSWORD_REQUIRED" || (typeof message === "string" && message.toLowerCase().includes("password-protected"))) {
          setPasswordRequired(true);
        }

        throw new Error(message);
      }

      const data = await res.json();
      if (data?.verdict === "PASS") {
        await notifyVerifiedUser({
          name: data.name || name,
          dob: data.dob || dob,
        });
      }

      setResult(data);
      setPasswordRequired(false);
    } catch (err) {
      setError(err.message || "Something went wrong. Is the backend running?");
    } finally {
      setLoading(false);
    }
  };

  const [isEmailSubmitted, setIsEmailSubmitted] = useState(false);

  const checkEligibility = async (userEmail, idToken = null) => {
    const cleanEmail = (userEmail || "").trim();
    if (!cleanEmail) return;

    setIsCheckingEligibility(true);
    setError(null);

    try {
      const res = await fetch(API_EMAIL_CHECK_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: cleanEmail,
          ...(idToken ? { id_token: idToken } : {}),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.detail || `Server returned ${res.status}`);
      }

      const data = await res.json();
      const eligible = Boolean(data?.eligible ?? data?.exists);
      setEmail(cleanEmail);
      setEmailCallResult({ exists: eligible, email: cleanEmail });
    } catch (err) {
      if (err.message === "Failed to fetch") {
        setError(`Failed to connect to backend at ${BACKEND_URL}. Please verify the backend server is running and accessible.`);
      } else {
        setError(err.message || "Failed to check email eligibility.");
      }
    } finally {
      setIsCheckingEligibility(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsEmailSubmitted(true);
    setError(null);
    try {
      const { idToken, email: googleEmail } = await googleSignIn();
      if (!googleEmail) {
        throw new Error("Could not read your email from Google. Please try again.");
      }
      await checkEligibility(googleEmail, idToken);
    } catch (err) {
      setError(err.message || "Google sign-in failed. Please try again.");
    } finally {
      setIsEmailSubmitted(false);
    }
  };

  const handleEmailSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!email.trim()) return;
    setIsEmailSubmitted(true);
    try {
      await checkEligibility(email.trim());
    } finally {
      setIsEmailSubmitted(false);
    }
  };

  const handleResetEmail = () => {
    setEmailCallResult(null);
    setEmail("");
    setResult(null);
    setError(null);
  };

  const isEligible = Boolean(emailCallResult?.exists);
  const isNotEligible = Boolean(emailCallResult && !emailCallResult.exists);

  return (
    <div className={`app-container ${isEligible ? "bg-verified" : "bg-concert-theme"}`}>
      <header className="concert-top-bar">
        <div className="top-brand">CONCERT VERIFICATION 2026</div>
      </header>

      <div className="app">
        {isNotEligible ? (
          <div className="portal-screen-container">
            <div className="sorry-card">
              <h2 className="sorry-title">Sorry, You Are Not Eligible</h2>
              <p className="sorry-message">
                We could not find an eligible registration for <strong>{email}</strong>.
                You are not eligible to proceed to the Aadhaar verification portal.
              </p>
              <button
                type="button"
                className="sorry-retry-btn"
                onClick={handleResetEmail}
              >
                Try Another Account
              </button>
            </div>
          </div>
        ) : !isEligible ? (
          <div className="portal-screen-container">
            <div className="portal-hero">
              <div className="portal-pill-badge">CONCERT ENTRY</div>
              <h1 className="portal-hero-title">
                <span className="title-line">CONCERT</span>
                <span className="title-line">VERIFICATION</span>
              </h1>
              <p className="portal-hero-subtitle">
                {googleLoginAvailable
                  ? "Sign in with your Google account to check your eligibility and verify your identity."
                  : "Enter your registered email address to check your eligibility and verify your identity."}
              </p>

              <p className="portal-ccp-notice">
                <strong>Notice:</strong> Please log in with the same Google account whose email is registered with your CCP account.
              </p>

              {googleLoginAvailable ? (
                <div className="google-login-card">
                  <h2 className="google-card-title">Sign in to Continue</h2>
                  <p className="google-card-subtitle">
                    Use the Google account linked to your registration.
                  </p>
                  <button
                    type="button"
                    className="google-signin-btn"
                    onClick={handleGoogleLogin}
                    disabled={isEmailSubmitted || isCheckingEligibility}
                  >
                    <svg className="google-g-icon" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>
                      {isEmailSubmitted || isCheckingEligibility
                        ? "Checking eligibility..."
                        : "Continue with Google"}
                    </span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleEmailSubmit} className="portal-form">
                  <div className="portal-input-box">
                    <input
                      type="email"
                      className="portal-input"
                      placeholder="Enter your registered email"
                      value={email}
                      disabled={isEmailSubmitted || isCheckingEligibility}
                      onChange={(e) => setEmail(e.target.value)}
                      autoFocus
                      required
                    />
                    <button
                      type="submit"
                      className="portal-red-action-btn"
                      disabled={isEmailSubmitted || isCheckingEligibility || !email.trim()}
                    >
                      {isEmailSubmitted || isCheckingEligibility ? "Checking..." : "Submit"}
                    </button>
                  </div>
                </form>
              )}

              {error && <div className="portal-error-msg">{error}</div>}
            </div>

            <div className="portal-stage-footer">
              <img
                src="/concert-stage.png"
                alt="Concert Stage"
                className="portal-stage-img"
                onError={(e) => {
                  e.target.src = "/concert-bg.jpg";
                }}
              />
            </div>
          </div>
        ) : (
          <div className="verification-screen">
            <div className="verified-email-bar">
              <div className="verified-email-info">
                <span className="verified-badge-icon">✓</span>
                <span>Signed in as: <strong>{email}</strong></span>
              </div>
              <button type="button" className="change-email-btn" onClick={handleResetEmail}>
                Change
              </button>
            </div>

            <h1>Aadhaar Verification</h1>
            <p className="app-subtitle">
              Upload an official Aadhaar PDF from genuine sources and verify it
              against registration details
            </p>
            <div className="privacy-banner">
              🔒 <strong>Zero-Retention Verification:</strong> Uploaded Aadhaar PDFs
              are verified in-memory and immediately destroyed. Only cryptographically
              genuine PDFs signed by UIDAI are processed.
            </div>

            {error && (
              <div
                className="bg-red-50 border border-red-200 border-l-4 border-l-red-500 rounded-lg p-3.5 mb-5 text-red-800 text-sm leading-relaxed shadow-sm flex items-start gap-2.5"
                role="alert"
              >
                <span className="text-base leading-none select-none mt-0.5">⚠️</span>
                <div>
                  <strong className="font-semibold text-red-900">Error: </strong>
                  <span>{error}</span>
                </div>
              </div>
            )}

            <VerifyForm
              onSubmit={handleVerify}
              loading={loading}
              email={email}
              isTesting={true}
              passwordRequired={passwordRequired}
              onResetPasswordPrompt={() => setPasswordRequired(false)}
            />

            {result && <Results data={result} />}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
