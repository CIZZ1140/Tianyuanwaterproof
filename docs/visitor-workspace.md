# 天元独立站访客面板 V4 接入、验证与恢复

本说明适用于待验收的 V4。上线要使用获准的天元站点环境。不要在报告、聊天、工单、浏览器脚本或版本库中粘贴密码、授权码、令牌及密钥。

## 账号和工作范围

- 管理员继续使用独立站原入口。访问 `/visitor-dashboard/insights/` 后打开「团队工作台」，或直接进入 `/visitor-dashboard/workspace/`。经典版入口保留。
- 每名销售使用单独账号。账号以小写字母开头，长度 3 至 24 个字符，支持数字、点、下划线和短横线。显示名称使用业务代号。临时密码随机生成或手工设置，至少 14 位且有 5 种不同字符。通过单独的受控渠道交付。首次登录或管理员重置后，15 分钟内要修改密码，此时不展示询盘。
- 销售会话和管理员会话分表。密码使用带独立盐的 scrypt 存储。修改密码、重置、停用都会清除该销售的会话。停用还需要处理未结任务。重启账号不会恢复被清除的会话。同一浏览器切换身份或退出后，其他面板页会清屏并核验当前账号。
- 每次最多选择 100 条主单，接收人按未结主单数排序。负责人文字与权限分开，只有明确分配的账号获得记录。转交后接收人能读到当前摘要、报价和实收，原销售不能再通过接口读取。销售看不到其他账号、历史版本、访客轨迹、IP、全站导出和 Google 连接。需要合并到另一主单时，先收回原分配。
- 版本冲突时整批拒绝。先复制未保存的业务摘要，刷新后核对最新负责人和版本，再决定如何保存。不要把个人信息、聊天记录、收件人或联系方式写入摘要。
- 核对当天任务可先看「到期处理」，再看「待分配」和停用账号交接提醒。团队清单默认隐藏已识别的内部、测试和疑似爬虫记录。白名单纠正在访客分析完成。导出跟随当前筛选，不包含备注、金额、IP 和浏览器编号。

## 服务端准备

沿用原 `VISITOR_DASHBOARD_PASSWORD`、`VISITOR_DATABASE_URL` 或 `VISITOR_DATABASE_POSTGRES_URL`、`PUBLIC_VISITOR_DASHBOARD=true`。不要在预览环境接入正式数据库。先部署到隔离环境，使用独立测试账号验证。已有功能无需 Google 授权也能运行。

Google 数据源可逐个接入。需要一个由站点所有者管理的 Google Cloud 项目及网站应用类型的 OAuth 客户端。只启用要使用的 Google Analytics Data API、Google Search Console API 或 Gmail API。核对使用范围、Google 授权用户名单和应用验证状态。Gmail 读取属于受限权限，是否需要应用审核或安全评估取决于应用和使用方式，正式启用前应在对应项目内核实。建议接入专用业务收件箱。

| 变量 | 用途 |
| --- | --- |
| `VISITOR_GOOGLE_CLIENT_ID` | 站点 OAuth 客户端 ID |
| `VISITOR_GOOGLE_CLIENT_SECRET` | 仅服务器可读的客户端密钥 |
| `VISITOR_GOOGLE_TOKEN_KEY` | 独立生成的 32 字节随机值，编码为 64 位十六进制。在受控密钥库中备份。更换后须重连，不能用网站密码替代 |
| `VISITOR_REFRESH_SECRET` | 可选。仅用于已获准的后台服务触发，使用独立高熵随机密钥，至少 32 位。没有配置时拒绝调用 |

正式回调网址为 `https://www.tyuanwaterproof.com/api/visitor-google/`，末尾包含斜线。非生产机构建仅额外允许 HTTPS 的 localhost 或 127.0.0.1，端口以数据连接页显示为准。OAuth 请求使用单次状态、当前管理员会话、10 分钟有效期和 PKCE。服务端用 AES-256-GCM 保存刷新令牌，绑定来源与目标。应用仅向固定 Google 域名请求，避免记录回调查询串、Cookie、Authorization、响应正文和消息内容。

## Google 接入与验收

