"use client";
import { Text } from "@/components/ui/typeset";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChatPanel, ChatPanelGreeting } from "@/components/assistant-ui/elements/chat-panel";
import { useRef, useState } from "react";
import { AssistantLauncher } from "@/components/assistant/launcher";
import { PageSection } from "@/components/layout/page-section";
import { PageHeader } from "@/components/layout/headings";
import { ViewTab, ViewTabs } from "@/components/shared/view-switcher";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { useSession } from "@/lib/client-state";
import { emptyFilters } from "@/lib/storage/job-rules";
import type { JobTarget } from "@/lib/storage/browser-jobs";
import { useBoss } from "./use-boss";
import { BrowserHistory, ClearBrowserJobs, useBrowserJobs } from "./browser-jobs";
import { JobFinder } from "./job-finder";
import { BossPanel } from "./boss-panel";
import type { SelectedPosting } from "./boss-access";
import { PreparedList, useApplicationList } from "./application-list";
import { TemporaryRuns } from "./assistance";
import { useMaterials } from "./use-materials";
import { emptyJob, Preparation, requirements, type Assessment, type Job } from "./preparation";
import { ContactPanel, emptyContact, type Contact } from "./contact";
import { History, useOpportunities } from "./opportunities";
import {
  Direction,
  emptyOffer,
  emptyPractice,
  emptyPreferences,
  Offers,
  PracticePanel,
} from "./journey";

const stages = ["方向", "经历与岗位", "投递准备", "跟进", "面试", "录用比较"];
export function CareerWorkspace({ initialId }: { initialId: string }) {
  const session = useSession();
  const [epoch, setEpoch] = useState(0);
  const owner = session?.user.id;
  return (
    <Journey
      key={(owner ?? "guest") + epoch}
      owner={owner}
      reset={() => setEpoch((n) => n + 1)}
      initialId={epoch ? "" : initialId}
    />
  );
}

