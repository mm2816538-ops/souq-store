// إعداد Firebase — مشروع souq-store
// هذا الملف يُحمَّل من app.js وadmin.js، ويجب أن يبقى في نفس مجلد index.html.

export const firebaseConfig = {
  apiKey: "AIzaSyAKqUVwtK1F2TS5eEVzn3LbMXqHnBh5d8E",
  authDomain: "souq-store-90208.firebaseapp.com",
  projectId: "souq-store-90208",
  storageBucket: "souq-store-90208.firebasestorage.app",
  messagingSenderId: "960089085017",
  appId: "1:960089085017:web:26535afb97e5567267cd48",
  measurementId: "G-0J8PRFKB00"
};

// App Check (reCAPTCHA Enterprise) — حط هنا الـ Site key الجديد تاع مشروع souq-store.
// نفس المفتاح لازم يتسجّل فـ Firebase Console → App Check → Web app.
export const appCheckSiteKey = "6Lcj_T8uAAAAAOEh3UBMNZQagvi6Dm1E_JS2jRGV";
