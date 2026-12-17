import { useState } from "react";
import { Link, useLoaderData, useNavigate, useParams } from "react-router";
import { Stethoscope } from "lucide-react";
import { toast } from "sonner";
import {
  SpecialistEditorDrawer,
  type SpecialistFormData,
} from "../../components/drawers/specialist-editor-drawer";
import { AdminPageHeader, AdminPageShell } from "../../components/admin";
import { useAdminT } from "../../store/locale/locale";
import type { Specialist, SpecialistCategory } from "../../types/specialist/specialist";
import {
  saveSpecialistRecord,
  specialistSaveErrorMessage,
} from "../../features/specialists/specialist-save";

type FormLoaderData = {
  categories: SpecialistCategory[];
  specialists: Specialist[];
  specialist: Specialist | null;
};

export default function SpecialistFormPage() {
  const { t } = useAdminT();
  const navigate = useNavigate();
  const { id } = useParams();
  const { categories, specialists, specialist } = useLoaderData() as FormLoaderData;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEdit = Boolean(id);
  const missingEditTarget = isEdit && !specialist;

  const handleSave = async (payload: SpecialistFormData) => {
    if (missingEditTarget) return;
    setIsSubmitting(true);
    try {
      const result = await saveSpecialistRecord({
        editing: specialist,
        payload,
      });
      if (!isEdit) {
        toast.success(t("specialists.toast.createdContinueProfile"));
        if (result.inviteDeliveryStatus === "failed" || result.tempPassword) {
          const pw = result.tempPassword
            ? t("specialists.toast.tempPasswordShown", { password: result.tempPassword })
            : t("specialists.toast.emailFailedUseReveal");
          toast.warning(pw, { duration: 20000 });
        } else if (result.inviteDeliveryStatus === "deferred") {
          toast.message(t("specialists.toast.inviteDeferred"));
        } else if (result.inviteDeliveryStatus === "sent") {
          toast.message(t("specialists.toast.inviteEmailSent"));
        }
        // Account created → open profile editor (directory card, reach, sessions, portal).
        navigate(`/specialists/${result.specialistId}/edit`, { replace: true });
        return;
      }
      toast.success(t("specialists.toast.updated"));
      if (result.tempPassword) {
        toast.warning(
          t("specialists.toast.tempPasswordShown", { password: result.tempPassword }),
          { duration: 20000 },
        );
      } else if (result.createdUser && result.inviteDeliveryStatus === "deferred") {
        toast.message(t("specialists.toast.inviteDeferred"));
      } else if (result.createdUser && result.inviteDeliveryStatus === "sent") {
        toast.message(t("specialists.toast.inviteEmailSent"));
      }
      navigate(`/specialists?tab=directory&highlight=${result.specialistId}`, { replace: true });
    } catch (err) {
      toast.error(specialistSaveErrorMessage(err, t("specialists.toast.failed")));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (missingEditTarget) {
    return (
      <AdminPageShell className="space-y-6">
        <AdminPageHeader
          icon={<Stethoscope className="h-5 w-5" />}
          title={t("specialists.form.editTitle")}
          description={t("specialists.form.notFound")}
          actions={
            <Link
              to="/specialists?tab=directory"
              className="inline-flex items-center rounded-xl border border-admin-border/70 bg-admin-panel/40 px-4 py-2.5 text-sm font-medium text-admin-text-dim"
            >
              {t("specialists.form.backToDirectory")}
            </Link>
          }
        />
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell className="space-y-6">
      <AdminPageHeader
        icon={<Stethoscope className="h-5 w-5" />}
        title={isEdit ? t("specialists.form.editTitle") : t("specialists.form.newTitle")}
        description={
          isEdit
            ? t("specialists.form.editDesc", { name: specialist?.name ?? "" })
            : t("specialists.form.newDesc")
        }
        actions={
          <Link
            to="/specialists?tab=directory"
            className="inline-flex items-center rounded-xl border border-admin-border/70 bg-admin-panel/40 px-4 py-2.5 text-sm font-medium text-admin-text-dim transition-colors hover:border-admin-primary/40 hover:text-admin-text"
          >
            {t("specialists.form.backToDirectory")}
          </Link>
        }
      />

      <div className="admin-fade-up" style={{ animationDelay: "80ms" }}>
        <SpecialistEditorDrawer
          variant="page"
          specialist={specialist}
          categories={categories}
          allSpecialists={specialists}
          onClose={() => navigate("/specialists?tab=directory")}
          onSave={handleSave}
          isSubmitting={isSubmitting}
        />
      </div>
    </AdminPageShell>
  );
}