1. 管理员登录后进入「数据连接」。GA4 填数字资源 ID，不能填 G- 开头的衡量 ID。GSC 选择与授权账号一致的天元域名资源或网址前缀。Gmail 填实际接收转发邮件的账号主地址，面板会向 Google 核对。分别授权，可以选择不同账号。
2. 第一次同步前核实确实选中授权目标。授权范围为 analytics.readonly、webmasters.readonly、gmail.readonly。授权后可手动刷新。正常状态下，管理员打开面板或保持可见时，每 10 分钟检查待运行任务。GA4 和 GSC 的更新间隔为 12 小时，Gmail 为 10 分钟。多标签页通过数据库租约互斥，手动重试至少间隔 30 秒。错误只显示类别，保留上一次结果。
3. 无人打开页面时，可由已有受控后台服务向 `POST /api/visitor-refresh/` 传入 `Authorization: Bearer <独立服务密钥>`。每次只处理到期来源，返回尝试和失败数量，未授权返回 401。前端登录不能代替服务密钥。本次不注册线上定时任务，也不修改现有账号环境。
4. 首次或手动拉取截至 UTC 当日之前第 3 天的最近 56 个来源日。后续回读近期已报日期并补齐间隔，单次最多覆盖上述 56 天。更早缺口须回看原平台。存储按来源、资源和日期去重，日报约保留 400 天，运行日志约 90 天。旧资源数据不会混入新资源。若本次某日无结果而之前有数，沿用并标记。缺报、时区变化或质量提示会限制环比和 SEO 填入。
5. 在 GA4 数据源中对照资源时区、会话数、互动会话和浏览次数。在 GSC 选择相同网址资源、网页搜索、太平洋时间、已确定的日期数据。整站与页面分开取数，网页明细受来源限制。URL 不保留查询字符串和片段。点击率用总点击除以总展现，平均排名按展现加权。单页路径对照按语言分开，业务数按联系时间和人工指定产品汇总主单，合并记录去重。三者无法证明单次点击产生了某个订单。
6. Gmail 仅搜索最近 30 天、未人工判定的待核实表单与邮件编号，每轮最多 48 条，优先从未检查的记录。表单检查 Formspree 发件地址、签名与正文里的 Inquiry Reference。新邮件链接不再添加编号，无法按编号自动匹配，请按时间和询价内容人工核实。旧版直接邮件检查站点收件地址、发件验证及主题末尾完整编号。邮件时间须在联系前 5 分钟至后 7 天内。已发送、草稿、回信、废纸篓、编号不唯一、验证不符、内部或异常访问不自动确认。多封匹配进入复核，垃圾箱单列为已过滤。自动核对不改销售阶段、归属、金额或有效性。后续人工推翻结果会阻止重复自动覆盖。
7. 首次使用时，以已有合法测试记录核实收件逻辑。没有可核对的邮件时保持待核实。未匹配不能推断没收到。WhatsApp、早期缺失编号、转发引起的签名或格式变化、Formspree 后台过滤仍需人工核实。面板不持久化邮箱正文、附件、主题和 Gmail 消息 ID。
8. 断开会删除站内保存的授权凭据，保留业务记录和已保存报表。如需完全撤销，在相应 Google 账号安全设置中移除站点应用。共享 OAuth 客户端时，撤销前先核对是否影响其他已连来源。

## CSV 与历史数据

同步报表可选最近 7、14、28 天或在保存期内自选 1 至 90 天。按已有数据的末日回看近 28 天，或选择最近一个日历完整的自然月。选择器只查询已经存下的记录，无法补出首次接入前没有同步的日期。起止日按各自平台统计，首末日之间也可能缺报。上期取紧邻的相同天数。整站总数和页面明细独立读取，无法识别的着陆页或明细行数限制仍标注，整站数据完整时可继续对比。页面数据引用仍要核对质量。

导入 CSV 后也可在该文件的起止日期内自选区间，并对照有数据的上期。选择「整个文件」还原。切换回同步报表会清掉本次 CSV 数据。

「GA4 与搜索」支持只在浏览器内试读 UTF-8 CSV，单个文件不超过 2 MB、400 天。数据按日期单行汇总。GSC 图表列包含日期、点击次数、展示、排名。GA4 表包含 Date、Sessions、Engaged sessions、Views。只读本机文件，不写入数据库。重复日期、列数不齐或无效数量会被拒绝。历史 GA4 快照继续保留在原面板。

## 验收和回退

- Node 24 环境中安装锁定依赖。无生产变量的测试副本执行 `npm run test:visitor`、`npm run check`、`npm --ignore-scripts run build`。数据库测试使用内存 PostgreSQL。自测 Google 接口使用模拟返回。生产授权、线上收件与定时运行必须另行核验。
- 建表由 `scripts/init-visitor-dashboard.mjs` 在原有事务内追加 `scripts/visitor-workspace.sql`，重复执行不重建用户。生产首次升级在同库内保留 `visitor_before_v4`，只保存原联系和主单相关字段。同库快照不能替代独立备份。升级前在授权的数据库管理环境核实可恢复备份，不复制用户密码或令牌到验收包。
- 验收时用两个销售账号验证跨账号、跨标签页、转交、停用和改密。核实 V3 接口仅管理员可访问。测试冲突分配、重复导入、缺失天、撤销授权和重试。上线后仅做同期间只读复核，不发送测试询盘。
- 如需回退，先停用后台触发，记录最后成功时间并断开授权。在获准环境恢复上一版应用，保留新表和后续业务版本。回退期间停止分配及销售编辑，管理员核对修改记录。不要整表覆盖新收件和新跟进。恢复 V4 后重新核对账号归属和授权。

## 开发参考

- [Google OAuth 网站授权](https://developers.google.com/identity/protocols/oauth2/web-server)
- [GA4 报告接口](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) 与 [报告质量和时区信息](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/ResponseMetaData)
- [GSC 网页搜索查询](https://developers.google.com/webmaster-tools/v1/searchanalytics/query)
- [Gmail 授权范围](https://developers.google.com/workspace/gmail/api/auth/scopes)、[邮件列表](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list) 与 [邮件读取](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get)
- [OWASP 密码存储建议](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet/)
