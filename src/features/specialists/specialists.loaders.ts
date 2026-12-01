import axiosAuth from "../../helper/axios";
import type {
  Specialist,
  SpecialistListResponse,
  SpecialistCategoryListResponse,
} from "../../types/specialist/specialist";
import type {
  MarketplaceAnalyticsData,
  MarketplaceAnalyticsResponse,
} from "../../types/specialist/marketplace-analytics";
import type { LoaderFunctionArgs } from "react-router";

export const specialistsLoader = async () => {
  const data = await axiosAuth
    .get<SpecialistListResponse>("/api/v1/specialists")
    .then((res) => res.data);
  return { specialistsData: data };
};

/** Load categories, specialists, and marketplace analytics for the hub page */
export const specialistsPageLoader = async () => {
  const emptyCategories: SpecialistCategoryListResponse = { status: "success", data: [] };
  const emptySpecialists: SpecialistListResponse = { status: "success", data: [] };
  try {
    const [categoriesRes, specialistsRes, analyticsRes] = await Promise.all([
      axiosAuth
        .get<SpecialistCategoryListResponse>("/api/v1/specialists/categories")
        .then((r) => r.data)
        .catch(() => emptyCategories),
      axiosAuth
        .get<SpecialistListResponse>("/api/v1/specialists?limit=500")
        .then((r) => r.data)
        .catch(() => emptySpecialists),
      axiosAuth
        .get<MarketplaceAnalyticsResponse>("/api/v1/specialists/admin/marketplace-analytics")
        .then((r) => r.data?.data ?? null)
        .catch(() => null as MarketplaceAnalyticsData | null),
    ]);
    return {
      categoriesData: categoriesRes ?? emptyCategories,
      specialistsData: specialistsRes ?? emptySpecialists,
      analytics: analyticsRes,
    };
  } catch {
    return {
      categoriesData: emptyCategories,
      specialistsData: emptySpecialists,
      analytics: null as MarketplaceAnalyticsData | null,
    };
  }
};

/** Loader for /specialists/new and /specialists/:id/edit */
export const specialistFormPageLoader = async ({ params }: LoaderFunctionArgs) => {
  const emptyCategories: SpecialistCategoryListResponse = { status: "success", data: [] };
  const emptySpecialists: SpecialistListResponse = { status: "success", data: [] };

  const [categoriesRes, specialistsRes] = await Promise.all([
    axiosAuth
      .get<SpecialistCategoryListResponse>("/api/v1/specialists/categories")
      .then((r) => r.data)
      .catch(() => emptyCategories),
    axiosAuth
      .get<SpecialistListResponse>("/api/v1/specialists?limit=500")
      .then((r) => r.data)
      .catch(() => emptySpecialists),
  ]);

  const categories = categoriesRes?.data ?? [];
  const specialists = specialistsRes?.data ?? [];
  let specialist: Specialist | null = null;

  if (params.id) {
    try {
      const res = await axiosAuth.get<{ data?: Specialist } | Specialist>(
        `/api/v1/specialists/${params.id}`,
      );
      const raw = res.data;
      specialist =
        raw && typeof raw === "object" && "data" in raw
          ? (raw.data as Specialist)
          : (raw as Specialist);
    } catch {
      specialist = specialists.find((s) => s._id === params.id) ?? null;
    }
  }

  return { categories, specialists, specialist };
};
