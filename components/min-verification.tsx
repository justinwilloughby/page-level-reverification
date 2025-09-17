"use client";

import { useSession } from "@clerk/nextjs";
import { EmailCodeFactor } from "@clerk/types";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function MinVerificationComponent() {
  const { session, isLoaded } = useSession();
  const router = useRouter();
  
  const [emailFactor, setEmailFactor] = useState<EmailCodeFactor | null>(null);
  const [code, setCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isComplete, setIsComplete] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState(() => {
    if (typeof window !== 'undefined') {
      const url = new URLSearchParams(window.location.search);
      return url.get("redirectUrl") || "";
    }
    return "";
  });
  const hasStarted = useRef(false);

  useEffect(() => {
    if (!session || !isLoaded || emailFactor || hasStarted.current) return;
    
    hasStarted.current = true;

    setIsLoading(true);
    setError(null);

    session.startVerification({ level: "first_factor" })
      .then(async (response) => {
        if (response.status === "needs_first_factor") {
          const emailFactor = response.supportedFirstFactors?.find(
            (factor) => factor.strategy === 'email_code'
          ) as EmailCodeFactor;

          if (emailFactor) {
            await session.prepareFirstFactorVerification({
              strategy: emailFactor.strategy,
              emailAddressId: emailFactor.emailAddressId,
            });
            setEmailFactor(emailFactor);
          } else {
            setError("Email verification not supported");
            hasStarted.current = false;
          }
        } else {
          setError("Verification already completed or not required");
          hasStarted.current = false;
        }
      })
      .catch((err) => {
        setError(err.message || "Failed to start verification");
        hasStarted.current = false; // Reset so user can try again
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [session, isLoaded]);

  useEffect(() => {
    if (isComplete && redirectUrl) {
      const timer = setTimeout(() => {
        try {
          const url = new URL(redirectUrl, window.location.origin);
          if (url.origin === window.location.origin) {
            router.push(url.pathname + url.search + url.hash);
          } else {
            router.push('/'); // Safe fallback
          }
        } catch {
          router.push('/'); // Invalid URL fallback
        }
      }, 1500);

      return () => clearTimeout(timer);
    }
  }, [isComplete, redirectUrl, router]);

  const handleVerification = async () => {
    if (!session || !code.trim() || isLoading) return;

    setIsLoading(true);
    setError(null);

    try {
      await session.attemptFirstFactorVerification({
        strategy: 'email_code',
        code: code.trim(),
      });
      setIsComplete(true);
    } catch (err: unknown) {
      const error = err as Error;
      setError(error.message || "Invalid verification code");
    } finally {
      setIsLoading(false);
    }
  };

  // Loading state
  if (isLoading && !emailFactor) {
    return (
      <div>
        <h1>Email Verification</h1>
        <p>Starting verification...</p>
      </div>
    );
  }

  // Error state
  if (error && !emailFactor) {
    return (
      <div>
        <h1>Email Verification</h1>
        <p>Error: {error}</p>
        <button onClick={() => {
          hasStarted.current = false;
          setError(null);
          setEmailFactor(null);
        }}>Try Again</button>
      </div>
    );
  }

  // Success state
  if (isComplete) {
    return (
      <div>
        <h1>Email Verification</h1>
        <p>✅ Verification successful!</p>
        {redirectUrl && (
          <p>Redirecting you back to {redirectUrl}...</p>
        )}
      </div>
    );
  }

  // No email factor available
  if (!emailFactor) {
    return (
      <div>
        <h1>Email Verification</h1>
        <p>Setting up verification...</p>
      </div>
    );
  }

  // Main verification form
  return (
    <div>
      <h1>Email Verification</h1>
      <p>Enter the code sent to: <strong>{emailFactor.safeIdentifier}</strong></p>
      
      <input
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Enter verification code"
        disabled={isLoading}
        autoFocus
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
      />
      
      <button
        onClick={handleVerification}
        disabled={isLoading || !code.trim()}
      >
        {isLoading ? "Verifying..." : "Verify"}
      </button>

      {error && <p style={{ color: 'red' }}>Error: {error}</p>}
    </div>
  );
}