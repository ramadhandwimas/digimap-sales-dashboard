import { notFound } from "next/navigation";
import LoginExperience from "../login/login-experience";
import { isLoginDesignPreview } from "@/lib/m238-login-preview";

export const dynamic = "force-dynamic";

export default function LoginDesignPreviewPage() {
  if (!isLoginDesignPreview()) notFound();
  return <LoginExperience preview />;
}
