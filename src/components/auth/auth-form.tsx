"use client";

import { useActionState } from "react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthActionState } from "@/app/actions/auth";

type AuthFormProps = {
  title: string;
  description: string;
  action: (
    prev: AuthActionState,
    formData: FormData,
  ) => Promise<AuthActionState>;
  submitLabel: string;
  footer?: React.ReactNode;
  showDisplayName?: boolean;
  showEmail?: boolean;
  showPassword?: boolean;
  passwordLabel?: string;
};

const initialState: AuthActionState = {};

export function AuthForm({
  title,
  description,
  action,
  submitLabel,
  footer,
  showDisplayName = false,
  showEmail = true,
  showPassword = true,
  passwordLabel = "Password",
}: AuthFormProps) {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {showDisplayName ? (
            <div className="space-y-2">
              <Label htmlFor="displayName">Display name</Label>
              <Input
                id="displayName"
                name="displayName"
                autoComplete="nickname"
                placeholder="How teammates see you"
              />
            </div>
          ) : null}

          {showEmail ? (
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </div>
          ) : null}

          {showPassword ? (
            <div className="space-y-2">
              <Label htmlFor="password">{passwordLabel}</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={
                  passwordLabel.toLowerCase().includes("new")
                    ? "new-password"
                    : "current-password"
                }
                required
                minLength={8}
              />
            </div>
          ) : null}

          {state.error ? (
            <Alert variant="destructive">
              <AlertTitle>Could not continue</AlertTitle>
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          {state.success ? (
            <Alert>
              <AlertTitle>Almost there</AlertTitle>
              <AlertDescription>{state.success}</AlertDescription>
            </Alert>
          ) : null}

          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Working…" : submitLabel}
          </Button>
        </form>
      </CardContent>
      {footer ? (
        <CardFooter className="justify-center">{footer}</CardFooter>
      ) : null}
    </Card>
  );
}

export function AuthLinks({
  links,
}: {
  links: { href: string; label: string }[];
}) {
  return (
    <p className="text-muted-foreground space-x-3 text-center text-sm">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="text-primary underline-offset-4 hover:underline"
        >
          {link.label}
        </Link>
      ))}
    </p>
  );
}
