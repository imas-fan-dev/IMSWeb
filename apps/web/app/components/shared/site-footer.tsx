import { useTranslation } from "react-i18next"

import { NavigationLink } from "~/components/navigation/navigation-link"

export function SiteFooter() {
  const { t } = useTranslation()

  return (
    <footer className="border-t bg-muted/35">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-8 text-sm text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p className="font-medium text-foreground">{t("brand.name")}</p>
          <p className="mt-1">{t("footer.maintainedBy")}</p>
        </div>
        <nav
          className="flex flex-wrap items-center gap-x-5 gap-y-3"
          aria-label={t("footer.navigationLabel")}
        >
          <NavigationLink
            to="/games/idol-match"
            availability="web"
            className="hover:text-foreground"
          >
            {t("footer.idolMatch")}
          </NavigationLink>
          <NavigationLink to="/about" className="hover:text-foreground">
            {t("footer.about")}
          </NavigationLink>
          <NavigationLink to="/admin/login" className="hover:text-foreground">
            {t("footer.admin")}
          </NavigationLink>
          <NavigationLink to="/policy" className="hover:text-foreground">
            {t("footer.policy")}
          </NavigationLink>
        </nav>
      </div>
    </footer>
  )
}
