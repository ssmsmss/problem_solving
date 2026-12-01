"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { BookmarksProvider } from "./Bookmarks";
import { isDemo, supabase } from "@/lib/supabase";

type Auth = { ready: boolean; user: User | null; isAdmin: boolean };
const AuthContext = createContext<Auth>({ ready: false, user: null, isAdmin: false });
export const useAuth = () => useContext(AuthContext);

export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(isDemo);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(isDemo);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    setIsAdmin(false);
    if (userId) {
      supabase.rpc("is_admin").then(({ data }) => {
        if (active) setIsAdmin(data === true);
      });
    }
    return () => {
      active = false;
    };
  }, [userId]);

  return (
    <AuthContext.Provider value={{ ready, user, isAdmin }}>
      <BookmarksProvider userId={userId}>{children}</BookmarksProvider>
    </AuthContext.Provider>
  );
}
