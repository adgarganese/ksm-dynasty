import { AuthForm, AuthLinks } from "@/components/auth/auth-form";
import { signInAction } from "@/app/actions/auth";

export const metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <AuthForm
      title="Sign in"
      description="Private league site — owners only."
      action={signInAction}
      submitLabel="Sign in"
      footer={
        <AuthLinks
          links={[
            { href: "/signup", label: "Create account" },
            { href: "/forgot-password", label: "Forgot password" },
          ]}
        />
      }
    />
  );
}
