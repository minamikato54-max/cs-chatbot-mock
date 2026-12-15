import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// ブラウザ用。担当者のログインだけに使う（会話データは読み書きしない）。
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length ? getApp() : initializeApp(config);
export const clientAuth = getAuth(app);
