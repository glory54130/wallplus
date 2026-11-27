"use client";

import React from "react";
import Link from "next/link";
import {
  LayoutGrid,
  LogIn,
  LogOut,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";

interface NavbarProps {
  compact?: boolean;
  /** When true (wall & takeaway pages), never show admin links or instructor login to students */
  studentFacing?: boolean;
  /** When true, hides instructor controls in Navbar even when signed in as instructor (for Student Preview) */
  forceStudentView?: boolean;
  rightSlot?: React.ReactNode;
}

export function Navbar({
  compact = false,
  studentFacing = false,
  forceStudentView = false,
  rightSlot,
}: NavbarProps) {
  const { user, isDemoMode, signInAsInstructor, logout } = useAuth();
  const isInstructor = Boolean(user?.isInstructor) && !forceStudentView;

  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/10 bg-slate-950/85 text-white backdrop-blur-md">
      <div
        className={`mx-auto flex items-center justify-between gap-3 px-4 ${
          compact ? "h-11 max-w-full" : "h-16 max-w-7xl"
        }`}
      >
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2">
            <div
              className={`flex items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-lg shadow-indigo-500/25 transition-transform group-hover:scale-105 ${
                compact ? "h-7 w-7 rounded-lg" : "h-9 w-9"
              }`}
            >
              <Sparkles className={compact ? "h-4 w-4 text-white" : "h-5 w-5 text-white"} />
            </div>
            <div className="leading-tight">
              <span
                className={`font-bold tracking-tight text-white ${
                  compact ? "text-base" : "text-lg"
                }`}
              >
                Wallplus
              </span>
              {!compact && (
                <span className="ml-2 hidden rounded-full bg-indigo-500/20 px-2 py-0.5 text-[11px] font-medium text-indigo-200 sm:inline-block">
                  互動教學協作牆
                </span>
              )}
            </div>
          </Link>

          {/* Show Demo Mode notice ONLY to authenticated instructor or on non-student admin/home pages */}
          {isDemoMode && isInstructor && (
            <span className="hidden items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-xs text-amber-200 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              本機展示模式（尚未連線 Firebase）
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {rightSlot}

          {/* Show Admin Dashboard link ONLY to already authenticated instructor */}
          {isInstructor && (
            <Link
              href="/admin"
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-slate-100 transition hover:bg-white/15"
            >
              <LayoutGrid className="h-4 w-4 text-indigo-300" />
              <span className="hidden sm:inline">講師後台</span>
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <div
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  isInstructor
                    ? "border border-indigo-400/30 bg-indigo-500/25 text-indigo-200"
                    : "border border-emerald-400/30 bg-emerald-500/20 text-emerald-200"
                }`}
              >
                {isInstructor ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5" />
                )}
                <span className="max-w-[110px] truncate">{user.displayName}</span>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
                title={isInstructor ? "登出講師帳號" : "切換暱稱／登出"}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            /* Never show Instructor Login button on student-facing wall/takeaway routes */
            !studentFacing && (
              <button
                type="button"
                onClick={() => signInAsInstructor()}
                className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-500"
              >
                <LogIn className="h-4 w-4" />
                <span>講師登入</span>
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
