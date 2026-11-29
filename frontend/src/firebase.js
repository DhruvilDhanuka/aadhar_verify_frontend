// Google sign-in through the same Firebase project CCP uses. Firebase is loaded only
// when someone presses the Google button, so it is not part of the first page load.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const googleLoginAvailable = Object.values(config).every(Boolean);

function readable(error) {
  switch (error?.code) {
    case "auth/unauthorized-domain":
      return "Google login isn't enabled for this website yet. Please use the email option.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google window. Allow pop-ups and try again.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The Google window was closed before you finished signing in.";
    case "auth/network-request-failed":
      return "Couldn't reach Google. Check your internet connection and try again.";
    default:
      return error?.message || "Google login failed. Please try again.";
  }
}

// -> { idToken, email }
export async function googleSignIn() {
  if (!googleLoginAvailable) throw new Error("Google login isn't set up. Please use the email option.");

  const [{ getApp, getApps, initializeApp }, { GoogleAuthProvider, getAuth, signInWithPopup }] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
  ]);

  const auth = getAuth(getApps().length ? getApp() : initializeApp(config));
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const { user } = await signInWithPopup(auth, provider);
    return { idToken: await user.getIdToken(), email: user.email || "" };
  } catch (error) {
    throw new Error(readable(error), { cause: error });
  }
}

