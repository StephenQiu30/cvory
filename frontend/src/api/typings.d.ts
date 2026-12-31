declare namespace API {
  type AdminEvent = {
    actor: string;
    target: string;
    action: "promote" | "demote" | "disable" | "enable" | "revoke" | "link";
    created_at: string;
  };

  type AdminOverview = {
    users: number;
    admins: number;
    disabled: number;
    resumes: number;
    shared: number;
    exports: number;
    failures: number;
    templates: TemplateCount[];
    recent: PlatformLog[];
  };

  type AdminResume = {
    id: string;
    owner: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    version: number;
    state: "private" | "shared" | "deleted";
    created_at: string;
    updated_at: string;
  };

  type AdminResumePage = {
    resumes: AdminResume[];
    total: number;
  };

  type AdminResumeQuery = {
    search: string;
    page: number;
    filter: "all" | "private" | "shared" | "deleted" | "active";
    /** Template Id */
    template_id?:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
  };

  type AgentActiveRun = {
    run_id: string;
    capability:
      | "direction"
      | "evidence"
      | "match"
      | "rewrite"
      | "greeting"
      | "followup"
      | "interview"
      | "offer"
      | "navigate"
      | "tailor";
    expires_at: string;
    resume_id?: string;
    expected_version?: number;
    target?: string;
  };

  type AgentCandidate = {
    assessment?: "direct" | "related" | "unknown" | "conflict";
    action?:
      | "basics"
      | "work"
      | "projects"
      | "education"
      | "skills"
      | "summary"
      | "campus"
      | "awards"
      | "research"
      | "portfolio"
      | "body"
      | "next"
      | "preview"
      | "edit"
      | "style"
      | "font_larger"
      | "font_smaller"
      | "lines_closer"
      | "lines_wider"
      | "trial"
      | "fit"
      | "proof"
      | "rewrite"
      | "interview"
      | "clarify";
    summary: string;
    suggestion: string;
    question: string;
    greeting?: string;
    interview_question?: string;
  };

  type AgentConsent = {
    consent_id: string;
    expires_at: string;
    input: AgentInput;
    policy: AgentPolicy;
  };

  type AgentInput = {
    /** 预览时从服务端允许的模型中选择，确认时保持原值 */
    model?: string;
    /** 选段内起点，按 UTF-16 代码单元计数 */
    range_start?: number;
    /** 选段内终点，不含该位置 */
    range_end?: number;
    capability:
      | "direction"
      | "evidence"
      | "match"
      | "rewrite"
      | "greeting"
      | "followup"
      | "interview"
      | "offer"
      | "navigate"
      | "tailor";
    source: string;
    context: string;
    resume_id?: string;
    expected_version?: number;
    target?: string;
    /** 仅岗位共写，用户另行核实的本人事实。不得使用岗位要求、团队业绩或练习回答代替。 */
    supplement?: string;
  };

  type AgentPolicy = {
    /** 可选模型，省略时仅允许当前模型 */
    models?: string[];
    revision: string;
    recipient: string;
    model: string;
    max_cost_micros: number;
    retention_seconds: number;
    max_input_bytes: number;
    /** 当前端点允许免费本地岗位共写，限一次只读工具和两轮模型请求。 */
    local_writing: boolean;
  };

  type AgentRun = {
    run_id: string;
    status: "queued" | "running" | "succeeded" | "failed" | "cancelled" | "execution_unknown";
    last_seq: number;
    expires_at: string;
    error_code?: string;
    candidate?: AgentCandidate;
  };

  type AgentRunList = {
    items: AgentActiveRun[];
  };

  type AgentSubmit = {
    consent_id: string;
    confirmed: true;
    input: AgentInput;
  };

  type AuthProviders = {
    github: boolean;
    google: boolean;
  };

  type AuthTokensResponse = {
    /** Access Token */
    access_token: string;
    /** Refresh Token */
    refresh_token: string;
    /** Expires In Seconds */
    expires_in_seconds: number;
    user: AuthUserResponse;
  };

  type AuthUserResponse = {
    /** Id */
    id: string;
    /** Email */
    email: string;
    role: "user" | "admin";
    provider: "github" | "google" | "password";
    /** 账号头像地址 */
    avatar_url?: string;
    /** 账号显示名称，留空恢复默认名称 */
    display_name?: string;
  };

  type AvatarUploadRequest = {
    /** File PNG / JPEG / WebP 头像文件，最大 5MB */
    file: File;
  };

  type AvatarUploadResponse = {
    /** Key */
    key: string;
    /** Url */
    url: string;
    /** Content Type */
    content_type: string;
    /** Size Bytes */
    size_bytes: number;
  };

  type BasicsSection = {
    /** Visible Optional Fields */
    visible_optional_fields?:
      | (
          | "gender"
          | "age"
          | "github"
          | "wechat"
          | "degree"
          | "website"
          | "location"
          | "expected_salary"
          | "work_years"
        )[]
      | null;
    /** Full Name */
    full_name?: string;
    /** Phone */
    phone?: string;
    /** Email */
    email?: string;
    /** Avatar Url */
    avatar_url?: string;
    /** Avatar Alignment */
    avatar_alignment?: "template" | "left" | "right" | "hidden";
    /** Gender */
    gender?: string;
    /** Age */
    age?: string;
    /** Location */
    location?: string;
    /** Wechat */
    wechat?: string;
    /** Github */
    github?: string;
    /** Website */
    website?: string;
    /** Degree */
    degree?: string;
    /** Work Years */
    work_years?: string;
    /** Expected Salary */
    expected_salary?: string;
    /** Job Status */
    job_status?: string;
    /** Target Role */
    target_role?: string;
    /** Expected City */
    expected_city?: string;
    /** Custom Fields */
    custom_fields?: CustomFieldItem[];
  };

  type BossAttempt = {
    id: string;
    batch_id: string;
    request_id: string;
    background: boolean;
    starts_at: string;
    ends_at: string;
    state: "queued" | "checking" | "started" | "unknown" | "confirmed" | "skipped" | "conflict";
    reason: string;
    review: BossReview;
    events: BossReceipt[];
    started_at?: string;
    max_count: number;
    max_fen: number;
    used_count: number;
    reserved_fen: number;
  };

  type BossBinding = {
    account_id: string;
    subject: string;
    label: string;
    capabilities: ("read" | "open" | "request" | "send" | "verify" | "schedule" | "batch")[];
    expires_at: string;
    policy_version: string;
  };

  type BossCandidate = {
    id: string;
    version: number;
    posting: BossPosting;
    observed_at: string;
    changed_at: string;
    group: "priority" | "check" | "excluded";
    reasons: string[];
    score: number;
    /** 最近一次完整同步中是否实际看到了这一版本。缺失并不代表已下架。 */
    current: boolean;
  };

  type BossConfirmation = {
    selection: BossSelection;
    digest: string;
    consent: true;
  };

  type BossControl = {
    grant_id: string;
    revision: number;
    operation: "pause" | "resume" | "revoke" | "stop_schedule" | "erase" | "cancel";
    consent: true;
    /** 仅取消本人尚未开始的批次项时提供。 */
    attempt_id?: string;
  };

  type BossEvent = {
    event_id: string;
    attempt_id: string;
    account_id: string;
    external_id: string;
    recipient_id: string;
    action: "open" | "request" | "send";
    attachment_id: string;
    attachment_version: string;
    kind: "opened" | "requested" | "accepted" | "sent" | "read" | "replied" | "declined" | "failed";
    occurred_at: string;
    source_version: string;
  };

  type BossFilters = {
    roles: string;
    skills: string;
    cities: string;
    minimum: string;
    exclude: string;
    blocked: string;
    prefer: string;
    years?: string;
    degree?: string;
    qualification_mode?: string;
    target_salary?: string;
    industries?: string;
    sizes?: string;
    financing?: string;
    active_days?: string;
    skip_contacted?: string;
  };

  type BossGrant = {
    policy: string;
    capabilities: ("read" | "open" | "request" | "send" | "verify" | "schedule" | "batch")[];
    expires_at: string;
    retention_days: number;
    consent: true;
  };

  type BossInspection = {
    account_id: string;
    posting: BossPosting;
    action: "open" | "request" | "send";
    permitted: boolean;
    greeting: "custom" | "platform" | "none";
    automatic_delivery: boolean;
    can_receive: boolean;
    history_clear: boolean;
    fee_fen: number;
    attachment_id: string;
    attachment_version: string;
    attachment_name: string;
    snapshot_digest: string;
    expires_at: string;
  };

  type BossOffer = {
    label: string;
    capabilities: ("read" | "open" | "request" | "send" | "verify" | "schedule" | "batch")[];
    expires_at: string;
    policy: string;
  };

  type BossPage = {
    account_id: string;
    items: BossPosting[];
    cursor: string;
  };

  type BossPosting = {
    external_id: string;
    source_version: string;
    recipient_id: string;
    recipient: string;
    company: string;
    team: string;
    role: string;
    city: string;
    salary: string;
    jd: string;
    active: boolean;
    experience?: string;
    education?: string;
    industry?: string;
    size?: string;
    funding?: string;
    activity?: string;
    contact_status?: string;
  };

  type BossQuery = {
    attempt_id: string;
  };

  type BossReceipt = {
    kind: "opened" | "requested" | "accepted" | "sent" | "read" | "replied" | "declined" | "failed";
    occurred_at: string;
  };

  type BossResult = {
    account_id: string;
    attempt_id: string;
    events: BossEvent[];
  };

  type BossReview = {
    selection: BossSelection;
    posting: BossPosting;
    greeting: "custom" | "platform" | "none";
    attachment_id: string;
    attachment_version: string;
    attachment_name: string;
    automatic_delivery: boolean;
    fee_fen: number;
    expires_at: string;
    digest: string;
  };

  type BossSchedule = {
    grant_id: string;
    revision: number;
    filters: BossFilters;
    daily_time: string;
    zone: string;
    /** 用户确认的下一次筛选时刻，已过期或与服务端计算不符时需重新确认 */
    first_run?: string;
    until: string;
    consent: true;
  };

  type BossSelection = {
    grant_id: string;
    revision: number;
    posting_id: string;
    posting_version: number;
    action: "open" | "request" | "send";
    message: string;
    resume_id: string;
    expected_version: number;
  };

  type BossSession = {
    /** 按授权时的环境标记历史记录，切换渠道配置不能改变证据来源。 */
    simulated: boolean;
    grant_id: string;
    revision: number;
    label: string;
    capabilities: ("read" | "open" | "request" | "send" | "verify" | "schedule" | "batch")[];
    expires_at: string;
    policy: string;
    paused: boolean;
    revoked: boolean;
    retention_end: string;
    last_sync?: string;
    last_error: boolean;
    filters?: BossFilters;
    daily_time?: string;
    zone?: string;
    schedule_end?: string;
    next_run?: string;
    last_run?: string;
    last_result?: BossSyncCounts;
    expired: boolean;
  };

  type BossStatus = {
    mode: "off" | "sandbox" | "authorized";
    reason: string;
    retention_days: number;
    background_available: boolean;
    session?: BossSession;
    candidates: BossCandidate[];
    attempts: BossAttempt[];
  };

  type BossSubmit = {
    request_id: string;
    items: BossConfirmation[];
    background: boolean;
    starts_at?: string;
    ends_at: string;
    max_count: number;
    max_fen: number;
    consent: true;
  };

  type BossSync = {
    grant_id: string;
    revision: number;
    filters: BossFilters;
    consent: true;
  };

  type BossSyncCounts = {
    added: number;
    updated: number;
    removed: number;
    unchanged: number;
  };

  type CareerAgreement = {
    due: string;
    next_action: string;
    responsible: string;
    changed_at: string;
  };

  type CareerCopy = {
    resume_id: string;
    expected_version: number;
    title: string;
  };

  type CareerCreate = {
    record_id: string;
    retain: true;
    retention_days: number;
    packet: CareerPacket;
    status: "prepared" | "reported" | "pending";
    next_action: string;
    responsible: string;
    due: string;
    paused: boolean;
    /** 本人补记的动作，与渠道结果分开。 */
    manual_action?: "none" | "contacted" | "submitted" | "uncertain";
    /** 本人确认的发生时间。未知时省略，不从建档时间推算。 */
    acted_at?: string;
  };

  type CareerDocument = {
    resume_id: string;
    title: string;
    version: number;
    is_copy: boolean;
    segments: CareerSegment[];
  };

  type careerDocumentParams = {
    resume_id: string;
  };

  type CareerEdit = {
    expected_version: number;
    target: string;
    original: string;
    replacement: string;
  };

  type CareerPacket = {
    /** 本人记录的岗位编号和来源，仅供对照与防重，不构成回执或执行授权 */
    boss_target?: { ref: string; source: "manual" | "browser" | "channel" };
    company: string;
    team: string;
    role: string;
    channel: string;
    recipient: string;
    jd: string;
    message: string;
    excerpt: string;
    resume_id: string;
    expected_version: number;
  };

  type CareerRecord = {
    record_id: string;
    packet: CareerPacket;
    version: number;
    created_at: string;
    expires_at: string;
    has_attachment: boolean;
    status: "prepared" | "reported" | "pending";
    next_action: string;
    responsible: string;
    due: string;
    paused: boolean;
    /** 仅来自受信渠道的同一机会回执。 */
    channel_confirmed: boolean;
    /** 按改期顺序保留的原约定，与机会一起到期或删除。 */
    agreements: CareerAgreement[];
    /** 本人补记的动作，与渠道结果分开。 */
    manual_action: "none" | "contacted" | "submitted" | "uncertain";
    /** 本人确认的发生时间。未知时省略，不从建档时间推算。 */
    acted_at?: string;
  };

  type CareerRecords = {
    retention_days: number;
    items: CareerRecord[];
  };

  type CareerSegment = {
    target: string;
    label: string;
    text: string;
  };

  type CareerUpdate = {
    expected_version: number;
    status?: "prepared" | "reported" | "pending";
    next_action?: string;
    responsible?: string;
    due?: string;
    paused?: boolean;
    operation: "progress" | "pause" | "detach";
    /** 本人补记的动作，与渠道结果分开。 */
    manual_action?: "none" | "contacted" | "submitted" | "uncertain";
    /** 本人确认的发生时间。未知时省略，不从建档时间推算。 */
    acted_at?: string;
  };

  type ClaimResumeRequest = {
    /** Client Draft Id */
    client_draft_id: string;
    /** Title */
    title: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    /** Contract Version */
    contract_version: number;
    content: ResumeContent;
  };

  type ClaimResumeResponse = {
    resume: ResumeDetailResponse;
    /** Already Claimed */
    already_claimed: boolean;
  };

  type CreateResumeRequest = {
    /** Title */
    title: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    /** Contract Version */
    contract_version: number;
    content?: ResumeContent;
  };

  type CustomFieldItem = {
    /** Id */
    id: string;
    /** Label */
    label: string;
    /** Value */
    value?: string;
    /** Visible */
    visible?: boolean;
  };

  type deleteCareerRecordParams = {
    record_id: string;
    expected_version: number;
  };

  type deleteResumeApiResumesResumeIdDeleteParams = {
    resume_id: string;
    /** 打开删除确认框时的并发条件 */
    expected_version: number;
  };

  type DeleteResumeResponse = {
    /** Id */
    id: string;
    /** Deleted At */
    deleted_at: string;
  };

  type duplicateResumeApiResumesResumeIdDuplicatePostParams = {
    resume_id: string;
  };

  type DuplicateResumeRequest = {
    /** Title */
    title?: string | null;
  };

  type editCareerCopyParams = {
    resume_id: string;
  };

  type exportSavedResumeDocxApiResumesResumeIdExportDocxPostParams = {
    resume_id: string;
  };

  type exportSavedResumePdfApiResumesResumeIdExportPdfPostParams = {
    resume_id: string;
  };

  type exportSavedResumePngApiResumesResumeIdExportPngPostParams = {
    resume_id: string;
  };

  type ExportSnapshotRequest = {
    /** Title */
    title: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    /** Contract Version */
    contract_version: number;
    content: ResumeContent;
  };

  type getResumeDetailApiResumesResumeIdGetParams = {
    resume_id: string;
  };

  type getSharedResumeApiShareShareTokenGetParams = {
    share_token: string;
  };

  type HealthResponse = {
    /** Status */
    status: string;
    /** Contract Version */
    contract_version?: number;
  };

  type HTTPValidationError = {
    /** Detail */
    detail?: ValidationError[];
  };

  type LogoutRequest = {
    /** Refresh Token */
    refresh_token?: string | null;
  };

  type LogoutResponse = {
    /** Logged Out */
    logged_out: boolean;
  };

  type LogPage = {
    logs: PlatformLog[];
    total: number;
  };

  type LogQuery = {
    search: string;
    page: number;
    category: "all" | "management" | "auth" | "business" | "system" | "export";
    result: "all" | "success" | "failed";
    period: "all" | "day" | "week" | "month";
  };

  type ManagedUser = {
    /** Id */
    id: string;
    /** Email */
    email: string;
    role: "user" | "admin";
    disabled: boolean;
    created_at: string;
    last_login_at: string | null;
    provider: string;
  };

  type OAuthChallenge = {
    url: string;
    state: string;
    proof: string;
  };

  type OAuthExchange = {
    state: string;
    proof: string;
    code: string;
  };

  type OAuthStart = {
    provider: "github" | "google";
  };

  type PasswordCredentials = {
    email: string;
    password: string;
  };

  type PlatformLog = {
    id: string;
    category: "management" | "auth" | "business" | "system";
    action: string;
    actor: string;
    target: string;
    status: number;
    duration_ms: number | null;
    endpoint: string | null;
    created_at: string;
  };

  type PlatformSetting = {
    key: "registration" | "sharing" | "exports";
    enabled: boolean;
    revision: number;
  };

  type PublicSharedResumeResponse = {
    /** Title */
    title: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    /** Contract Version */
    contract_version: number;
    content: ResumeContent;
    /** Updated At */
    updated_at: string;
  };

  type readAgentRunParams = {
    run_id: string;
  };

  type readCareerAttachmentParams = {
    record_id: string;
  };

  type ReadinessResponse = {
    /** Status */
    status: "ready" | "degraded";
    /** Postgres */
    postgres: "up" | "down";
    /** Redis */
    redis: "up" | "down";
  };

  type RefreshTokenRequest = {
    /** Refresh Token */
    refresh_token: string;
  };

  type ResumeContent = {
    basics?: BasicsSection;
    style_overrides?: StyleOverrides;
    /** Sections */
    sections?: ResumeSection[];
  };

  type ResumeDetailResponse = {
    /** Id */
    id: string;
    /** Title */
    title: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    /** Contract Version */
    contract_version: number;
    /** Version */
    version: number;
    /** Share Enabled */
    share_enabled: boolean;
    /** Share Token */
    share_token?: string | null;
    /** Created At */
    created_at: string;
    /** Updated At */
    updated_at: string;
    content: ResumeContent;
  };

  type ResumeImportRequest = {
    /** File Word、TXT、Markdown 或 PDF，最大 5 MiB */
    file: File;
  };

  type ResumeImportResponse = {
    /** Format */
    format: "doc" | "docx" | "pdf" | "txt" | "md";
    /** Text */
    text: string;
    /** Word 正文的可选 Markdown 表示 DOCX 可识别的局部加粗及超链接。text 保留未加标记的正文。 */
    markdown?: string;
    /** DOCX 单张页首照片 可明确识别时返回本机草稿支持的内嵌 JPEG，不写入头像存储。 */
    avatar_url?: string;
  };

  type ResumeListItem = {
    /** Id */
    id: string;
    /** Title */
    title: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    /** Contract Version */
    contract_version: number;
    /** Version */
    version: number;
    /** Share Enabled */
    share_enabled: boolean;
    /** Share Token */
    share_token?: string | null;
    /** Created At */
    created_at: string;
    /** Updated At */
    updated_at: string;
    /** Avatar Url */
    avatar_url?: string;
  };

  type ResumeListResponse = {
    /** Items */
    items: ResumeListItem[];
  };

  type ResumeSection = {
    /** Id */
    id: string;
    /** Type */
    type:
      | "education"
      | "work"
      | "projects"
      | "skills"
      | "campus"
      | "awards"
      | "other"
      | "research"
      | "portfolio"
      | "summary"
      | "custom";
    /** Title */
    title: string;
    /** Visible */
    visible?: boolean;
    /** Items */
    items?: ResumeSectionItem[];
    /** Rich Text Html */
    rich_text_html?: string;
  };

  type ResumeSectionItem = {
    /** Id */
    id: string;
    /** Title */
    title?: string;
    /** Department */
    department?: string;
    /** Subtitle */
    subtitle?: string;
    /** Start Month */
    start_month?: string;
    /** End Month */
    end_month?: string;
    /** Is Current */
    is_current?: boolean;
    /** Location */
    location?: string;
    /** Link */
    link?: string;
    /** Content Html */
    content_html?: string;
  };

  type revokeAgentRunParams = {
    run_id: string;
  };

  type RevokeResult = {
    revoked: boolean;
  };

  type RevokeShare = {
    id: string;
    updated_at: string;
  };

  type saveResumeApiResumesResumeIdPutParams = {
    resume_id: string;
  };

  type SaveResumeRequest = {
    /** Title */
    title: string;
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    /** Contract Version */
    contract_version: number;
    /** Expected Version */
    expected_version: number;
    content: ResumeContent;
  };

  type ServiceCheck = {
    service:
      "postgres" | "redis" | "storage" | "print" | "github" | "google" | "kafka" | "chromium";
    status: "up" | "down" | "configured" | "missing";
    latency_ms: number | null;
  };

  type StyleOverrides = {
    /** Font Family */
    font_family?: "sans" | "serif" | null;
    /** Font Size Pt */
    font_size_pt?: 9 | 10 | 11 | 12 | null;
    /** Line Height */
    line_height?: number | null;
    /** Spacing */
    spacing?: "compact" | "standard" | "relaxed" | null;
    /** Accent Color */
    accent_color?: string | null;
  };

  type SystemStatus = {
    checks: ServiceCheck[];
    settings: PlatformSetting[];
    checked_at: string;
    running: number;
    queued: number;
    /** 当前 UTC 小时收到的渲染指标，缺失时为空 */
    render_success: number | null;
    /** 当前 UTC 小时收到的渲染指标，缺失时为空 */
    render_failed: number | null;
  };

  type TemplateCount = {
    /** Template Id */
    template_id:
      | "classic-single"
      | "compact-single"
      | "chinese-letter"
      | "billryan-zh"
      | "modern-cv"
      | "rendercv-harvard"
      | "rendercv-ink"
      | "rendercv-opal"
      | "timeline"
      | "project-brief"
      | "campus-letter"
      | "index-letter";
    total: number;
  };

  type toggleShareApiResumesResumeIdSharePatchParams = {
    resume_id: string;
  };

  type ToggleShareRequest = {
    /** Enabled */
    enabled: boolean;
  };

  type ToggleShareResponse = {
    /** Id */
    id: string;
    /** Share Enabled */
    share_enabled: boolean;
    /** Share Token */
    share_token?: string | null;
  };

  type updateCareerRecordParams = {
    record_id: string;
  };

  type UpdateProfile = {
    /** 本人上传的头像对象键，省略保持原值，空字符串移除 */
    avatar_key?: string;
    /** 账号显示名称，留空恢复默认名称 */
    display_name: string;
  };

  type UserAction = {
    id: string;
    action: "promote" | "demote" | "disable" | "enable" | "revoke";
  };

  type UserPage = {
    users: ManagedUser[];
    total: number;
    events: AdminEvent[];
  };

  type UserQuery = {
    search: string;
    page: number;
    filter?: "all" | "admin" | "user" | "disabled" | "active";
  };

  type ValidationError = {
    /** Location */
    loc: (string | number)[];
    /** Message */
    msg: string;
    /** Error Type */
    type: string;
    /** Input */
    input?: any;
    /** Context */
    ctx?: Record<string, any>;
  };
}
