import {
  ArrowUpRightIcon,
  Building2Icon,
  ImagesIcon,
  MenuIcon,
  RefreshCwIcon,
  Settings2Icon,
  UserRoundIcon,
} from "lucide-react"
import { useLocation } from "react-router"

import { ConfirmActionDialog } from "~/components/shared/confirm-action-dialog"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Field, FieldLabel } from "~/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import {
  AdminFilterToolbar,
  AdminPageHeader,
} from "~/components/admin/admin-ui"
import { StoryCategoryEditorDialog } from "~/pages/admin/stories/components/story-category-editor-dialog"
import { StoryEditorDialog } from "~/pages/admin/stories/components/story-editor-dialog"
import {
  StoryOutline,
  StoryOutlineControls,
} from "~/pages/admin/stories/components/story-outline"
import { StoryOrderDialog } from "~/pages/admin/stories/components/story-order-dialog"
import { StorySourceCatalogDialog } from "~/pages/admin/stories/components/story-source-catalog-dialog"
import { WikiHierarchyExplorer } from "~/pages/admin/stories/components/wiki-hierarchy-explorer"
import { useWikiWorkbenchState } from "./wiki-workbench-hooks"
import { errorMessage } from "./wiki-workbench-model"
import {
  AgencySelectLabel,
  IdolSummary,
  StoryOutlineSkeleton,
  WorkbenchSkeleton,
} from "./wiki-workbench-sections"
import { NavigationLink } from "~/components/navigation/navigation-link"
import { StoryCharacterSelector } from "./story-character-selector"

