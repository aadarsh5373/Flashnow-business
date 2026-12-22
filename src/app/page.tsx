import { redirect } from "next/navigation";
import { getSessionFromCookies } from "@/lib/auth";
import { getHomePathForRole } from "@/lib/types";

export default async function HomePage() {
  const session = await getSessionFromCookies();
  if (session) {
    if (
      session.storeApprovalStatus &&
      session.storeApprovalStatus !== "APPROVED" &&
      ["STORE_OWNER", "STORE_MANAGER", "STORE_STAFF"].includes(session.role)
    ) {
      redirect("/onboarding/pending");
    }
    redirect(getHomePathForRole(session.role));
  }
  redirect("/login");
}
