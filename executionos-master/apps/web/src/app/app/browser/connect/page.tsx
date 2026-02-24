import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import ConnectFlow from "./ConnectFlow";

export default async function BrowserConnectPage({
  searchParams,
}: {
  searchParams: { domain?: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const domain =
    typeof searchParams.domain === "string" ? searchParams.domain : "";

  return <ConnectFlow domain={domain} />;
}
