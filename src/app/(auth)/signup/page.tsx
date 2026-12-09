import { AuthForm, AuthLinks } from "@/components/auth/auth-form";
import { signUpAction } from "@/app/actions/auth";

export const metadata = {
  title: "Create account",
};

export default function SignupPage() {
  return (
    <AuthForm
      title="Create account"
      description="Use the email you want linked to your Sleeper team. The commissioner email becomes commissioner automatically."
      action={signUpAction}
      submitLabel="Sign up"
      showDisplayName
      footer={
        <AuthLinks
          links={[{ href: "/login", label: "Already have an account?" }]}
        />
      }
    />
  );
}