export function WikiWorkbench() {
  const location = useLocation()
  const {
    catalog,
    catalogLoading,
    catalogError,
    sourceCatalog,
    sourceCatalogLoading,
    sourceCatalogError,
    selectedAgency,
    selectedIdol,
    stories,
    storiesError,
    storiesLoading,
    coverAssets,
    expandedCategoryIds,
    storyQuery,
    mobileExplorerOpen,
    setMobileExplorerOpen,
    storyEditor,
    setStoryEditor,
    categoryEditor,
    setCategoryEditor,
    orderEditor,
    setOrderEditor,
    sourceCatalogOpen,
    setSourceCatalogOpen,
    chooseAgency,
    chooseIdol,
    reloadStories,
    refreshAll,
    openCreateStory,
    setStoryQuery,
    setCategoryOpen,
    storyUrl,
    deleteConfirm,
    refreshSourceCatalog,
    refreshCatalog,
    setSelection,
  } = useWikiWorkbenchState()

  const explorer = selectedAgency ? (
    <WikiHierarchyExplorer
      agency={selectedAgency}
      selectedIdolId={selectedIdol?.id ?? null}
      onSelectIdol={chooseIdol}
    />
  ) : null

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminPageHeader
        eyebrow="WIKI WORKBENCH"
        title="Wiki 内容工作台"
        description="角色剧情关联角色档案，共用名称和图片保持同步；剧情卡片、媒体、分类和来源在此维护。"
        actions={
          <>
            <StoryCharacterSelector
              onSelected={async (target) => {
                await refreshCatalog()
                setSelection(target.projectId, target.entryId)
                setMobileExplorerOpen(false)
                reloadStories()
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={sourceCatalogLoading || Boolean(sourceCatalogError)}
              onClick={() => setSourceCatalogOpen(true)}
            >
              <Settings2Icon data-icon="inline-start" />
              类型与来源
            </Button>
            <NavigationLink
              to={`/admin/stories/assets?agencyId=${selectedAgency?.id ?? ""}`}
              className={buttonVariants({ variant: "outline" })}
            >
              <ImagesIcon data-icon="inline-start" />
              企划素材库
            </NavigationLink>
            <Button
              variant="outline"
              render={
                <NavigationLink
                  href={storyUrl}
                  target="_blank"
                  rel="noreferrer"
                />
              }
              nativeButton={false}
            >
              <ArrowUpRightIcon data-icon="inline-start" />
              打开公开页
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={catalogLoading || storiesLoading}
              onClick={() => void refreshAll()}
            >
              <RefreshCwIcon data-icon="inline-start" />
              刷新
            </Button>
          </>
        }
      />

      {catalogError ? (
        <Alert>
          <AlertTitle>Wiki 目录加载失败</AlertTitle>
          <AlertDescription>{errorMessage(catalogError)}</AlertDescription>
        </Alert>
      ) : null}

      <AdminFilterToolbar>
        <div className="flex flex-wrap items-end gap-2">
          {catalog.agencies.length ? (
            <Field className="min-w-0 flex-1 sm:max-w-sm">
              <FieldLabel htmlFor="wiki-workbench-agency">当前企划</FieldLabel>
              <Select
                items={catalog.agencies.map((agency) => ({
                  label: agency.name,
                  value: String(agency.id),
                }))}
                value={selectedAgency ? String(selectedAgency.id) : ""}
                onValueChange={(value) => chooseAgency(String(value))}
              >
                <SelectTrigger id="wiki-workbench-agency" className="w-full">
                  <SelectValue>
                    {() =>
                      selectedAgency ? (
                        <AgencySelectLabel agency={selectedAgency} />
                      ) : (
                        "选择企划"
                      )
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {catalog.agencies.map((agency) => (
                      <SelectItem
                        key={agency.id}
                        value={String(agency.id)}
                        className="h-9"
                      >
                        <AgencySelectLabel agency={agency} />
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          ) : (
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">企划目录</p>
              <p className="text-xs text-muted-foreground">
                请先建立企划，人物剧情可直接从角色档案选择。
              </p>
            </div>
          )}
          <NavigationLink
            to={`/admin/idols/entries?${new URLSearchParams({
              ...(selectedAgency
                ? { agencyId: String(selectedAgency.id) }
                : {}),
              ...(selectedIdol ? { idolId: String(selectedIdol.id) } : {}),
              returnTo: `/admin/stories${location.search}`,
            })}`}
            className={buttonVariants({ variant: "outline" })}
          >
            Wiki 条目管理
          </NavigationLink>
          {selectedAgency ? (
            <Button
              type="button"
              variant="outline"
              className="lg:hidden"
              onClick={() => setMobileExplorerOpen(true)}
            >
              <MenuIcon data-icon="inline-start" />
              选择内容页
            </Button>
          ) : null}
        </div>
        {selectedIdol && stories && !storiesLoading && !storiesError ? (
          <div className="mt-3 border-t pt-3">
            <StoryOutlineControls
              query={storyQuery}
              onQueryChange={setStoryQuery}
              onCreateCategory={() => setCategoryEditor({ category: null })}
              onReorderCategories={
                stories.categories.length > 1
                  ? () => setOrderEditor({ category: null })
                  : undefined
              }
              onCreate={openCreateStory}
            />
          </div>
        ) : null}
      </AdminFilterToolbar>

      {catalogLoading && !catalog.agencies.length ? (
        <WorkbenchSkeleton />
      ) : !selectedAgency ? (
        <Empty className="min-h-80 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Building2Icon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>还没有 Wiki 企划</EmptyTitle>
            <EmptyDescription>
              建立企划后，可选择角色档案或维护剧情专题。
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <NavigationLink
              to="/admin/idols/agencies"
              className={buttonVariants({ variant: "outline" })}
            >
              前往企划管理
            </NavigationLink>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="min-h-128 overflow-hidden rounded-lg border lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
          <aside className="hidden min-w-0 border-r bg-muted/20 lg:block">
            {explorer}
          </aside>

          <div className="min-w-0">
            {selectedIdol ? (
              <>
                <IdolSummary agency={selectedAgency} idol={selectedIdol} />

                {storiesError ? (
                  <div className="p-4">
                    <Alert>
                      <AlertTitle>剧情数据加载失败</AlertTitle>
                      <AlertDescription>
                        {errorMessage(storiesError)}
                      </AlertDescription>
                    </Alert>
                  </div>
                ) : storiesLoading || !stories ? (
                  <StoryOutlineSkeleton />
                ) : (
                  <StoryOutline
                    stories={stories}
                    query={storyQuery}
                    showControls={false}
                    expandedCategoryIds={expandedCategoryIds}
                    onCategoryOpenChange={setCategoryOpen}
                    onCreateCategory={() =>
                      setCategoryEditor({ category: null })
                    }
                    onCreate={openCreateStory}
                    onReorderCards={(category) => setOrderEditor({ category })}
                    onEditCategory={(category) =>
                      setCategoryEditor({ category })
                    }
                    onEditCard={(card) => {
                      setStoryEditor({
                        story: card,
                        defaults: {},
                        mode: "edit-card",
                      })
                    }}
                    onEdit={(story) =>
                      setStoryEditor({
                        story,
                        defaults: {},
                        mode: "edit-source",
                      })
                    }
                    onDeleteSource={(story, sourceCount) =>
                      deleteConfirm.requestAction({
                        kind: "source",
                        storyId: story.id,
                        videoTitle: story.videoTitle,
                        cardName: story.cardName,
                        sourceCount,
                        mediaRevision: story.mediaRevision,
                      })
                    }
                    onDeleteCard={(card) =>
                      deleteConfirm.requestAction({
                        kind: "card",
                        category: card.category,
                        cardName: card.name,
                        linkCount: card.stories.length,
                        revision: card.mediaRevision,
                      })
                    }
                    onDeleteCategory={(category, linkCount) =>
                      deleteConfirm.requestAction({
                        kind: "category",
                        category: category.name,
                        linkCount,
                        revision: category.revision ?? 0,
                      })
                    }
                  />
                )}
              </>
            ) : (
              <Empty className="min-h-128 border-0">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <UserRoundIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>这个企划还没有内容页</EmptyTitle>
                  <EmptyDescription>
                    可直接从角色档案选择人物，或在 Wiki 条目管理建立剧情专题。
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <NavigationLink
                    to={`/admin/idols/entries?agencyId=${selectedAgency.id}`}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    前往条目管理
                  </NavigationLink>
                </EmptyContent>
              </Empty>
            )}
          </div>
        </div>
      )}

      <Sheet open={mobileExplorerOpen} onOpenChange={setMobileExplorerOpen}>
        <SheetContent side="left" className="w-[min(22rem,calc(100vw-1rem))]">
          <SheetHeader className="border-b">
            <SheetTitle>选择内容页</SheetTitle>
            <SheetDescription>
              同一内容页可归入多个栏目，选择状态会自动同步。
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">{explorer}</div>
        </SheetContent>
      </Sheet>

      {selectedAgency && selectedIdol && storyEditor ? (
        <StoryEditorDialog
          key={[
            storyEditor.story && "id" in storyEditor.story
              ? storyEditor.story.id
              : "no-story",
            storyEditor.story?.cardId ?? "new",
            storyEditor.mode,
            storyEditor.defaults.category ?? "",
            storyEditor.defaults.cardName ?? "",
          ].join("-")}
          open
          story={storyEditor.story}
          agency={selectedAgency.name}
          idol={selectedIdol.name}
          categories={stories?.categories ?? []}
          contentTypes={stories?.contentTypes ?? []}
          sourcePlatforms={stories?.sourcePlatforms ?? []}
          coverAssets={coverAssets}
          defaultCategory=""
          defaults={storyEditor.defaults}
          mode={storyEditor.mode}
          onOpenChange={(open) => {
            if (!open) setStoryEditor(null)
          }}
          onSaved={reloadStories}
        />
      ) : null}

      {sourceCatalogOpen ? (
        <StorySourceCatalogDialog
          open={sourceCatalogOpen}
          contentTypes={sourceCatalog.contentTypes}
          sourcePlatforms={sourceCatalog.sourcePlatforms}
          onOpenChange={setSourceCatalogOpen}
          onSaved={() => {
            reloadStories()
            void refreshSourceCatalog().catch(() => undefined)
          }}
        />
      ) : null}

      {selectedAgency && selectedIdol && categoryEditor ? (
        <StoryCategoryEditorDialog
          key={categoryEditor.category?.id ?? "new"}
          open
          agencyId={selectedAgency.id}
          idolId={selectedIdol.id}
          agencyName={selectedAgency.name}
          idolName={selectedIdol.name}
          category={categoryEditor.category}
          onOpenChange={(open) => {
            if (!open) setCategoryEditor(null)
          }}
          onSaved={reloadStories}
        />
      ) : null}

      {stories && orderEditor ? (
        <StoryOrderDialog
          key={`${stories.agency.id}-${stories.idol.id}-${orderEditor.category?.id ?? "categories"}`}
          stories={stories}
          category={orderEditor.category}
          onOpenChange={(open) => {
            if (!open) setOrderEditor(null)
          }}
          onSaved={reloadStories}
        />
      ) : null}

      <ConfirmActionDialog
        open={deleteConfirm.open}
        onOpenChange={deleteConfirm.onOpenChange}
        title={deleteConfirm.title}
        description={deleteConfirm.description}
        submitting={deleteConfirm.submitting}
        onConfirm={() => void deleteConfirm.confirmAction()}
      />
    </div>
  )
}
