"use client";

// The shell's only session control: clears the cookie (the action redirects).
import { useTransition } from "react";
import { logout } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const [pending, start] = useTransition();

  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      onClick={() => start(() => void logout())}
    >
      Keluar
    </Button>
  );
}
