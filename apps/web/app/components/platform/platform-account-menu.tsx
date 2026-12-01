import {
  CircleAlertIcon,
  CircleUserRoundIcon,
  CreditCardIcon,
  LibraryBigIcon,
  LoaderCircleIcon,
  LogInIcon,
  LogOutIcon,
  RefreshCwIcon,
  UserPlusIcon,
} from "lucide-react"
import { useTranslation } from "react-i18next"

import { usePlatformSession } from "~/components/platform/platform-session-provider"
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar"
import { MailIcon } from "lucide-react"
import { useNamecardUnread } from "~/lib/use-namecard-unread"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "~/components/ui/popover"
import { NavigationLink } from "~/components/navigation/navigation-link"

export function PlatformAccountMenu() {
  const { t } = useTranslation()
  const platform = usePlatformSession()
  const displayName = platform.session?.profile.displayName ?? ""
  const avatarSource = platform.session?.profile.avatarUrl
  const restricted = platform.status === "restricted"
  const triggerLabel =
    platform.status === "loading"
      ? t("platformAccount.loadingLabel")
      : platform.status === "error"
        ? t("platformAccount.error")
        : platform.status === "anonymous"
          ? t("platformAccount.anonymousLabel")
          : t(
              restricted
                ? "platformAccount.restrictedLabel"
                : "platformAccount.authenticatedLabel",
              { name: displayName }
            )

  const unread = useNamecardUnread()

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0"
            aria-label={triggerLabel}
          />
        }
      >
        {platform.status === "loading" ? (
          <LoaderCircleIcon
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />
        ) : platform.status === "error" ? (
          <CircleAlertIcon aria-hidden="true" />
        ) : platform.session ? (
          <span className="relative inline-flex">
            <Avatar size="default">
              {avatarSource ? (
                <AvatarImage
                  src={avatarSource}
                  alt={t("platformAccount.avatarAlt", { name: displayName })}
                  referrerPolicy="no-referrer"
                />
              ) : null}
              <AvatarFallback>
                {displayName.trim().slice(0, 1) ||
                  t("platformAccount.fallback")}
              </AvatarFallback>
            </Avatar>
            {unread > 0 ? (
              <span
                className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-destructive text-[10px] leading-none font-medium text-destructive-foreground"
                aria-label={`${unread} 条未读消息`}
              >
                {unread > 9 ? "9+" : unread}
              </span>
            ) : null}
          </span>
        ) : (
          <CircleUserRoundIcon aria-hidden="true" />
        )}
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="w-64">
        <PopoverTitle>{t("platformAccount.title")}</PopoverTitle>
        {platform.status === "anonymous" ? (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("platformAccount.anonymous")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <NavigationLink
                to="/account/login"
                className={buttonVariants({
                  variant: "default",
                  size: "sm",
                  className: "w-full",
                })}
              >
                <LogInIcon data-icon="inline-start" aria-hidden="true" />
                {t("platformAccount.login")}
              </NavigationLink>
              <NavigationLink
                to="/account/register"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "w-full",
                })}
              >
                <UserPlusIcon data-icon="inline-start" aria-hidden="true" />
                {t("platformAccount.register")}
              </NavigationLink>
            </div>
          </div>
        ) : platform.status === "loading" ? (
          <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
            {t("platformAccount.loading")}
          </p>
        ) : platform.status === "error" ? (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("platformAccount.error")}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => void platform.reload()}
            >
              <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
              {t("platformAccount.retry")}
            </Button>
          </div>
        ) : platform.session ? (
          <div className="mt-3 space-y-3">
            <NavigationLink
              to={`/user/${platform.session.profile.uid}`}
              className="flex min-w-0 items-center gap-3 rounded-md outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Avatar size="lg">
                {avatarSource ? (
                  <AvatarImage
                    src={avatarSource}
                    alt=""
                    referrerPolicy="no-referrer"
                  />
                ) : null}
                <AvatarFallback>
                  {displayName.trim().slice(0, 1) ||
                    t("platformAccount.fallback")}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{displayName}</p>
                {restricted ? (
                  <Badge
                    variant="secondary"
                    className="mt-1 bg-warning/25 text-warning-foreground"
                  >
                    {t("platformAccount.restricted")}
                  </Badge>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("platformAccount.authenticated")}
                  </p>
                )}
              </div>
            </NavigationLink>
            <NavigationLink
              to="/account/me"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "w-full",
              })}
            >
              <CircleUserRoundIcon
                data-icon="inline-start"
                aria-hidden="true"
              />
              {t("platformAccount.myCards")}
            </NavigationLink>
            <NavigationLink
              to="/account/me/namecards"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "w-full",
              })}
            >
              <CreditCardIcon data-icon="inline-start" aria-hidden="true" />
              {t("platformAccount.namecards")}
            </NavigationLink>
            <NavigationLink
              to="/account/me/collection"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "w-full",
              })}
            >
              <LibraryBigIcon data-icon="inline-start" aria-hidden="true" />
              {t("platformAccount.collection")}
            </NavigationLink>
            <NavigationLink
              to="/account/me/inbox"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "relative w-full",
              })}
            >
              <MailIcon data-icon="inline-start" aria-hidden="true" />
              {t("platformAccount.messages")}
              {unread > 0 ? (
                <span
                  className="absolute top-1/2 right-2.5 grid size-4 -translate-y-1/2 place-items-center rounded-full bg-destructive text-[10px] leading-none font-medium text-destructive-foreground"
                  aria-label={t("platformAccount.messagesUnread", {
                    count: unread,
                  })}
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </NavigationLink>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => void platform.logout()}
            >
              <LogOutIcon data-icon="inline-start" aria-hidden="true" />
              {t("platformAccount.logout")}
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
