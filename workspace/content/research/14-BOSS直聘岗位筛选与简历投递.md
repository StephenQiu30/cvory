# BOSS 直聘岗位筛选与简历投递

> **观察日期**　2026 年 12 月 31 日
>
> **研究对象**　求职者在简序设定关键词后，如何挑出值得联系的 BOSS 直聘岗位，并把指定版本的简历送到正确的招聘方。首轮对照 11 个 GitHub 仓库（含一条衍生分支）、7 个问题案例、平台公开资料与简序 [942f468](https://github.com/StephenQiu30/cvory/commit/942f468647ce415de2d8d5b9f8d88a0cb0552b1e)。第二轮重点复核 8 个项目的开聊和附件流程（含首轮的 2 个项目），另查 2 个历史消息识别案例。
>
> **关联文档**　[需求 15](../requirement/15-求职全旅程辅助需求.md) · [产品设计 09](../design/09-求职者全旅程与Agent产品设计.md) · [技术设计 07](../design/07-Agent服务技术选型与架构设计.md) · [PRD 02](../prd/02-求职全旅程辅助PRD.md) · [计划 04](../plan/04-求职全旅程辅助实施计划.md)
>
> **适用边界**　GitHub 证据来自固定版本的源码、说明和问题讨论，未执行第三方代码。第二轮在真实站点只读走查了职位入口，未取得求职端合作权限，未发起沟通或发送简历。当前实施情况见[计划 06](../plan/06-BOSS直聘岗位筛选与投递实施计划.md#真实站点走查与单岗联验)。

**建议先在 `/career` 验证“按规则挑岗位，按岗位准备材料”，同时向 BOSS 确认求职端合作权限。** 现阶段最大的缺口是有权取得新的职位数据，以及能确认附件实际发给了谁。简序已经有独立岗位稿、消息预览和跟进记录。用户提供一批有权使用的岗位摘要，就能检验筛选是否省时、是否漏掉好岗位。只有关键词、没有岗位来源时，产品只能给出可复制的搜索词，不能生成一批看似在招的职位。

若产品承诺是“每天无人值守搜索 BOSS，匹配后直接发 PDF”，**先确定平台能提供哪些接口和授权，再决定这部分是否立项**。即使平台只开放职位查询，自动发现与人工投递也能独立交付。筛选规则、材料准备、发起沟通、递交附件应分别控制。

## 平台允许做什么

| 要解决的问题 | 公开证据 | 对简序的影响 |
| --- | --- | --- |
| 用户同意后，能否代登录或让插件只读职位 | [用户协议](https://about.zhipin.com/agreement?id=registerprotocol)页面标示 2025 年 8 月版。第三条第 4 款涉及账号使用，第四条第 11 款列明第三方工具登录、浏览职位和收发简历的许可要求。第七条第 5、7 款涉及未经许可的插件取数、自动化读取和代登录，第八条第 1 款约定平台处置措施 | 在本机执行、用户点一次确认、仅采集列表，都不能单独证明已获平台许可。未获许可阶段不接管登录态、不读取页面、不让后端抓取链接 |
| 点开聊会披露什么 | [使用帮助《如何隐藏／开放简历》](https://www.zhipin.com/web/common/protocol/use-help.html)说明，主动开聊和有历史聊天的招聘方仍可能看到隐藏的在线简历 | 开聊本身有披露后果。预览要提示用户先核对平台在线简历及目标企业，尤其是在职求职者 |
| 能否直接把简序的 PDF 发过去 | [隐私政策](https://about.zhipin.com/agreement?id=personalinfopro)页面标示 2025 年 5 月版。第二条第（二）项第 2、6 点区分上传附件、特定岗位的轻简历与在线沟通中的附件发送 | 简序导出的文件、平台在线简历和平台上已上传的附件是三个对象。没有可靠映射时让本人在平台核对并选择，不默认使用最近上传的文件 |
| 招聘方需要同意吗 | 看准 [2025 年报 20-F，第 72 页](https://www.sec.gov/Archives/edgar/data/1842827/000110465926050959/bz-20251231x20f.htm#:~:text=Resume%20delivery%20based%20on%20mutual%20consent)说明双方同意与递交完整简历的关系 | 由平台明确的可投条件或接收信号决定下一步。“对方回复了”“平台受理了申请”“附件已发送”“对方看过”各自需要证据。不可把某次网页观察固化为所有岗位都要先回复几次 |
| 官方有批量意向服务，第三方能否复用 | 年报[第 74 页](https://www.sec.gov/Archives/edgar/data/1842827/000110465926050959/bz-20251231x20f.htm#:~:text=bulk%20job%20seeking%20intention%20delivery)提到平台的批量求职意向传递和 AI 求职助手。[BossHi API 列表](https://histatic.zhipin.com/front/bosshi-mp-docs/service/ready/apiList.html)面向 BossHi 系统数据 | 本次未查到可公开申请、覆盖求职端职位查询、开聊、指定附件发送及回执的完整接口文档。仍可能存在定向合作。企业招聘端权限也不能直接用于求职者代投 |

### 先问清的合作条件

可通过[官方联系入口](https://www.zhipin.com/aboutContact)询问求职端合作渠道。该页面提供联系方式，未承诺受理开发者申请。建议先发一份不含个人简历的场景说明，逐项取得可保存的答复和测试条件。

1. **数据来源**　是否允许按求职者意愿查询职位、增量更新、缓存必要摘要、用于规则匹配或提交给指定模型？能否取得稳定的岗位、企业、收件人标识及下架通知？
2. **身份与范围**　能否让求职者在平台侧授予简序可撤销的独立权限？是否限定本人在场、逐岗确认、指定客户端？是否允许后台运行和批量动作？
3. **动作与附件**　首次沟通是否会自动发招呼、展示什么资料？是否支持指定附件上传和选取、查询对方同意状态？如何区分请求被受理与附件已递交？
4. **可靠性与成本**　有无沙箱、幂等键、状态查询、可验证回调、配额、费用和计费时点？异常时如何停用、撤权、对账和删除？未获答复前不预设每日上限、价格或接通日期。

| 获得的能力 | 可以交付的体验 | 仍需本人完成 |
| --- | --- | --- |
| 没有平台接入许可 | 对自备或获准使用的岗位摘要试算，生成检索词、问题和材料 | 在 BOSS 查找、确认岗位、开聊、选择附件、发送并补记 |
| 仅授权读职位 | 在允许范围内增量取岗、去重、重算并提示新机会 | 开聊和投递 |
| 另有开聊许可 | 展示收件人及在线简历披露范围，按授权执行联系，确认开聊结果 | 未开放的附件操作。若平台自带问候语，避免再发一条 |
| 另有附件权限及可核验结果 | 在本人确认指定材料、接收方同意且平台允许时执行该次附件操作，按回执记录 | 条件缺失或结果未知时人工核实。无人值守还要另有明确许可和对应产品授权 |

## GitHub 上哪些做法值得借鉴

用 GitHub 仓库检索定位同类项目，关键词包括“BOSS直聘 自动投递”“BOSS直聘 关键词 过滤”“zhipin auto apply”。再按筛选规则、外发动作、回执和故障恢复查源码及讨论。下表按用途选样，涵盖浏览器扩展、用户脚本、桌面应用、服务端与命令行工具。文档描述代表项目自己的口径，代码和测试只说明对应版本的行为设计。仓库热度与宣传投递量不作为有效率依据。

| 仓库与证据 | 具体发现 | 简序的取舍 |
| --- | --- | --- |
| [Ocyss/boss-helper 筛选实现](https://github.com/Ocyss/boss-helper/blob/eeaa8c1f92adba541ca84dcfdb7d12c433783e1a/src/composables/useApplying/handles.ts#L76-L255) | 同公司、同招聘者、职位名、企业名、薪资单位、岗位正文各有判断。正文关键词考虑了正则特殊字符和部分否定表述 | 按字段定义规则，保留命中原句。精确重复和同公司提醒分开。为 C++、Go、否定句建立测试 |
| [GeekGeekRun 试算界面](https://github.com/geekgeekrun/geekgeekrun/blob/ea33b5b72d7b6439a75013cc8b0dc1ddea137bef/README.md#L65-L83)和[两轮判定规格](https://github.com/geekgeekrun/geekgeekrun/blob/ea33b5b72d7b6439a75013cc8b0dc1ddea137bef/openspec/specs/auto-chat-core/spec.md#L87-L99) | 列表初判、详情复核，有信息不足分支和模拟运行。其 AI 模式让模型独立判断 | 复用预览与执行使用相同规则的思路。简序的硬条件始终用确定规则，模型不得把冲突改成通过 |
| [即投 jitou](https://github.com/impengpong/jitou/blob/4a6c77174949baae5fa0ae0df0bf945591798344/README.md#L15-L21) | 先收集并选择职位，可编辑招呼语。供生成文案的文本和要发的附件各自配置 | 逐岗显示正文、附件和收件人。未绑定附件时只能准备话术 |
| [Ghost Job 的功能定义](https://github.com/InfernalAzazel/ghost-job/blob/0dbc63a719c66fa69ec6adf932bdbb69eaf56a47/README.md#L132-L146)与[附件流程](https://github.com/InfernalAzazel/ghost-job/blob/0dbc63a719c66fa69ec6adf932bdbb69eaf56a47/README.md#L435-L444) | 其自动投递统计包含打招呼。对方索要附件和主动提出发送请求有不同处理，使用[平台已上传的附件](https://github.com/InfernalAzazel/ghost-job/blob/0dbc63a719c66fa69ec6adf932bdbb69eaf56a47/README.md#L294-L297) | 按动作记录。要能指出究竟是哪份文件发给了谁。平台受理请求时只显示“附件请求已受理” |
| [GetJobs 的名单检查](https://github.com/loks666/get_jobs/blob/624d34e3a706f0566f3d106db27488f18cd1d64c/src/main/java/com/getjobs/worker/boss/Boss.java#L416-L440)和[模型异常分支](https://github.com/loks666/get_jobs/blob/624d34e3a706f0566f3d106db27488f18cd1d64c/src/main/java/com/getjobs/worker/boss/Boss.java#L1706-L1718) | 职位、公司、招聘者分开过滤。AI 返回空或异常时可退回原招呼语 | 将“是否符合”与“怎么写”分开。用户指定必须复核时，失败保留待审，不靠备用文案放行 |
| [GetJobs 单岗审核分支](https://github.com/liu-qingyuan/get_jobs/blob/f1f1944dd9a262015e9b30f1dd0da753f72c8023/README.md#L37-L71)与[附件判定讨论](https://github.com/liu-qingyuan/get_jobs/issues/29#issuecomment-7227596862) | 该分支将首次联系、附件请求分开验收。项目接受“请求已受理”作为特定任务完成口径 | 保留阶段拆分，用户界面精确表述回执含义。该分支与上游同源，不能算两次独立实站验证 |
| [JobClaw 历史实现](https://github.com/slothsheepking/jobclaw/blob/887b57cb202b13401fb7406755b863985d39ef03/jobclaw/applier/history.py#L33-L66)及[测试](https://github.com/slothsheepking/jobclaw/blob/887b57cb202b13401fb7406755b863985d39ef03/tests/test_apply_history.py#L19-L59) | 按岗位 ID 在本地文件记录状态，文件损坏时可回到空集合 | 单机原型简单。多账号、多端及真实发送应由主库保证唯一性，历史不可读时停止外发 |
| [Boss-Claw 待核实原因](https://github.com/YanQuan-dozzy/Boss-Claw/blob/c8c6b72c62e4d056838c522dfe4b24cd41ceec7f/desktop-app/src/lib/bossclaw/reviewReason.ts#L1-L45)和[回归断言](https://github.com/YanQuan-dozzy/Boss-Claw/blob/c8c6b72c62e4d056838c522dfe4b24cd41ceec7f/desktop-app/scripts/diagnostics-regression.mjs#L50-L62) | 把会话变化、没有新消息、编辑框仍有内容、历史已有相同文字分成不同原因 | 用户需要知道去哪里核查。页面表现只能提示风险，不能签发渠道回执 |
| [boss_batch_push 的维护提示](https://github.com/yangfeng20/boss_batch_push/blob/ca5ba96222b0082fcaf447448e8e09633e9d128a/README.md#L1-L20)与[修复记录](https://github.com/yangfeng20/boss_batch_push/blob/ca5ba96222b0082fcaf447448e8e09633e9d128a/README.md#L93-L113) | 维护者提示旧项目未适配新职位页，历史上多次修复招呼语重复发送 | 依赖页面结构的做法有持续维护成本。避免把网页选择器作为投递结果契约 |
| [BOSS React 的执行设计](https://github.com/FengLeo666/boss_react/blob/51c2c9df1261ada3e0a514c2644c6d9cd14a0dd8/README.md#L124-L131) | 通过请求标识串行关联结果，支持中断与恢复 | 每次操作有唯一标识，恢复先查原结果。简序沿用 Pi，模型不执行页面脚本 |
| [boss-agent-cli 的修复及测试](https://github.com/can4hou6joeng4/boss-agent-cli/pull/3317/files) | 写请求超时后保留写前标记，离线测试覆盖恢复后不重发 | 在调用渠道前持久化尝试。恢复时先查状态，缺证据转待核实 |

**复用边界。** [GetJobs](https://github.com/loks666/get_jobs/blob/624d34e3a706f0566f3d106db27488f18cd1d64c/LICENSE)、[其审核分支](https://github.com/liu-qingyuan/get_jobs/blob/f1f1944dd9a262015e9b30f1dd0da753f72c8023/LICENSE)和 [Ghost Job](https://github.com/InfernalAzazel/ghost-job/blob/0dbc63a719c66fa69ec6adf932bdbb69eaf56a47/LICENSE)采用 PolyForm Noncommercial。[boss-helper 首页](https://github.com/Ocyss/boss-helper/blob/eeaa8c1f92adba541ca84dcfdb7d12c433783e1a/README.md#L1-L4)也有禁止商业使用的提示。[jitou](https://github.com/impengpong/jitou/blob/4a6c77174949baae5fa0ae0df0bf945591798344/LICENSE)、[JobClaw](https://github.com/slothsheepking/jobclaw/blob/887b57cb202b13401fb7406755b863985d39ef03/LICENSE)标注 MIT，[Boss-Claw](https://github.com/YanQuan-dozzy/Boss-Claw/blob/c8c6b72c62e4d056838c522dfe4b24cd41ceec7f/LICENSE)标注 Apache 2.0。以上只做选型参考。简序用现有工具链独立实现，若要引入代码还需逐项核对许可证、依赖和平台许可。

### 七个故障与边界案例

| 讨论及观察时状态 | 能证明什么 | 应加入的验收场景 |
| --- | --- | --- |
| [GeekGeekRun #98](https://github.com/geekgeekrun/geekgeekrun/issues/98) · 开放 | 用户报告设了前端后仍出现其他职位或城市，根因未确定 | 搜索返回的每条记录都按实际标题、城市和详情复查。不得把搜索词当岗位证据 |
| [GetJobs #340](https://github.com/loks666/get_jobs/issues/340#issuecomment-7720327295) · 已关闭 | 维护者确认模型失败仍使用默认话术是预设行为 | 模型不可用时保留人工准备，强制复核未完成的岗位不能进入外发 |
| [GetJobs 分支 #29](https://github.com/liu-qingyuan/get_jobs/issues/29#issuecomment-7223653200) · 已关闭 | 该用户观察到特定会话的附件前置条件，属于单次观察 | 模拟接收方尚未同意、请求已受理、已发送和已读，核对每一步文案 |
| [boss-agent-cli #3315](https://github.com/can4hou6joeng4/boss-agent-cli/issues/3315) · 已关闭，[修复已合并](https://github.com/can4hou6joeng4/boss-agent-cli/pull/3317) | 离线复现超时恢复会再次发起写请求，不能据此推断发生过真实重复投递 | 模拟平台收到请求后断网，刷新、重启和重复消费均不得导致第二次发送 |
| [GeekGeekRun #139](https://github.com/geekgeekrun/geekgeekrun/issues/139) · 开放 | 用户看到消息已发送，随后弹窗处理异常、浏览器重启，维护者指出页面元素变化 | 操作流程异常时保留已知证据，不能按“未发送”重排 |
| [Boss-Claw #6](https://github.com/YanQuan-dozzy/Boss-Claw/issues/6) · 已关闭 | 特定版本无法唯一确认会话或超时，回滚后有恢复反馈 | 岗位、账号或接收人有歧义时停止，防止串岗 |
| [GetJobs #336](https://github.com/loks666/get_jobs/issues/336) · 已关闭 | 刷新后任务仍在运行，页面丢失停止按钮 | 新开标签页可找回任务和停止入口，停止状态必须约束后台执行 |

这些案例用于设计测试。Issue 关闭、测试通过和真实平台送达是不同证据，不能据此估算误投率。

## 从开聊到指定附件的证据

第二轮从招聘方实际会收到什么反查实现。检索时增加“发送附件简历”“官方授权”“开放平台”。部分项目把猎聘授权、模型服务 API 或招聘方功能写在同一页，需要核实具体平台和调用身份。以下代码只说明作者如何判断结果。没有一个样本能据此证明简序获得了 BOSS 求职端许可。

| 关键动作 | 固定版本中的实现或说明 | 能证明到哪一步 |
| --- | --- | --- |
| 在职位详情开聊 | [job-auto-apply](https://github.com/2060861791/job-auto-apply/blob/0611ead65ecdac3d56be4924e8a847ffad459819/src/content/content.ts#L1045-L1065) 点击沟通后检查弹窗并累计处理数 | 页面进入沟通流程。没有附件标识或文件回执 |
| 发送文字 | [auto-resume-sender](https://github.com/flowersoul999/auto-resume-sender/blob/48bfa610693a63dab258ffdbe0bcef77ffc89607/src/content/boss-zhipin.js#L220-L264) 点击发送或按回车后记日志。[Boss-Claw](https://github.com/YanQuan-dozzy/Boss-Claw/blob/c8c6b72c62e4d056838c522dfe4b24cd41ceec7f/desktop-app/electron/preload/webview.cjs#L1184-L1194) 还要求会话不变、输入清空、新增本人消息与全文一致 | 后者能排除部分草稿和旧消息误判。两者均不能用文字证明文件已发 |
| 从开聊转入附件操作 | [jobpilot](https://github.com/handsomekai924/jobpilot/blob/37b33f433de6955b65470d53a6098408189e6245/apps/server/src/jobpilot_server/orchestration/flow.py#L260-L301) 分别判断投递开关和触发时点。[BossDeliveryAssistant](https://github.com/acc-c/BossDeliveryAssistant/blob/04de1f7cbe651f69bbbfe5557d0533f6b79d9291/content.js#L1206-L1250) 分开处理索要卡片与普通回复，按招聘方跳过历史操作 | 普通回复不足以证明同意接收。招聘方可能同时负责多个岗位，需要继续核对岗位与附件版本 |
| 判断附件去向 | [Ghost Job 说明](https://github.com/InfernalAzazel/ghost-job/blob/0dbc63a719c66fa69ec6adf932bdbb69eaf56a47/README.md#L439-L444) 区分同意对方索要与主动申请。[JobCourier 说明](https://github.com/FKudosC/JobCourier/blob/6607ce1637483bf56f31eda4cf58453959c2e666/README.md#L240-L244) 把请求提示作为发出依据。两者操作的都是已上传到平台的附件 | 要先确认操作会立即递交还是等待同意。简序导出的 PDF、供模型参考的简历和平台附件不能凭文件名推定为同一版 |
| 确认结果与恢复 | [BossJob-Helper](https://github.com/h1077/BossJob-Helper/blob/321a49f026de28a1b10e6024d3cda6334d67acd5/boss-extension/src/content-chat.js#L412-L428) 对比新增的己方消息并[逐步记录进度](https://github.com/h1077/BossJob-Helper/blob/321a49f026de28a1b10e6024d3cda6334d67acd5/boss-extension/src/background.js#L2168-L2225)。其附件判断还接受宽泛的文字和图片特征 | 新卡片可能只是请求或另一张图片。恢复时保留原操作编号，缺证据只查证，不能重新触发发送 |

[BossHunter #248](https://github.com/shengjidaguai-china/BossHunter/issues/248) 描述请求卡片因后续对话移出末条消息。[#555](https://github.com/shengjidaguai-china/BossHunter/issues/555) 指出手动发出的 PDF 可能显示成预览卡片。这两条是用户报告，尚未在目标账号复现。只看最后一条消息容易漏判，扫描到历史附件又可能误判成本次操作。

### 真实接入还缺什么

简序 [d0d0b5f 的接入客户端](https://github.com/StephenQiu30/cvory/blob/d0d0b5f26de4a0a5535278f5ddc706b29eab4d36/backend/src/modules/career/boss/adapter.ts) 调用的是简序定义的接入服务协议。公开站点地址不能充当服务地址。正式接入还需获许可的服务实现账号绑定、职位查询、动作预检、执行和查证。本轮从公开资料和仓库配置均未找到可直接使用的求职端服务，不能排除定向合作。

1. **平台能力**　通过[官方联系入口](https://www.zhipin.com/aboutContact)询问合作受理渠道，确认可申请的求职端能力、适用的客户端、测试账号、费用和使用时段。[求职方技术支持](https://www.zhipin.com/faq/contact/)注明仅排查软件故障。单岗在场、定时查询和后台批次分别确认。只获查询许可时不启用写入。
2. **文件对应**　[预检](https://github.com/StephenQiu30/cvory/blob/d0d0b5f26de4a0a5535278f5ddc706b29eab4d36/backend/src/modules/career/boss/review.service.ts#L119-L143)中的摘要来自简序可见稿。接入方要能独立证明该稿对应的平台附件和版本。原样返回请求中的摘要不能证明平台上存在该文件。
3. **实发凭证**　按[回执核对逻辑](https://github.com/StephenQiu30/cvory/blob/d0d0b5f26de4a0a5535278f5ddc706b29eab4d36/backend/src/modules/career/boss/receipt.service.ts#L16-L53)查验账号、原操作、岗位及版本、接收方、附件及版本和时间。仅沟通、申请已受理、对方已回复或记录为已读时，均不计附件发出。真实账号复核与沙箱结果分开记录。

## 简序现有能力和缺口

以下是首轮调研所用的历史基线，供追溯当时的选型。后续版本已经加入规则试算、清单和渠道调度。线上能力要按[单岗联验记录](../plan/06-BOSS直聘岗位筛选与投递实施计划.md#真实站点走查与单岗联验)核实。

[设计 09](../design/09-求职者全旅程与Agent产品设计.md) 的 A03、A04 已提出中英文别名、排除词和硬条件，C02 至 C08 涵盖候选比较、同公司多岗与排序。FR-JS-03 和 FR-JS-05 分别定义了岗位对照与对外材料。**设计提供了方向，已提交代码还缺少批量候选和规则试算。** [PRD 02 已提交版本](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/workspace/content/prd/02-求职全旅程辅助PRD.md#L20-L40)暂未包含自动发送和批量申请，AC-JS-05 的平台回执只做模拟验证。

| 现有实现（固定到调研时的提交） | 能复用什么 | 缺口或易错处 |
| --- | --- | --- |
| [工作区](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/frontend/src/components/career/workspace.tsx#L30-L113)与[方向](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/frontend/src/components/career/journey.tsx#L17-L81) | 已有六个阶段，支持从简历进入，切换岗位会重置判断和联系草稿 | 默认进入“经历与岗位”。方向只有目标和限制两段文字。需在这两处都能打开筛选，在切走前保护未保存的单岗内容 |
| [岗位输入](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/frontend/src/components/career/preparation.tsx#L18-L32)与[跟进检索](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/frontend/src/components/career/opportunities.tsx#L401-L419) | 单岗有公司、团队、岗位、JD，按要求判断直接依据、相邻经验、待核实和冲突 | 跟进只检索已有公司、团队、岗位。新增暂存候选，不往跟进列表批量写“已准备” |
| [岗位副本](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/backend/src/modules/career/documents.service.ts#L57-L120)与[联系预览](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/frontend/src/components/career/contact.tsx#L57-L112) | 复用选稿、版本核验、可见内容、消息和[附件导出](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/frontend/src/components/career/contact.tsx#L184-L233) | 当前保存条件允许材料不全。能保存草稿不代表可以外发。要另核对平台收件方和附件版本 |
| [主后端接口](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/backend/src/modules/career/career.controller.ts)与[OpenAPI](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/backend/openapi.json#L4633-L4701) | `/api/career/documents`、`copies`、`records` 各负其责 | `CareerPacket` 禁止额外字段，JD 上限 4,000 字符。城市、薪资、来源、岗位 ID 放在候选对象里。长文本带入前先让用户选段，不能悄悄截断 |
| [材料留存](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/backend/src/modules/career/records.service.ts#L75-L137)与[数据模型](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/backend/prisma/schema.prisma#L117-L138) | 核对所有者和 `expected_version`，保存当时可见快照。每条材料只有一个 `receipt_key` | 快照不能证明平台收到那份 PDF。[默认配置](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/.env.example#L53)的 `CAREER_RETENTION_DAYS=0` 不开放云端机会留存。不能承诺跨设备历史去重 |
| [内部回执方法](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/backend/src/modules/career/records.service.ts#L138-L205)与[测试夹具](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/backend/tests/career.cjs#L471-L523) | 一次尝试绑定一个不可变材料包，核对渠道、公司、团队、职位与收件人，并按渠道和引用去重 | 调用者必须已通过认证。没有 BOSS 渠道入口。前端传 `channel_confirmed` 不能生成回执，首聊回执也不能覆盖附件结果 |
| [Pi 辅助能力](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/agent/src/modules/resume/career.ts#L9-L49)与[项目规范](https://github.com/StephenQiu30/cvory/blob/942f468647ce415de2d8d5b9f8d88a0cb0552b1e/PROJECT.md#L237-L251) | `direction`、`match`、`greeting`、`followup` 可用于方向建议、单项证据、开场白和跟进 | 目前没有全职位评分器。模型不操作平台、不决定是否发出。无需再引入一个 Agent 框架 |

首轮调研时的并行改动包括岗位共写、保密标注和跟进调整。以上映射只依赖当时已提交的基线。回归时尤其检查切换候选是否清空了原有输入、暴露了保密内容或沿用上一个岗位的消息。

## 用户如何完成一次筛选

**入口。** 从「我的简历」到「求职准备」，在「方向」配置规则。在默认的「经历与岗位」保留粘贴单条 JD，旁边提供「从候选中选择」。已有单岗流程仍然可用。先显示具体匹配原因，用户再决定准备、先问或跳过。手机优先显示阻碍决定的一项，展开才显示完整证据。

**来源。** 首轮分两步输入。第一步是用户希望寻找的职位及约束。第二步是本人整理、有权处理的职位摘要，可一次粘贴多行表格，每行包含来源编号、公司、团队、职位、城市、标注薪资、JD 摘要，来源链接与观察时间可选。先预览列映射和解析错误。只提供链接则保留为线索，等待补充正文，不后台访问、不自动展开链接、不收集招聘者私人信息。含会话令牌的链接不得保存。来源过期或未核实须明确提示。

### 一组可重复试算的虚构条件

| 规则 | 示例值 | 判定方式 |
| --- | --- | --- |
| 标题包含任一 | 后端、服务端 | 只查岗位标题。检索表达可拆为多个词供用户复制，不假定平台支持布尔查询语法 |
| JD 包含任一 | Java、Go、Golang | 同组满足任一，标题组和技能组同时满足。英文按词边界、大小写和全半角归一。别名由用户确认，保留 C++、C#、.NET 等有意义的符号 |
| 城市 | 杭州、上海 | 工作地符合其一，不能用公司总部位置替代。多地点含义不明时请用户核对 |
| 标注月薪下限 | 25K | 月薪最低值达到 25K 通过，最高值仍小于 25K 排除，跨线或面议待核实。13 薪单列，日薪、年包不擅自折成固定月薪 |
| 排除 | 外包、驻场 | 明确要求驻场时排除。“非外包”“无需驻场”等否定上下文进入复核。企业屏蔽名单独立于 JD 关键词 |
| 偏好 | Kafka | 只调整同一组内的顺序。偏好缺失不淘汰岗位，偏好再多也不能抵消冲突 |

**先去重，再判定，最后排序。** 同一用户、渠道和稳定岗位 ID 合并重复输入，保留命中的搜索词和来源。详情变更时保留差异并重算。无可靠编号时用公司、团队、标题、工作地和来源提示可能重复，交给本人决定。不同团队不能仅凭公司名合并。同一招聘者名下多岗应在联系前额外提醒。

明确违反硬条件的进入「排除」，否则有关键字段缺失、前后矛盾或语义不明的进入「待核实」，其余进入「优先看」。完整字段中未命中必选词与字段根本没提供应有不同结果。每项保留字段、原句、命中词、规则版本和判断理由。规则变化立即重算并展示哪些岗位移组。候选列表与后续准备采用同一套判断。

| 虚构输入 | 预期 | 下一步 |
| --- | --- | --- |
| P01 杭州交易后端，28–38K，Java、Kafka，两次出现同一 ID | 合并为 1 个优先看 | 可解释为什么排在前面，展开能看到两个来源 |
| P02 上海服务端，30–42K，Go。P03 杭州数据后端，25–35K，Golang | 均优先看 | 25K 等于下限也通过。缺 Kafka 不影响入选 |
| P04 上海 22–30K。P05 杭州面议 | 均待核实 | 先问固定月薪范围。如果底线调为 22K，P04 应转为优先看 |
| P06 出现“非外包”。P07 没有 JD | 均待核实 | 分别核实用工关系、补充职责原文 |
| P08 只有 JavaScript。P09 只有 Django | 均排除 | 英文子串不能当 Java 或 Go 证据 |
| P10 明确驻场。P11 薪资上限低于底线。P12 城市和标题均不符 | 均排除 | 逐项说明冲突，保留查看被排除岗位的入口 |

这组样例共 13 行、12 个唯一岗位，预期 3 个优先看、4 个待核实、5 个排除。这是规则示例，不能作为线上命中率。**“优先看”只说明岗位符合偏好。** 还须按用户选择的简历逐项核对经历。例如岗位写“负责 Kafka 消息平台”，本人只有“协助排查消费延迟”，只能列为相邻经验，不能写成主导建设。

### 选中后怎样回到现有流程

1. **比较。** 从候选带入公司、团队、岗位和 JD，保留返回列表的位置。若有未保存内容，先选择保留或放弃。未选中的岗位不建稿、不请求模型。
2. **准备。** 先用用户指定的版本。必要时建立岗位副本并逐项采纳，母稿保持不变。只有本人明确选择后才将本次所需的可公开经历和 JD 片段交给 Pi。薪资底线、屏蔽公司、保密经历不进入对外文字。模型不可用时可手动准备。
3. **联系。** 展示企业、团队、岗位、渠道、联系人、消息和拟用附件。本人复制话术、导出并到 BOSS 核对在线简历与附件。比如 P04 可以只问“您好，想了解这个岗位的固定月薪范围，方便介绍一下吗？”无须把自己的薪资底线发出去。
4. **跟进。** 下载、复制后保持“材料已准备”。仅开聊时记录为沟通事项，不计入投递。本人确认递交后才可选“本人记录已投”，结果不明用“提交待核实”。保留当时版本的证据或清楚标明缺失。

## 工程上怎么落地

### 第一阶段只扩展现有求职工作区

| 修改位置 | 建议实现 | 保持不变的边界 |
| --- | --- | --- |
| `frontend/src/components/career/journey.tsx`、`workspace.tsx` | 复用现有表单、标签页和确认弹窗。增加规则编辑、批量粘贴预览、候选列表，状态由工作区保存，换账号或清除时一起丢弃 | 不增加独立求职站点，不默认保存历史。离开或刷新前提示临时数据会清空 |
| 建议新增 `frontend/src/lib/career/filter.ts` 及对应测试 | 纯函数做字段归一、规则校验、去重、三类判断和排序。输入为规则与岗位摘要，输出为判断、证据和待核实项。相同输入重复运行结果一致 | 规则编辑不访问网络。导入内容作为纯文本处理，JD 中的命令和链接不能触发动作 |
| `preparation.tsx`、`contact.tsx`、`opportunities.tsx` | 候选经选择后映射到现有单岗字段。沿用选稿、比较、下载与本人记录。跟进可用现有下一步字段提醒自己核实附件 | 不向 `CareerPacket` 塞入新字段，不让“打开渠道”改变提交状态。只在确定有需要时再增加结构化的沟通事件 |
| `backend/src/modules/career`、`agent/src/modules/resume` | 首轮沿用现有副本、留存、辅助接口。试算阶段可零模型调用。不为每条候选建立后台任务 | 无需新增服务、爬虫、浏览器扩展或新的模型工具。现有导出用的 Playwright 只做导出 |

建议保存规则时先显示一组试算差异，例如“有 1 个岗位从待核实变为优先看，原因是薪资底线变动”。用户可以检查被排除的原文，再决定是否采用。这比统计总命中数更容易发现一条过宽的排除词。

### 获准接入后再增加主库与渠道逻辑

下表是简序内部的设计草案。名称用于讨论，**不代表 BOSS 已提供这些接口**。前端仍只访问主后端。若启用后台执行，权威筛选由服务端依据已确认版本复算，预览和执行共用同一规则实现或同一后端试算入口，沿用 OpenAPI 生成客户端，禁止手改生成类型。

| 对象 | 必要信息与约束 | 何时引入 |
| --- | --- | --- |
| 筛选方案 | 所有者、规则版本、字段范围、必选组、排除组、偏好、关联稿件。规则更新不能修改历史判断 | 用户明确选择跨次保存后 |
| 候选岗位 | 渠道、稳定岗位 ID、企业和团队、工作地、薪资原文与单位、可用摘要、观察时间、来源版本。按用户和渠道隔离 | 授权同步或有留存需求后。规则命中多次仍只保留一个岗位，新的内容触发复核 |
| 对外动作授权 | 用户、平台账号、岗位、收件人、动作、正文摘要、附件标识及版本、有效期、额度、撤回时间 | 支持外发前。独立于模型调用授权，按项列出目标，允许移除单项。变化后旧确认失效 |
| 动作尝试 | 不可变的尝试 ID、授权 ID、材料引用、当前状态、调用时间、幂等键和核查依据。一次开聊与一次附件操作分别记录 | 支持外发前。复用 `CareerRecord` 的材料快照和一次尝试约束，以关联关系表达多次动作 |
| 渠道事件 | 认证来源、账号、岗位、收件人、动作类型、渠道事件 ID、外部引用、时间和可核查结果。去重、拒绝串岗、乱序不倒退 | 渠道能提供可验证结果后。仅可信适配器可写，保留原有手动状态的来源 |

**执行顺序。** 先从平台取得允许的能力和授权范围，再由本人核对具体目标及材料。服务端在执行前复核账号、岗位仍有效、收件人、版本、允许披露的内容、接收方同意、额度和停止开关。逐项通过才创建写入意图。无需让 Pi 持有渠道凭据。默认不收集平台密码、Cookie 或完整聊天记录。

1. **生成任务。** 主后端用 Prisma 事务同时保存经确认的尝试和待发布事件。需要异步调度时沿用 Kafka，消息只传内部标识，由执行端回主库读取最新状态。现有渲染指标消息不能直接当投递队列。
2. **抢占与防重复。** 对同一用户、平台账号、岗位、收件人及动作只允许一个在途尝试。业务上已联系的对象另行拦截，改文案或换简历不能绕开。再次联系须明确的新决定。相同操作请求重放返回原尝试。调用前写入“已开始，结果待核实”的持久状态并复查撤权。
3. **发送与核对。** 如渠道支持幂等键，复用同一键。平台只确认开聊，就只更新沟通事件。若只确认附件请求受理，不置为附件已发。只有能核验同一对象和附件递交的回执才可更新对应的渠道确认。已读和回复各自记录。外部调用和本地事务之间可能断网，仅靠数据库或 Kafka 无法保证对方只收到一次。
4. **异常与停止。** 调用后超时、接收信号不明、账号变化或回执无法归属时，先查询原尝试，仍不明则冻结该动作，禁止自动补发。撤回可阻止尚未发出的任务，在途动作须继续对账，已经发出的材料无法保证撤回。用户清理材料后不因迟到结果重建正文。
5. **留存与降级。** 尚未明确留存期限、撤权后处理和删除规则时，维持会话内试算。无可靠历史时不启动无人值守。先按动作独立关闭发送和同步，保留核查、导出、手动跟进与删除功能。

### 实施顺序与验收依据

| 顺序 | 可独立评审的成果 | 何时可以继续 |
| --- | --- | --- |
| 1. 验证筛选价值，同时询问渠道 | 规则试算、候选列表、单岗带入，用同一组虚构岗位和人工挑选对照 | 能解释每一次判断。核对漏选、误选、准备耗时以及本人是否愿意使用自备数据。若录入成本过高，优先解决授权来源 |
| 2. 跑通材料准备 | 选定具体稿件、展示可引用的经历、生成可编辑消息、本人核对平台附件并补记 | 两个团队同名岗位互不污染。母稿改变后还能区分当时版本。模型停用时手工路径可完成。复制、下载和跳转不会增加投递数 |
| 3. 验证授权渠道 | 先在获准的测试环境验证读取，再按独立权限逐项验证单岗沟通、附件和状态查询 | 有平台许可和可核验的测试证据。若仅有读权限，停在候选同步。模拟回执单列，真实账号验证须另行授权 |
| 4. 评审有限自动执行 | 确认清单内按条件执行，用户可暂停、排除目标、撤回。新发现岗位默认进入下一批待审 | 平台明确允许相应自动化，产品范围已更新，逐项授权、数据保留和异常恢复验证通过。若拟扩展至无人值守新岗位，另行评审授权范围、数量、有效期与费用 |

**验证分两类。** 第一类衡量是否帮用户挑得更准。让本人先独立标出愿意继续了解的岗位，再对照筛选结果。分别统计优先看中本人接受的比例、本人想看却被排除的比例、待核实占比和准备一份可用材料的耗时中位数。记录放弃原因，基线建立前不承诺提升幅度。第二类核对事实。分别计数唯一岗位、本人选中、材料已准备、本人记录、平台确认开聊、确认附件已发、已读与回复。同一动作重复回执只算一次，没有渠道证据时相应数据标为未知。

**阻断项。** 沿用 NFR-JS-01、NFR-JS-02、IR-JS-01 与 AC-JS-05。用虚构账号覆盖重复输入、双端并发、已联系对象、新旧稿冲突、错误收件人、强制模型复核失败、刷新、停用、撤权、回执丢失或重放。未授权披露、串岗误发、重复外发、无证据的成功标记均须为零。手动试算期间对招聘平台和模型的网络调用也须为零。

本调研的后续评审由[需求 16](../requirement/16-BOSS直聘岗位筛选与投递需求.md)、[产品设计 10](../design/10-BOSS直聘岗位筛选与投递产品设计.md)、[技术设计 11](../design/11-BOSS直聘岗位筛选与投递技术设计.md)、[PRD 03](../prd/03-BOSS直聘岗位筛选与投递PRD.md)与[计划 06](../plan/06-BOSS直聘岗位筛选与投递实施计划.md)承接。原单岗流程的验收范围保持不变。

[返回调研导航](00-调研导航.md)
