import type { ExtraRequest } from "@/lib/document-setup";
import { extraBadge } from "@/lib/document-setup";
import { SETUP_STRINGS } from "@/lib/setup-i18n";
import { useAppState } from "./app-state";
export function ExtraRequestInfo({ request }: { request: ExtraRequest | undefined }) {
  const { lang } = useAppState();
  if (!request) return null;
  const badge = extraBadge(request);
  const s = SETUP_STRINGS[lang];
  return (
    <div className="space-y-1" data-testid="extra-document-request">
      {badge && (
        <span className="inline-block rounded-full bg-tint px-3 py-1 text-[0.8125rem] font-semibold text-primary">
          {badge === "new" ? s.new : s.opened}
        </span>
      )}
      <p className="text-sm text-muted-foreground">
        {lang === "ar" ? request.reasonAr : request.reasonEn}
      </p>
      <p className="text-[0.8125rem] text-muted-foreground">Doc07 s7</p>
    </div>
  );
}
