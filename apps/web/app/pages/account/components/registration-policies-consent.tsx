import { useState } from "react"
import { useTranslation } from "react-i18next"

import { EditorialArticleBody } from "~/components/editorial/editorial-article-body"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import type { PublicPolicy } from "~/lib/api"

interface RegistrationPoliciesConsentProps {
  policies: readonly PublicPolicy[]
  accepted: boolean
  onAcceptedChange: (accepted: boolean) => void
  error?: string
}

function policyUpdatedAt(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat("zh-CN", { dateStyle: "long" }).format(date)
}

export function RegistrationPoliciesConsent({
  policies,
  accepted,
  onAcceptedChange,
  error,
}: RegistrationPoliciesConsentProps) {
  const { t } = useTranslation()
  const [openPolicy, setOpenPolicy] = useState<PublicPolicy | null>(null)
  const updatedAt = openPolicy ? policyUpdatedAt(openPolicy.updatedAt) : null

  if (policies.length === 0) return null

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <Checkbox
          id="platform-privacy-consent"
          className="mt-0.5"
          checked={accepted}
          onCheckedChange={(checked) => onAcceptedChange(checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error ? "platform-privacy-consent-error" : undefined
          }
        />
        <div className="text-sm/6 text-muted-foreground">
          <label
            htmlFor="platform-privacy-consent"
            className="cursor-pointer select-none"
          >
            {t("platformAuth.privacy.consentLabel")}
          </label>{" "}
          {policies.map((policy, index) => (
            <span key={policy.id}>
              {index > 0 ? (index === policies.length - 1 ? "和" : "、") : null}
              <button
                type="button"
                className="font-medium text-foreground underline underline-offset-4 transition-colors hover:text-primary"
                onClick={() => setOpenPolicy(policy)}
              >
                《{policy.title}》
              </button>
            </span>
          ))}
        </div>
      </div>
      {error ? (
        <p
          id="platform-privacy-consent-error"
          role="alert"
          className="text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <Dialog
        open={openPolicy !== null}
        onOpenChange={(open) => {
          if (!open) setOpenPolicy(null)
        }}
      >
        <DialogContent layout="pinned" className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="pr-10">{openPolicy?.title}</DialogTitle>
            <DialogDescription>
              {updatedAt
                ? t("platformAuth.privacy.updatedAt", { date: updatedAt })
                : t("platformAuth.privacy.dialogDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <EditorialArticleBody html={openPolicy?.html ?? ""} />
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpenPolicy(null)}
            >
              {t("platformAuth.privacy.dialogClose")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                onAcceptedChange(true)
                setOpenPolicy(null)
              }}
            >
              {t("platformAuth.privacy.dialogAccept")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
