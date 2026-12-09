import { AuthForm, AuthLinks } from "@/components/auth/auth-form";
import { updatePasswordAction } from "@/app/actions/auth";

export const metadata = {
  title: "Choose a new password",
};

export default function UpdatePasswordPage() {
  return (
    <AuthForm
      title="Choose a new password"
      description="Enter a new password for your account."
      action={updatePasswordAction}
      submitLabel="Update password"
      showEmail={false}
      passwordLabel="New password"
      footer={
        <AuthLinks links={[{ href: "/login", label: "Back to sign in" }]} />
      }
    />
  );
}
