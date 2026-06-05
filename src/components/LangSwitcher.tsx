import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

export function LangSwitcher() {
  const { i18n } = useTranslation();
  const next = i18n.language?.startsWith("ar") ? "en" : "ar";
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => i18n.changeLanguage(next)}
      aria-label="Toggle language"
      className="gap-2"
    >
      <Languages className="h-4 w-4" />
      {next === "ar" ? "العربية" : "English"}
    </Button>
  );
}
