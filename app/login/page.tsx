"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/Providers";
import { isDemo, supabase } from "@/lib/supabase";

export default function Login() {
  const { user } = useAuth();
  const [signUp, setSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  if (isDemo) return <p className="panel">데모 모드에서는 로그인 없이 사용할 수 있습니다.</p>;
  if (user) {
    return (
      <div className="panel stack">
        <p>{user.email} 계정으로 로그인했습니다.</p>
        <Link href="/solve" className="btn primary">
          문제 풀러 가기
        </Link>
      </div>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    const credentials = { email, password };
    const { data, error } = signUp
      ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: `${window.location.origin}/login` } })
      : await supabase.auth.signInWithPassword(credentials);
    setBusy(false);
    if (error) setMessage(`${signUp ? "가입" : "로그인"}하지 못했습니다. ${error.message}`);
    else if (signUp && !data.session) setMessage("확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.");
  };

  return (
    <form className="panel stack form" onSubmit={submit}>
      <h1>{signUp ? "회원가입" : "로그인"}</h1>
      <label htmlFor="email">
        이메일
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label htmlFor="password">
        비밀번호
        <input
          id="password"
          type="password"
          required
          minLength={6}
          autoComplete={signUp ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {message && <p role="status">{message}</p>}
      <button className="btn primary" disabled={busy}>
        {signUp ? "가입하기" : "로그인"}
      </button>
      <button type="button" className="btn ghost" onClick={() => setSignUp(!signUp)}>
        {signUp ? "이미 계정이 있습니다" : "처음이라면 회원가입"}
      </button>
    </form>
  );
}
