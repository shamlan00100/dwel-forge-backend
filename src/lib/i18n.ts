import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import en from "./i18n-locales/en.json";
import ar from "./i18n-locales/ar.json";

const isBrowser = typeof window !== "undefined";

if (!i18n.isInitialized) {
  const chain = isBrowser ? i18n.use(LanguageDetector) : i18n;
  chain.use(initReactI18next).init({
    resources: { en: { translation: en }, ar: { translation: ar } },
    lng: isBrowser ? undefined : "en",
    fallbackLng: "en",
    supportedLngs: ["en", "ar"],
    interpolation: { escapeValue: false },
    detection: isBrowser
      ? {
          order: ["localStorage", "navigator"],
          caches: ["localStorage"],
          lookupLocalStorage: "dwel.lang",
        }
      : undefined,
  });
}

export const RTL_LANGS = new Set(["ar"]);
export const isRTL = (lng: string) => RTL_LANGS.has(lng);

export function applyDocumentDirection(lng: string) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lng;
  document.documentElement.dir = isRTL(lng) ? "rtl" : "ltr";
}

if (isBrowser) {
  i18n.on("languageChanged", applyDocumentDirection);
}

export default i18n;
