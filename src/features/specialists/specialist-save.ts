import axiosAuth, { axiosMultipartAuth } from "../../helper/axios";
import type { Specialist } from "../../types/specialist/specialist";
import type { SpecialistFormData } from "../../components/drawers/specialist-editor-drawer";
import { buildSpecialistServices } from "../../components/specialists";

export type SaveSpecialistResult = {
  specialistId: string;
  /** Present after provision / attach-login when email failed or credentials were echoed. */
  tempPassword?: string | null;
  inviteDeliveryStatus?: string | null;
  createdUser?: boolean;
};

export async function saveSpecialistRecord(opts: {
  editing: Specialist | null;
  payload: SpecialistFormData;
}): Promise<SaveSpecialistResult> {
  const { editing, payload } = opts;
  const { avatarFile, ...rest } = payload;
  const services = buildSpecialistServices(rest.services ?? []);
  const body = {
    avatar: payload.avatar || undefined,
    name: rest.name,
    bio: rest.bio,
    categories: rest.categoryIds,
    link: rest.link,
    booking: rest.booking,
    order: rest.order ?? 0,
    tags: rest.tags ?? [],
    specialty: rest.specialty || undefined,
    isActive: rest.isActive !== false,
    services,
    countries: rest.countries ?? [],
    languages: rest.languages ?? [],
    full_client_access: rest.fullClientAccess === true,
    ...(rest.monthlyClientLimit === "" || rest.monthlyClientLimit == null
      ? {}
      : { monthly_client_limit: rest.monthlyClientLimit }),
  };

  const isCreate = !editing;
  const portalEmail = rest.portalEmail?.trim() ?? "";
  let createdSpecialistId: string | null = null;
  try {
    let specialistId: string | null = editing?._id ?? null;

    let tempPassword: string | null | undefined;
    let inviteDeliveryStatus: string | null | undefined;
    let createdUser: boolean | undefined;

    const appLanguage =
      rest.appLanguage === "ka" || rest.appLanguage === "ru" || rest.appLanguage === "ja"
        ? rest.appLanguage
        : "en";
    const sendInvite = rest.sendInviteNow !== false;

    if (isCreate) {
      if (!portalEmail) {
        throw new Error("Specialist login email is required to create a portal account.");
      }
      // Fresh specialist = provision User + Specialist together (never link an existing consumer).
      const res = await axiosAuth.post<{
        data?: {
          specialist?: { _id?: string };
          temp_password?: string | null;
          invite_delivery_status?: string | null;
        };
      }>("/api/v1/specialists/provision", {
        ...body,
        email: portalEmail,
        language: appLanguage,
        send_invite: sendInvite,
        ...(rest.applyReferralCode?.trim()
          ? { apply_referral_code: rest.applyReferralCode.trim().toUpperCase() }
          : {}),
      });
      const payloadData = res.data?.data;
      const created = payloadData?.specialist;
      specialistId = created?._id ?? null;
      createdSpecialistId = specialistId;
      tempPassword = payloadData?.temp_password;
      inviteDeliveryStatus = payloadData?.invite_delivery_status;
      createdUser = true;
      if (!specialistId) {
        throw new Error("Specialist was provisioned but no id was returned.");
      }
    } else {
      await axiosAuth.patch(`/api/v1/specialists/${editing._id}`, body);
      // Directory-only specialist later gets a portal login: create fresh account if email is free.
      if (portalEmail && !editing.portal_enabled) {
        const res = await axiosAuth.post<{
          data?: {
            temp_password?: string | null;
            invite_delivery_status?: string | null;
            created_user?: boolean;
          };
        }>(`/api/v1/specialists/${editing._id}/enable-portal`, {
          email: portalEmail,
          services,
          language: appLanguage,
          send_invite: sendInvite,
        });
        tempPassword = res.data?.data?.temp_password;
        inviteDeliveryStatus = res.data?.data?.invite_delivery_status;
        createdUser = res.data?.data?.created_user;
      }
    }

    if (specialistId && avatarFile) {
      const uploadForm = new FormData();
      uploadForm.append("avatar", avatarFile);
      await axiosMultipartAuth.patch(`/api/v1/specialists/${specialistId}/avatar`, uploadForm);
    }
    return {
      specialistId: specialistId!,
      tempPassword,
      inviteDeliveryStatus,
      createdUser,
    };
  } catch (err) {
    if (isCreate && createdSpecialistId) {
      try {
        await axiosAuth.delete(`/api/v1/specialists/${createdSpecialistId}`);
      } catch {
        /* best-effort cleanup */
      }
    }
    throw err;
  }
}

export function specialistSaveErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "response" in err) {
    const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
    if (msg) return msg;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
