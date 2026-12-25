/**
 * @file auth-shell.tsx
 * @description The frame around the screens from before the dashboard. On a
 * desktop it is a card with a picture beside the form; on a phone, the form only.
 */

import type { ReactNode } from "react";

export function AuthShell({
  art = "/art/home.svg",
  title,
  text,
  children,
}: {
  art?: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <main className="corners min-h-dvh safe-top safe-bottom lg:grid lg:place-items-center lg:p-8">
      <div className="mx-auto w-full lg:grid lg:max-w-5xl lg:grid-cols-2 lg:overflow-hidden lg:rounded-[2rem] lg:border lg:border-border lg:bg-card">
        <aside className="hidden flex-col items-center justify-center bg-secondary p-10 text-center lg:flex">
          <img src={art} alt="" className="art-float h-72 w-72 xl:h-80 xl:w-80" />
          <p className="mt-6 text-2xl font-extrabold">{title}</p>
          <p className="mt-2 max-w-sm text-lg text-muted-foreground">{text}</p>
        </aside>
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-10 lg:min-h-[40rem]">
          {children}
        </div>
      </div>
    </main>
  );
}
