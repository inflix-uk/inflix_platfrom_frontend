"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff, RefreshCw } from "lucide-react";

/** Platform password policy: 10+ chars, one upper, one lower, one number (matches backend passwordPolicy). */
export function isStrongPassword(pwd: string): boolean {
  return pwd.length >= 10 && /[A-Z]/.test(pwd) && /[a-z]/.test(pwd) && /\d/.test(pwd);
}

/** Strong random password that meets the policy, without look-alike characters (0/O, 1/l/I). */
export function generatePassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const all = upper + lower + digits;
  const rand = (n: number) => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % n;
  };
  const chars = [upper[rand(upper.length)], lower[rand(lower.length)], digits[rand(digits.length)]];
  while (chars.length < length) chars.push(all[rand(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  return [
    copied,
    (text: string) => {
      navigator.clipboard?.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    },
  ];
}

/** Password input with show/hide, Generate and Copy. Shows a hint while the value breaks the policy. */
export function PasswordField({
  value,
  onChange,
  placeholder = "••••••••••",
  compact = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Smaller text and padding, for dense forms. */
  compact?: boolean;
}) {
  const pad = compact ? "py-1.5 text-sm" : "py-2";
  const [show, setShow] = useState(false);
  const [copied, copy] = useCopied();
  const btn = `inline-flex items-center gap-1.5 px-3 ${compact ? "py-1.5" : "py-2"} border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap`;
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            type={show ? "text" : "password"}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="new-password"
            className={`border border-gray-300 rounded-lg px-3 ${pad} pr-10 w-full font-mono focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-shadow`}
            placeholder={placeholder}
          />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 px-3 text-gray-400 hover:text-gray-600">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <button type="button" onClick={() => { onChange(generatePassword()); setShow(true); }} className={btn} aria-label="Generate password">
          <RefreshCw className="h-4 w-4" /> <span className={compact ? "hidden sm:inline" : ""}>Generate</span>
        </button>
        <button type="button" disabled={!value} onClick={() => copy(value)} className={btn} aria-label="Copy password">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} <span className={compact ? "hidden sm:inline" : ""}>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      {value && !isStrongPassword(value) && (
        <p className="text-xs text-red-500 mt-1">Needs 10+ characters with an upper case letter, a lower case letter and a number.</p>
      )}
    </div>
  );
}

/** Login details shown once (after create or reset) so they can be sent to the customer. Never stored. */
export function LoginDetails({ url, email, password }: { url?: string | null; email: string; password?: string }) {
  const [copied, copy] = useCopied();
  const text = [
    url ? `Open: ${url}` : "",
    `Email: ${email}`,
    password ? `Password: ${password}` : "",
    password ? "Please change your password after your first login." : "",
  ].filter(Boolean).join("\n");
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-medium text-gray-500">Send this to the customer</p>
        <button type="button" onClick={() => copy(text)} className="text-xs font-medium text-orange-600 hover:text-orange-700">
          {copied ? "Copied" : "Copy login details"}
        </button>
      </div>
      <pre className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs font-mono text-gray-800 whitespace-pre-wrap">{text}</pre>
      <p className="text-xs text-gray-400 mt-1">Shown once. The password is not stored anywhere you can view it later.</p>
    </div>
  );
}
