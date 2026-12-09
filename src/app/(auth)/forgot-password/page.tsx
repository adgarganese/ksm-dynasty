import { AuthForm, AuthLinks } from "@/components/auth/auth-form";
import { requestPasswordResetAction } from "@/app/actions/auth";

export const metadata = {
  title: "Reset password",
};

export default function ForgotPasswordPage() {
  return (
    <AuthForm
      title="Reset password"
      description="We will email a link to choose a new password."
      action={requestPasswordResetAction}
      submitLabel="Send reset link"
      showPassword={false}
      footer={
        <AuthLinks links={[{ href: "/login", label: "Back to sign in" }]} />
      }
    />
  );
}