function Journey({
  owner,
  initialId,
  reset,
}: {
  owner?: string;
  initialId: string;
  reset: () => void;
}) {
  const [stage, setStage] = useState(stages[1]);
  const tabs = useRef<HTMLDivElement>(null);
  const [clear, setClear] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const [job, setJob] = useState(emptyJob);
  const [filters, setFilters] = useState(emptyFilters);
  const list = useApplicationList();
  const [fromBoss, setFromBoss] = useState(false);
  const [target, setTarget] = useState<JobTarget>();
  const [listing, setListing] = useState<SelectedPosting>();
  const [index, setIndex] = useState(0);
  const [assessments, setAssessments] = useState<Record<number, Assessment>>({});
  const [contact, setContact] = useState<{ scope: string; value: Contact }>();
  const [preferences, setPreferences] = useState(emptyPreferences);
  const [practice, setPractice] = useState(emptyPractice);
  const [offers, setOffers] = useState([emptyOffer, emptyOffer]);
  const m = useMaterials(owner, initialId, enabled);
  const store = useOpportunities(owner, enabled);
  const client = useBoss(owner ?? "");
  const browser = useBrowserJobs(list, m, store, client);
  const agentOwner = enabled ? owner : undefined;
  const need = requirements(job.jd)[index] ?? "";
  const scope = JSON.stringify([
    job,
    target,
    index,
    m.document?.resume_id,
    m.document?.version,
    m.target,
    m.fact,
    m.allowed,
    m.containsPrivate,
    m.conflict,
    m.publicationRevision,
  ]);
  const valid = Object.fromEntries(
    Object.entries(assessments).filter(
      ([, value]) =>
        value.document === m.document?.resume_id &&
        !m.isPrivate(value.quote) &&
        (!value.quote ||
          m.segments.some(
            (row) =>
              row.target === value.target &&
              row.text === value.quote &&
              (!(row.target === m.target) || m.allowed)
          ))
    )
  );
  const selected = valid[index];
  const canCite =
    m.allowed &&
    selected?.status === "direct" &&
    selected.quote === m.fact &&
    selected.target === m.target;
  const draft =
    contact?.scope === scope
      ? contact.value
      : {
          ...emptyContact,
          channel: fromBoss ? "BOSS 直聘" : "",
          recipient: listing?.recipient ?? "",
          ask: !canCite,
        };
  const dirty =
    Object.values(job).some(Boolean) ||
    !!contact ||
    m.edit !== m.fact ||
    !!m.action ||
    !!m.teamResult ||
    !!m.comparison;
  function changeJob(next: Job) {
    setListing(undefined);
    setTarget(undefined);
    m.clearSuggestion();
    setJob(next);
    setIndex(0);
    setAssessments({});
    setContact(undefined);
  }
  function selectJob(item: Job, identity?: SelectedPosting, local?: JobTarget) {
    changeJob(item);
    setListing(identity);
    setTarget(identity ? { ref: identity.ref, source: "channel" } : local);
    setFromBoss(true);
    m.choose("");
    chooseStage(stages[1]);
  }
  function nextJob() {
    setFromBoss(false);
    changeJob(emptyJob);
    m.choose("");
    void m.open("");
    setPractice(emptyPractice);
    setStage(stages[1]);
  }
  function chooseStage(next: string) {
    setPaused(false);
    setStage(next);
  }
  return (
    <PageSection data-nosnippet className="mx-auto w-full max-w-5xl">
      <PageHeader title="求职准备">
        <div className="flex flex-wrap items-center gap-3">
          {owner && (
            <Label>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
              显示辅助
            </Label>
          )}
          <Button className="mobile-control" variant="ghost" onClick={() => setClear(true)}>
            清空本页
          </Button>
        </div>
      </PageHeader>
      <Text muted size="sm">
        {owner ? "每次调用模型前都需核对选段并确认。" : "可以直接手动准备，登录后可选用辅助。"}
        未保存内容在离开或刷新后清空。
      </Text>
      <Tabs value={stage} onValueChange={chooseStage} className="min-w-0 gap-6">
        <ViewTabs
          ref={tabs}
          aria-label="求职阶段"
          className="grid grid-cols-3 group-data-horizontal/tabs:h-auto sm:flex"
        >
          {stages.map((name) => (
            <ViewTab key={name} value={name} disabled={m.busy || store.busy}>
              {name}
            </ViewTab>
          ))}
        </ViewTabs>
        <JobFinder
          active={!paused && (stage === stages[0] || stage === stages[1])}
          busy={m.busy || store.busy}
          direction={stage === stages[0]}
          dirty={dirty}
          filters={filters}
          onFilters={setFilters}
          onChoose={(item, local) => selectJob(item, undefined, local)}
          browser={browser}
        />
        <ClearBrowserJobs browser={browser} />
        {owner && (
          <BossPanel
            client={client}
            browser={browser}
            stage={paused ? -1 : stages.indexOf(stage)}
            list={list}
            m={m}
            filters={filters}
            onFilters={setFilters}
            onChoose={selectJob}
            dirty={dirty}
          />
        )}
        {paused ? (
          <div className="grid justify-items-start gap-3">
            <Text size="sm">
              本次暂缓未发送申请，已有稿件保持不变。已授权的后台任务需在渠道处单独暂停。
            </Text>
            <Button variant="outline" onClick={() => setPaused(false)}>
              继续准备
            </Button>
          </div>
        ) : (
          <>
            <TabsContent className="grid min-w-0 gap-5" value={stages[0]}>
              <Direction
                owner={agentOwner}
                value={preferences}
                onChange={setPreferences}
                next={() => chooseStage(stages[1])}
                pause={() => setPaused(true)}
              />
            </TabsContent>
            <TabsContent className="grid min-w-0 gap-6" value={stages[1]}>
              <Preparation
                m={m}
                job={job}
                setJob={changeJob}
                selected={index}
                setSelected={(next) => {
                  if (next !== index) m.clearSuggestion();
                  setIndex(next);
                }}
                assessments={valid}
                assess={(value) => setAssessments({ ...valid, [index]: value })}
                next={() => chooseStage(stages[2])}
                skip={() => setPaused(true)}
              />
            </TabsContent>
            <TabsContent className="grid min-w-0 gap-5" value={stages[2]}>
              <PreparedList list={list} m={m} store={store} />
              <ContactPanel
                list={list}
                bossTarget={target}
                listingId={listing?.id}
                listingVersion={listing?.version}
                m={m}
                value={draft}
                key={scope}
                onChange={(patch) =>
                  setContact((previous) => ({
                    scope,
                    value: { ...(previous?.scope === scope ? previous.value : draft), ...patch },
                  }))
                }
                job={job}
                need={need}
                store={store}
                back={() => chooseStage(stages[1])}
                onSaved={() => chooseStage(stages[3])}
              />
            </TabsContent>
            <TabsContent className="grid min-w-0 gap-5" value={stages[3]}>
              <PreparedList list={list} m={m} store={store} />
              <BrowserHistory browser={browser} />
              <History store={store} nextJob={nextJob} />
            </TabsContent>
            <TabsContent className="grid min-w-0 gap-5" value={stages[4]}>
              <PracticePanel m={m} value={practice} onChange={setPractice} />
            </TabsContent>
            <TabsContent className="grid min-w-0 gap-5" value={stages[5]}>
              <Offers
                store={store}
                offers={offers}
                onChange={setOffers}
                limit={preferences.limit}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
      {owner && <TemporaryRuns owner={owner} />}
      {enabled && (
        <AssistantLauncher>
          {(minimize) => (
            <ChatPanel>
              <ChatPanelGreeting title={paused ? "继续求职准备？" : "想先准备哪一步？"}>
                <ToggleGroup
                  type="single"
                  aria-label="求职阶段"
                  value={paused ? "" : stage}
                  className="grid w-full grid-cols-2"
                  disabled={m.busy || store.busy}
                  onValueChange={(value) => {
                    const target = value || stage;
                    minimize();
                    chooseStage(target);
                    const tab =
                      tabs.current?.querySelectorAll<HTMLElement>('[role="tab"]')[
                        stages.indexOf(target)
                      ];
                    tab?.focus({ preventScroll: true });
                    tab?.scrollIntoView({ block: "center" });
                  }}
                >
                  {stages.map((name) => (
                    <ToggleGroupItem
                      key={name}
                      value={name}
                      className="min-h-11"
                      aria-label={"转到" + name}
                    >
                      {name}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </ChatPanelGreeting>
            </ChatPanel>
          )}
        </AssistantLauncher>
      )}
      {clear && (
        <ConfirmDialog
          title="清空本页临时资料？"
          description="本页的岗位、筛选条件、投递清单、练习和临时记录会被清空。已保存的简历、机会和渠道任务不受影响。请单独暂停或撤销后台授权。"
          confirmLabel="清空本页"
          destructive
          onConfirm={reset}
          onDismiss={() => setClear(false)}
        />
      )}
    </PageSection>
  );
}
