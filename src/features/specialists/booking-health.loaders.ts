import axiosAuth from "../../helper/axios";
import type { BookingHealthResponse } from "../../types/specialist/booking-health";

export async function bookingHealthPageLoader() {
  const res = await axiosAuth.get<BookingHealthResponse>(
    "/api/v1/specialists/admin/booking-health",
  );
  return res.data.data;
}
