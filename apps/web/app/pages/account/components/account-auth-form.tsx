import { platformAuthOAuthPath } from "@imsweb/contracts/paths"
import {
  ArrowRightIcon,
  CircleCheckIcon,
  KeyRoundIcon,
  EyeIcon,
  EyeOffIcon,
  LoaderCircleIcon,
  LogInIcon,
  MailCheckIcon,
  SendIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserPlusIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router"

import {
  NavigationBoundary,
  NavigationLink,
} from "~/components/navigation/navigation-link"
import { platformOAuthButtonStyle } from "~/components/platform/platform-oauth-button-theme"
import { PlatformOAuthProviderIcon } from "~/components/platform/platform-oauth-provider-icon"
import { usePlatformSession } from "~/components/platform/platform-session-provider"
import { PageShell } from "~/components/shared/page-shell"
import type { PlatformOAuthProvider, PublicPolicy } from "~/lib/api"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import {
  getPlatformOAuthProviders,
  getRegistrationPolicies,
  isApiError,
  loginPlatform,
  platformLoginInputSchema,
  platformPasswordResetSubmissionSchema,
  platformRegistrationVerificationInputSchema,
  platformRegisterInputSchema,
  registerPlatform,
  resetPlatformPassword,
  sendPlatformPasswordResetVerificationCode,
  sendPlatformRegistrationVerificationCode,
} from "~/lib/api"
import { IS_APP_TARGET } from "~/lib/app-target"
import { useNavigation } from "~/lib/navigation/use-navigation"
import { cn } from "~/lib/utils"
import { accountAuthPath, accountReturnTo } from "../account-auth-return"
import { PlatformOAuthAppSection } from "./platform-oauth-app-section"
import { RegistrationPoliciesConsent } from "./registration-policies-consent"
import {
  platformOAuthReasonKey,
  type PlatformOAuthAppErrorKey,
} from "./use-platform-oauth-app-login"

type AccountAuthMode = "login" | "register" | "reset"
type FieldName =
  | "email"
  | "password"
  | "displayName"
  | "confirmPassword"
  | "code"
type FieldErrors = Partial<Record<FieldName, string>>
type VerificationFeedbackKind = "error" | "success"
type PlatformOAuthProviderStatus = "idle" | "loading" | "ready" | "error"

// The email survives the whole-page navigation an OAuth round trip performs.
// Only the email: never the password or a verification code.
const EMAIL_DRAFT_STORAGE_KEY = "ims.platform.email-draft"

function readEmailDraft(): string {
  try {
    return window.sessionStorage.getItem(EMAIL_DRAFT_STORAGE_KEY) ?? ""
  } catch {
    return ""
  }
}

function writeEmailDraft(email: string): void {
  try {
    if (email) window.sessionStorage.setItem(EMAIL_DRAFT_STORAGE_KEY, email)
    else window.sessionStorage.removeItem(EMAIL_DRAFT_STORAGE_KEY)
  } catch {
    // Storage may be denied in a hardened WebView; the form still works.
  }
}

function clearEmailDraft(): void {
  writeEmailDraft("")
}

function remainingCooldownSeconds(deadline: number): number {
  return Math.min(600, Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
}

interface AccountAuthFormProps {
  mode: AccountAuthMode
}

export function AccountAuthForm({ mode }: AccountAuthFormProps) {
  const { t } = useTranslation()
  const navigate = useNavigation()
  const platform = usePlatformSession()
  const [searchParams, setSearchParams] = useSearchParams()
  // A whole-page OAuth navigation drops in-memory form state, so the email is
  // restored from sessionStorage. The password and any verification code are
  // never persisted.
  const [email, setEmail] = useState(() =>
    mode === "register" ? "" : readEmailDraft()
  )
  const [password, setPassword] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [verificationCode, setVerificationCode] = useState("")
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sendingVerification, setSendingVerification] = useState(false)
  const [verificationRequested, setVerificationRequested] = useState(false)
  const [verificationCooldownSeconds, setVerificationCooldownSeconds] =
    useState(0)
  const [verificationCooldownDeadline, setVerificationCooldownDeadline] =
    useState<number | null>(null)
  const [verificationFeedback, setVerificationFeedback] = useState("")
  const [verificationFeedbackKind, setVerificationFeedbackKind] =
    useState<VerificationFeedbackKind>("success")
  const [completed, setCompleted] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [requestError, setRequestError] = useState("")
  const [oauthProviders, setOauthProviders] = useState<PlatformOAuthProvider[]>(
    []
  )
  const [oauthProvidersStatus, setOauthProvidersStatus] =
    useState<PlatformOAuthProviderStatus>("idle")
  const [oauthProvidersAttempt, setOauthProvidersAttempt] = useState(0)
  const [registrationPolicies, setRegistrationPolicies] = useState<
    readonly PublicPolicy[]
  >([])
  const [registrationConsentEnabled, setRegistrationConsentEnabled] =
    useState(false)
  const [privacyAccepted, setPrivacyAccepted] = useState(false)
  const [privacyError, setPrivacyError] = useState("")
  // Read once from the launch URL; the effect below drops the parameter so a
  // refresh cannot repeat the message.
  const [oauthFailureKey] = useState<PlatformOAuthAppErrorKey | null>(() => {
    const reason = searchParams.get("oauth")
    return reason ? platformOAuthReasonKey(reason) : null
  })

  const isRegister = mode === "register"
  const isReset = mode === "reset"
  const resetSucceeded =
    mode === "login" && searchParams.get("reset") === "success"
  const hasVerificationCode = isRegister || isReset
  const returnTo = IS_APP_TARGET
    ? null
    : accountReturnTo(searchParams.get("returnTo"))
  const accountHome = returnTo ?? "/account/me"
  const loginPath = accountAuthPath("login", returnTo)
  const registerPath = accountAuthPath("register", returnTo)
  const resetPath = accountAuthPath("password-reset", returnTo)
  const resetCompletePath = accountAuthPath("login", returnTo, { reset: true })
  const signedIn = Boolean(
    platform.session &&
    (platform.status === "authenticated" || platform.status === "restricted")
  )
  const verificationCoolingDown = verificationCooldownSeconds > 0
  const title = t(
    isRegister
      ? "platformAuth.register.title"
      : isReset
        ? "platformAuth.reset.title"
        : "platformAuth.login.title"
  )
  const description = t(
    isRegister
      ? "platformAuth.register.description"
      : isReset
        ? "platformAuth.reset.description"
        : "platformAuth.login.description"
  )

  useEffect(() => {
    if (completed || (!isReset && returnTo && signedIn)) {
      void navigate(isReset ? resetCompletePath : accountHome, {
        replace: true,
      })
    }
  }, [
    accountHome,
    completed,
    isReset,
    navigate,
    resetCompletePath,
    returnTo,
    signedIn,
  ])

  useEffect(() => {
    if (isReset) return
    let active = true
    void getPlatformOAuthProviders()
      .send()
      .then((response) => {
        if (!active) return
        setOauthProviders(response.providers)
        setOauthProvidersStatus("ready")
      })
      .catch(() => {
        if (!active) return
        setOauthProviders([])
        setOauthProvidersStatus("error")
      })
    return () => {
      active = false
    }
  }, [isReset, oauthProvidersAttempt])

  useEffect(() => {
    let active = true
    void getRegistrationPolicies()
      .send()
      .then((response) => {
        if (!active) return
        setRegistrationConsentEnabled(response.registrationConsentEnabled)
        setRegistrationPolicies(response.policies)
      })
      .catch(() => {
        // A failed policy load must not block sign-in; the box disappears.
        if (active) {
          setRegistrationConsentEnabled(false)
          setRegistrationPolicies([])
        }
      })
    return () => {
      active = false
    }
  }, [])

  // The API sends failed round trips back with `?oauth=<reason>`. The message
  // is captured on first render; here the parameter is cleared so a refresh
  // does not repeat it.
  useEffect(() => {
    if (!searchParams.has("oauth")) return
    const next = new URLSearchParams(searchParams)
    next.delete("oauth")
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (mode === "register") return
    writeEmailDraft(email)
  }, [email, mode])

  useEffect(() => {
    if (platform.session) clearEmailDraft()
  }, [platform.session])

  useEffect(() => {
    if (verificationCooldownDeadline === null) return
    const updateCooldown = () => {
      const remaining = remainingCooldownSeconds(verificationCooldownDeadline)
      setVerificationCooldownSeconds(remaining)
      if (remaining === 0) setVerificationCooldownDeadline(null)
    }
    updateCooldown()
    const timer = window.setInterval(updateCooldown, 1000)
    return () => window.clearInterval(timer)
  }, [verificationCooldownDeadline])

  function startVerificationCooldown(seconds: number) {
    setVerificationCooldownSeconds(seconds)
    setVerificationCooldownDeadline(Date.now() + seconds * 1000)
  }

  function clearFieldError(field: FieldName) {
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function validate(): {
    email: string
    password: string
    displayName?: string
    code?: string
  } | null {
    const nextErrors: FieldErrors = {}
    const input = isRegister
      ? { email, password, displayName, code: verificationCode }
      : isReset
        ? { email, password, code: verificationCode }
        : { email, password }
    const result = isRegister
      ? platformRegisterInputSchema.safeParse(input)
      : isReset
        ? platformPasswordResetSubmissionSchema.safeParse(input)
        : platformLoginInputSchema.safeParse(input)

    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0]
        if (field === "email") {
          nextErrors.email = t("platformAuth.emailInvalid")
        } else if (field === "password") {
          nextErrors.password = t(
            isRegister || isReset
              ? password.length < 8
                ? "platformAuth.passwordShort"
                : "platformAuth.passwordLong"
              : password.trim()
                ? "platformAuth.passwordLegacyLong"
                : "platformAuth.passwordRequired"
          )
        } else if (field === "displayName") {
          nextErrors.displayName = t(
            displayName.trim()
              ? "platformAuth.displayNameLong"
              : "platformAuth.displayNameRequired"
          )
        } else if (field === "code") {
          nextErrors.code = t("platformAuth.verification.codeInvalid")
        }
      }
    }

    if ((isRegister || isReset) && password !== confirmPassword) {
      nextErrors.confirmPassword = t("platformAuth.passwordMismatch")
    }
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors)
      return null
    }

    return result.success ? result.data : null
  }

  function requestErrorMessage(error: unknown) {
    if (!isApiError(error)) return t("platformAuth.requestFailed")
    if (error.kind === "network") return t("platformAuth.networkError")
    if (error.status === 429) return t("platformAuth.rateLimited")
    if (!isRegister && !isReset && error.status === 401) {
      return t("platformAuth.invalidCredentials")
    }
    if (isRegister && error.status === 409) {
      return t("platformAuth.emailRegistered")
    }
    if (
      (isRegister || isReset) &&
      (error.code === "PLATFORM_EMAIL_VERIFICATION_INVALID" ||
        error.code === "PLATFORM_EMAIL_VERIFICATION_EXPIRED" ||
        error.code === "PLATFORM_PASSWORD_RESET_INVALID")
    ) {
      return t("platformAuth.verification.codeRejected")
    }
    return t("platformAuth.requestFailed")
  }

  function retryAfterSeconds(error: unknown): number | null {
    if (!isApiError(error) || error.kind !== "http" || error.status !== 429) {
      return null
    }
    const payload = error.payload
    if (
      !payload ||
      typeof payload !== "object" ||
      !("retryAfterSeconds" in payload)
    ) {
      return null
    }
    const value = payload.retryAfterSeconds
    return typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 600
      ? value
      : null
  }

  function retryOAuthProviders() {
    setOauthProvidersStatus("loading")
    setOauthProvidersAttempt((attempt) => attempt + 1)
  }

  async function sendVerificationCode() {
    setRequestError("")
    setVerificationFeedback("")
    setVerificationFeedbackKind("success")
    const result = platformRegistrationVerificationInputSchema.safeParse({
      email,
    })
    if (!result.success) {
      setFieldErrors((current) => ({
        ...current,
        email: t("platformAuth.emailInvalid"),
      }))
      return
    }

    setSendingVerification(true)
    try {
      const response = await (
        isReset
          ? sendPlatformPasswordResetVerificationCode(result.data)
          : sendPlatformRegistrationVerificationCode(result.data)
      ).send()
      setVerificationRequested(true)
      startVerificationCooldown(response.retryAfterSeconds)
      setVerificationFeedbackKind("success")
      setVerificationFeedback(
        t(
          isReset
            ? "platformAuth.passwordReset.accepted"
            : "platformAuth.verification.accepted"
        )
      )
    } catch (error) {
      setVerificationFeedbackKind("error")
      const seconds = retryAfterSeconds(error)
      if (seconds !== null) {
        setVerificationRequested(true)
        startVerificationCooldown(seconds)
        setVerificationFeedback(
          t("platformAuth.verification.rateLimited", { seconds })
        )
      } else if (isApiError(error) && error.status === 503) {
        setVerificationFeedback(t("platformAuth.verification.unavailable"))
      } else if (isApiError(error) && error.kind === "network") {
        setVerificationFeedback(t("platformAuth.networkError"))
      } else {
        setVerificationFeedback(t("platformAuth.verification.sendFailed"))
      }
    } finally {
      setSendingVerification(false)
    }
  }

  function requireOAuthConsent(): boolean {
    if (!registrationConsentEnabled || registrationPolicies.length === 0) {
      return true
    }
    if (privacyAccepted) return true
    setPrivacyError(t("platformAuth.privacy.required"))
    return false
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setRequestError("")
    const submission = validate()
    if (!submission) return
    if (
      !isReset &&
      registrationConsentEnabled &&
      registrationPolicies.length > 0 &&
      !privacyAccepted
    ) {
      setPrivacyError(t("platformAuth.privacy.required"))
      return
    }

    setSubmitting(true)
    try {
      if (isReset) {
        await resetPlatformPassword({
          email: submission.email,
          code: submission.code ?? "",
          password: submission.password,
        }).send()
        setCompleted(true)
        return
      }
      const session = isRegister
        ? await registerPlatform({
            email: submission.email,
            password: submission.password,
            displayName: submission.displayName ?? "",
            code: submission.code ?? "",
          }).send()
        : await loginPlatform({
            email: submission.email,
            password: submission.password,
          }).send()
      platform.acceptSession(session)
      setCompleted(true)
    } catch (error) {
      setRequestError(requestErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (platform.status === "loading") {
    return (
      <PageShell width="read" className="flex flex-1 items-center">
        <Alert>
          <LoaderCircleIcon
            className="animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
          <AlertTitle>{t("platformAuth.checkingSession")}</AlertTitle>
        </Alert>
      </PageShell>
    )
  }

  if (platform.session) {
    return (
      <PageShell width="read" className="flex flex-1 items-center">
        <section className="w-full space-y-5" aria-labelledby="signed-in-title">
          <Alert>
            <CircleCheckIcon aria-hidden="true" />
            <AlertTitle id="signed-in-title">
              {completed
                ? t(
                    isRegister
                      ? "platformAuth.register.success"
                      : "platformAuth.login.success"
                  )
                : t("platformAuth.signedInTitle")}
            </AlertTitle>
            <AlertDescription>
              {completed
                ? IS_APP_TARGET
                  ? t("platformAccount.app.authSuccessDescription")
                  : t(
                      isRegister
                        ? "platformAuth.register.successDescription"
                        : "platformAuth.login.successDescription"
                    )
                : t("platformAuth.signedInDescription", {
                    name: platform.session.profile.displayName,
                  })}
            </AlertDescription>
          </Alert>
          <NavigationLink
            to={accountHome}
            className={buttonVariants({
              size: "lg",
              className: "h-11 w-full",
            })}
          >
            {t(
              IS_APP_TARGET
                ? "platformAccount.app.enterAccount"
                : "platformAuth.enterWorkspace"
            )}
          </NavigationLink>
        </section>
      </PageShell>
    )
  }

  return (
    <PageShell
      width={IS_APP_TARGET ? "read" : "wide"}
      className={cn(
        "flex flex-1",
        IS_APP_TARGET
          ? "min-h-(--app-content-height) items-start overflow-x-hidden pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          : "items-center py-8 sm:py-12"
      )}
    >
      <div
        data-account-auth-layout={IS_APP_TARGET ? "app" : "web"}
        className={cn(
          "w-full",
          IS_APP_TARGET
            ? "mx-auto max-w-md"
            : "grid overflow-hidden rounded-xl border border-foreground/10 bg-card shadow-sm md:grid-cols-[1.18fr_0.82fr]"
        )}
      >
        {!IS_APP_TARGET ? (
          <aside className="relative hidden min-h-136 flex-col overflow-hidden bg-admin-ink p-8 text-admin-ink-foreground md:flex lg:p-10">
            <div
              className="flex h-1.5 w-full overflow-hidden rounded-full"
              aria-hidden="true"
            >
              <span className="flex-1 bg-franchise-765" />
              <span className="flex-1 bg-franchise-cg" />
              <span className="flex-1 bg-franchise-ml" />
              <span className="flex-1 bg-franchise-sidem" />
              <span className="flex-1 bg-franchise-sc" />
              <span className="flex-1 bg-franchise-gk" />
            </div>
            <div className="mt-8 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-admin-ink-subtle uppercase">
              <SparklesIcon
                className="size-4 text-franchise-765"
                aria-hidden="true"
              />
              IMSWeb / Platform
            </div>
            <div className="mt-auto">
              <p className="text-sm font-medium text-admin-ink-subtle">
                制作人身份空间
              </p>
              <h2 className="mt-3 text-3xl/tight font-semibold text-balance">
                {isRegister
                  ? "从这里开始，建立你的制作人身份"
                  : isReset
                    ? "重新掌握你的帐号"
                    : "欢迎回到交换空间"}
              </h2>
              <p className="mt-4 max-w-sm text-sm/6 text-admin-ink-subtle">
                {isRegister
                  ? "用邮箱确认帐号归属，之后即可管理自己的资料与交换名片。"
                  : isReset
                    ? "验证邮箱归属后设置新密码，已有登录会话会同时失效。"
                    : "登录后继续管理你的制作人资料、名片与交换事务所。"}
              </p>
              <ul className="mt-8 space-y-4 text-sm text-admin-ink-foreground">
                <li className="flex items-start gap-3">
                  <ShieldCheckIcon
                    className="mt-0.5 size-4 shrink-0 text-franchise-sidem"
                    aria-hidden="true"
                  />
                  <span>帐号与公开资料分开管理</span>
                </li>
                <li className="flex items-start gap-3">
                  <MailCheckIcon
                    className="mt-0.5 size-4 shrink-0 text-franchise-ml"
                    aria-hidden="true"
                  />
                  <span>邮箱验证保护注册归属</span>
                </li>
                <li className="flex items-start gap-3">
                  <ArrowRightIcon
                    className="mt-0.5 size-4 shrink-0 text-franchise-cg"
                    aria-hidden="true"
                  />
                  <span>登录后直达我的交换空间</span>
                </li>
              </ul>
            </div>
            <p className="mt-10 text-xs text-admin-ink-subtle">
              {isRegister
                ? "注册完成后即可继续完善资料。"
                : isReset
                  ? "密码更新后，请重新登录所有需要访问的设备。"
                  : "你的名片和资料会留在自己的工作区。"}
            </p>
          </aside>
        ) : null}

        <section
          className={cn(
            "min-w-0",
            IS_APP_TARGET ? "w-full py-1" : "bg-card p-5 sm:p-8 lg:p-10"
          )}
        >
          <header className="border-b pb-5">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              <span
                className="size-2 rounded-full bg-primary"
                aria-hidden="true"
              />
              {isRegister
                ? "Create account"
                : isReset
                  ? "Reset password"
                  : "Sign in"}
            </div>
            <h1 className="mt-3 font-heading text-2xl/snug font-semibold sm:text-3xl">
              {title}
            </h1>
            <p
              id={`${mode}-description`}
              className="mt-2 text-sm/6 text-muted-foreground"
            >
              {description}
            </p>
          </header>
          <div className="pt-6">
            <form
              className="space-y-5"
              onSubmit={submit}
              noValidate
              aria-describedby={`${mode}-description`}
            >
              {resetSucceeded ? (
                <Alert>
                  <CircleCheckIcon aria-hidden="true" />
                  <AlertTitle>
                    {t("platformAuth.passwordReset.complete")}
                  </AlertTitle>
                </Alert>
              ) : null}

              {oauthFailureKey ? (
                <Alert variant="destructive">
                  <AlertTitle>{t(oauthFailureKey)}</AlertTitle>
                </Alert>
              ) : null}

              {requestError ? (
                <Alert variant="destructive">
                  <AlertTitle>{t("platformAuth.requestFailed")}</AlertTitle>
                  <AlertDescription>{requestError}</AlertDescription>
                </Alert>
              ) : null}

              <FieldGroup>
                {isRegister ? (
                  <Field
                    data-invalid={Boolean(fieldErrors.displayName) || undefined}
                  >
                    <FieldLabel htmlFor="platform-display-name">
                      {t("platformAuth.displayName")}
                    </FieldLabel>
                    <Input
                      id="platform-display-name"
                      name="displayName"
                      autoComplete="name"
                      maxLength={80}
                      autoFocus={!IS_APP_TARGET}
                      value={displayName}
                      aria-invalid={Boolean(fieldErrors.displayName)}
                      aria-describedby={
                        fieldErrors.displayName
                          ? "platform-display-name-error"
                          : undefined
                      }
                      onChange={(event) => {
                        setDisplayName(event.target.value)
                        clearFieldError("displayName")
                      }}
                    />
                    <FieldError id="platform-display-name-error">
                      {fieldErrors.displayName}
                    </FieldError>
                  </Field>
                ) : null}

                <Field data-invalid={Boolean(fieldErrors.email) || undefined}>
                  <FieldLabel htmlFor="platform-email">
                    {t("platformAuth.email")}
                  </FieldLabel>
                  <Input
                    id="platform-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    maxLength={320}
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus={!IS_APP_TARGET && !isRegister}
                    value={email}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={
                      [
                        fieldErrors.email ? "platform-email-error" : "",
                        verificationFeedback
                          ? "platform-verification-feedback"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                    onChange={(event) => {
                      setEmail(event.target.value)
                      clearFieldError("email")
                      setVerificationCode("")
                      setVerificationRequested(false)
                      setVerificationCooldownSeconds(0)
                      setVerificationCooldownDeadline(null)
                      setVerificationFeedback("")
                      setVerificationFeedbackKind("success")
                      clearFieldError("code")
                    }}
                  />
                  <FieldError id="platform-email-error">
                    {fieldErrors.email}
                  </FieldError>
                  {hasVerificationCode ? (
                    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p
                        id="platform-verification-feedback"
                        className={
                          verificationFeedbackKind === "error"
                            ? "text-sm text-destructive"
                            : "text-sm text-muted-foreground"
                        }
                        role={
                          verificationFeedbackKind === "error"
                            ? "alert"
                            : "status"
                        }
                        aria-live="polite"
                      >
                        {verificationFeedback ||
                          t(
                            isReset
                              ? "platformAuth.passwordReset.deliveryHint"
                              : "platformAuth.verification.deliveryHint"
                          )}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        className="shrink-0"
                        disabled={
                          submitting ||
                          sendingVerification ||
                          verificationCoolingDown
                        }
                        onClick={() => void sendVerificationCode()}
                      >
                        {sendingVerification ? (
                          <LoaderCircleIcon
                            data-icon="inline-start"
                            className="animate-spin motion-reduce:animate-none"
                            aria-hidden="true"
                          />
                        ) : verificationRequested ? (
                          <MailCheckIcon
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                        ) : (
                          <SendIcon
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                        )}
                        {sendingVerification
                          ? t("platformAuth.verification.sending")
                          : verificationCoolingDown
                            ? t("platformAuth.verification.resendCountdown", {
                                seconds: verificationCooldownSeconds,
                              })
                            : t(
                                verificationRequested
                                  ? "platformAuth.verification.resend"
                                  : "platformAuth.verification.send"
                              )}
                      </Button>
                    </div>
                  ) : null}
                </Field>

                {hasVerificationCode ? (
                  <Field data-invalid={Boolean(fieldErrors.code) || undefined}>
                    <FieldLabel htmlFor="platform-verification-code">
                      {t("platformAuth.verification.code")}
                    </FieldLabel>
                    <Input
                      id="platform-verification-code"
                      name="code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={verificationCode}
                      aria-invalid={Boolean(fieldErrors.code)}
                      aria-describedby={
                        fieldErrors.code
                          ? "platform-verification-code-error"
                          : "platform-verification-code-hint"
                      }
                      onChange={(event) => {
                        setVerificationCode(
                          event.target.value.replace(/\D/g, "").slice(0, 6)
                        )
                        clearFieldError("code")
                      }}
                    />
                    <p
                      id="platform-verification-code-hint"
                      className="text-sm text-muted-foreground"
                    >
                      {t(
                        isReset
                          ? "platformAuth.passwordReset.codeHint"
                          : "platformAuth.verification.codeHint"
                      )}
                    </p>
                    <FieldError id="platform-verification-code-error">
                      {fieldErrors.code}
                    </FieldError>
                  </Field>
                ) : null}

                <Field
                  data-invalid={Boolean(fieldErrors.password) || undefined}
                >
                  <div className="flex items-center justify-between gap-3">
                    <FieldLabel htmlFor="platform-password">
                      {t("platformAuth.password")}
                    </FieldLabel>
                    {!isRegister && !isReset ? (
                      <NavigationLink
                        to={resetPath}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-primary"
                      >
                        <KeyRoundIcon className="size-3.5" aria-hidden="true" />
                        {t("platformAuth.forgotPassword")}
                      </NavigationLink>
                    ) : null}
                  </div>
                  <div className="relative">
                    <Input
                      id="platform-password"
                      name="password"
                      type={passwordVisible ? "text" : "password"}
                      autoComplete={
                        isRegister || isReset
                          ? "new-password"
                          : "current-password"
                      }
                      maxLength={isRegister || isReset ? 72 : undefined}
                      className="pr-10"
                      value={password}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={
                        fieldErrors.password
                          ? "platform-password-error"
                          : undefined
                      }
                      onChange={(event) => {
                        setPassword(event.target.value)
                        clearFieldError("password")
                        clearFieldError("confirmPassword")
                      }}
                    />
                    <button
                      type="button"
                      className="absolute top-0 right-0 flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      aria-label={t(
                        passwordVisible
                          ? "platformAuth.hidePassword"
                          : "platformAuth.showPassword"
                      )}
                      aria-pressed={passwordVisible}
                      onClick={() => setPasswordVisible((visible) => !visible)}
                    >
                      {passwordVisible ? (
                        <EyeOffIcon className="size-4" aria-hidden="true" />
                      ) : (
                        <EyeIcon className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <FieldError id="platform-password-error">
                    {fieldErrors.password}
                  </FieldError>
                </Field>

                {isRegister || isReset ? (
                  <Field
                    data-invalid={
                      Boolean(fieldErrors.confirmPassword) || undefined
                    }
                  >
                    <FieldLabel htmlFor="platform-confirm-password">
                      {t("platformAuth.confirmPassword")}
                    </FieldLabel>
                    <Input
                      id="platform-confirm-password"
                      name="confirmPassword"
                      type={passwordVisible ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={72}
                      value={confirmPassword}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={
                        fieldErrors.confirmPassword
                          ? "platform-confirm-password-error"
                          : undefined
                      }
                      onChange={(event) => {
                        setConfirmPassword(event.target.value)
                        clearFieldError("confirmPassword")
                      }}
                    />
                    <FieldError id="platform-confirm-password-error">
                      {fieldErrors.confirmPassword}
                    </FieldError>
                  </Field>
                ) : null}
              </FieldGroup>

              {!isReset &&
              registrationConsentEnabled &&
              registrationPolicies.length > 0 ? (
                <RegistrationPoliciesConsent
                  policies={registrationPolicies}
                  accepted={privacyAccepted}
                  onAcceptedChange={(accepted) => {
                    setPrivacyAccepted(accepted)
                    if (accepted) setPrivacyError("")
                  }}
                  error={privacyError}
                />
              ) : null}

              <Button
                type="submit"
                size="lg"
                className="h-11 w-full"
                disabled={submitting}
              >
                {submitting ? (
                  <LoaderCircleIcon
                    data-icon="inline-start"
                    className="animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : isRegister ? (
                  <UserPlusIcon data-icon="inline-start" aria-hidden="true" />
                ) : isReset ? (
                  <KeyRoundIcon data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <LogInIcon data-icon="inline-start" aria-hidden="true" />
                )}
                {t(
                  submitting
                    ? isRegister
                      ? "platformAuth.register.submitting"
                      : isReset
                        ? "platformAuth.reset.submitting"
                        : "platformAuth.login.submitting"
                    : isRegister
                      ? "platformAuth.register.submit"
                      : isReset
                        ? "platformAuth.reset.submit"
                        : "platformAuth.login.submit"
                )}
              </Button>

              {!isReset && oauthProvidersStatus === "error" ? (
                <Alert variant="destructive">
                  <AlertTitle>{t("platformAuth.oauth.loadFailed")}</AlertTitle>
                  <AlertDescription>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={retryOAuthProviders}
                    >
                      {t("platformAuth.oauth.retry")}
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}

              {!isReset && oauthProviders.length > 0 ? (
                IS_APP_TARGET ? (
                  <PlatformOAuthAppSection
                    providers={oauthProviders}
                    consentRequired={
                      registrationConsentEnabled &&
                      registrationPolicies.length > 0
                    }
                    consentAccepted={privacyAccepted}
                    onConsentRequired={() =>
                      setPrivacyError(t("platformAuth.privacy.required"))
                    }
                  />
                ) : (
                  <NavigationBoundary availability="web">
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
                        <span className="h-px flex-1 bg-border" />
                        <span>{t("platformAuth.oauth.continueWith")}</span>
                        <span className="h-px flex-1 bg-border" />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {oauthProviders.map((provider) => (
                          <NavigationLink
                            key={provider.code}
                            href={platformAuthOAuthPath(
                              `/${provider.code}/start?returnPath=${encodeURIComponent(accountHome)}`
                            )}
                            className={buttonVariants({
                              variant: "outline",
                              size: "lg",
                              className:
                                "h-11 min-w-0 justify-center hover:opacity-90",
                            })}
                            onClick={(event) => {
                              if (!requireOAuthConsent()) {
                                event.preventDefault()
                              }
                            }}
                            style={platformOAuthButtonStyle(
                              provider.buttonColor
                            )}
                          >
                            <PlatformOAuthProviderIcon
                              provider={provider.icon}
                              className="size-4"
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {provider.displayName}
                            </span>
                          </NavigationLink>
                        ))}
                      </div>
                    </div>
                  </NavigationBoundary>
                )
              ) : null}

              <p className="text-center text-sm text-muted-foreground">
                {t(
                  isRegister
                    ? "platformAuth.register.switchPrompt"
                    : isReset
                      ? "platformAuth.reset.switchPrompt"
                      : "platformAuth.login.switchPrompt"
                )}{" "}
                <NavigationLink
                  to={isRegister || isReset ? loginPath : registerPath}
                  className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                >
                  {t(
                    isRegister
                      ? "platformAuth.register.switchAction"
                      : isReset
                        ? "platformAuth.reset.switchAction"
                        : "platformAuth.login.switchAction"
                  )}
                </NavigationLink>
              </p>
            </form>
          </div>
        </section>
      </div>
    </PageShell>
  )
}
