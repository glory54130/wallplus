"use client";

import React from "react";
import Link from "next/link";
import {
  LayoutGrid,
  LogIn,
  LogOut,
  ShieldCheck,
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
    <header className="no-print sticky top-0 z-40 border-b border-purple-200/70 bg-white/85 text-slate-800 backdrop-blur-md">
      <div
        className={`mx-auto flex items-center justify-between gap-3 px-4 ${
          compact ? "h-11 max-w-full" : "h-16 max-w-7xl"
        }`}
      >
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2">
            <img
              src="/wallplus-icon.png"
              alt="Wallplus"
              className={`shrink-0 object-contain transition-transform group-hover:scale-105 ${
                compact ? "h-7 w-7 rounded-lg" : "h-9 w-9 rounded-xl"
              }`}
            />
            <div className="leading-tight">
              <span
                className={`font-extrabold tracking-tight text-slate-900 ${
                  compact ? "text-base" : "text-lg"
                }`}
              >
                Wallplus
              </span>
              {!compact && (
                <span className="ml-2 hidden rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-purple-700 sm:inline-block">
                  互動教學協作牆
                </span>
              )}
            </div>
          </Link>

          {/* Show Demo Mode notice ONLY to authenticated instructor or on non-student admin/home pages */}
          {isDemoMode && isInstructor && (
            <span className="hidden items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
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
              className="flex items-center gap-1.5 rounded-full border border-purple-300 bg-purple-100 px-3.5 py-1.5 text-sm font-bold text-purple-950 transition hover:bg-purple-200"
            >
              <LayoutGrid className="h-4 w-4 text-purple-700" />
              <span className="hidden sm:inline">講師後台</span>
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <div
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                  isInstructor
                    ? "border border-pink-300 bg-pink-100 text-pink-950"
                    : "border border-emerald-300 bg-emerald-100 text-emerald-950"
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
                className="rounded-full p-1.5 text-slate-600 transition hover:bg-rose-100 hover:text-rose-800"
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
                className="flex items-center gap-1.5 rounded-full border border-purple-300 bg-purple-100 px-4 py-1.5 text-sm font-bold text-purple-950 transition hover:bg-purple-200"
              >
                <LogIn className="h-4 w-4 text-purple-800" />
                <span>講師登入</span>
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
