import { Text } from "@/components/ui/typeset";
import Link from "next/link";
import { ArrowRight, ChevronRight, Files, FileText, Plus } from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
import { DraftStatus } from "@/components/shared/draft-controls";
import { EmptyState, LoadingState } from "@/components/shared/feedback";
import { ReloadAction } from "@/components/shared/notifications";
import { Timestamp } from "@/components/shared/timestamp";
import { useResumeList } from "@/components/templates/use-resume-list";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemGroup,
  ItemMedia,
} from "@/components/ui/item";
import { getTemplatePreset } from "@/lib/templates/presets";

export function RecentResumes({ owner }: { owner: string }) {
  const { drafts, loading, listError, reloadList, storageIssue } = useResumeList(owner);
  return (
    <section aria-labelledby="recent-resumes" className="grid min-w-0 gap-4">
      <div className="flex items-center justify-between">
        <SectionHeading id="recent-resumes">最近更新的简历</SectionHeading>
        <Button asChild variant="ghost" size="sm" className="mobile-control">
          <Link href="/resumes">
            查看全部
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>
      {listError && <ReloadAction subject="云端简历" onRetry={reloadList} />}
      {loading ? (
        <LoadingState label="正在读取简历" />
      ) : drafts.length ? (
        <ItemGroup>
          {drafts.slice(0, 3).map((draft) => (
            <div role="listitem" key={draft.id}>
              <Item asChild className="flex-nowrap">
                <Link href={`/resume/${draft.remote_id ?? draft.id}`}>
                  <ItemMedia variant="icon">
                    <FileText />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="max-w-full">
                      <Text as="span" className="truncate">
                        {draft.title || "未命名简历"}
                      </Text>
                    </ItemTitle>
                    <ItemDescription className="flex flex-wrap gap-x-3 text-xs">
                      <Text as="span">{getTemplatePreset(draft.template_id).name}</Text>
                      <Timestamp value={draft.updated_at} />
                    </ItemDescription>
                  </ItemContent>
                  <DraftStatus draft={draft} />
                  <ChevronRight
                    aria-hidden
                    className="text-muted-foreground hidden size-4 sm:block"
                  />
                </Link>
              </Item>
            </div>
          ))}
        </ItemGroup>
      ) : (
        !listError && (
          <EmptyState icon={Files} title={storageIssue ? "简历未能全部加载" : "还没有简历"}>
            <Button asChild>
              <Link href="/resumes#create-resume">
                <Plus data-icon="inline-start" />
                新建简历
              </Link>
            </Button>
          </EmptyState>
        )
      )}
    </section>
  );
}
