# LobeHub 自用分支

本分支以官方 `v2.3.10` 为基线（2026-12-21 由 `v2.3.9` 升级）。`origin` 指向 `time-and-fate/lobehub`，`upstream` 指向官方仓库。自用开发和发布使用 `self-use` 分支；升级上游版本时先验证，再合并到此分支。

当前已验证镜像（`v2.3.10` 基线，2026-12-21）：

- [通过的构建、验证与发布记录](https://github.com/time-and-fate/lobehub/actions/runs/50701423322)
- 镜像源码提交：`e446f9e587e391637249c5118ecaae78a1389d3b`，后续文档修改未重建此镜像。
- 固定镜像：`ghcr.io/time-and-fate/lobehub@sha256:10d09e4d0c2fa6f35b089b3878abf70ae7c2247aad3da33b9a037655de3ad428`
- 当前自用标签：`self-use`、`2.3.10-self`、`sha-e446f9e587e3`，均指向上述 digest；已用空的 Docker 配置验证匿名完整拉取。

上一个已验证镜像（`v2.3.9` 基线，2026-12-13，保留用于回退）：

- [验证记录](https://github.com/time-and-fate/lobehub/actions/runs/49115373935)
- 镜像源码提交：`0ac6c8f0a1b48bed493a9c853fe9782a4851ce6f`
- 固定镜像：`ghcr.io/time-and-fate/lobehub@sha256:f6f5a9ffa02404189c5833a8b01ccd8ed5738a0817935a6aac10a9f8b540881d`，标签 `2.3.9-self` 仍指向它。

## 构建和发布

推送代码到 `self-use`，或在 Actions 中手动运行 **Publish self-use image**。流程只构建 `linux/amd64`，用自动生成的 `GITHUB_TOKEN` 发布到 `ghcr.io/time-and-fate/lobehub`，无需配置 Docker Hub 凭据。

构建容器限制为 2 核、14 GiB 内存，内存与 swap 总上限为 18 GiB，BuildKit 并发为 1，Rust 构建线程为 2；hosted runner 额外建立 4 GiB swap。构建开始前检查资源，完成后打印资源使用并停止构建器。中间层缓存使用同一镜像仓库的 `buildcache-amd64` 标签。

每次构建先发布独立候选标签，例如 `2.3.10-self.<运行编号>.<尝试次数>`。检查镜像产物后，使用临时 ParadeDB 和 Redis 启动应用，验证空数据库迁移、HTTP 页面入口和匿名认证 API。只有通过检查的候选才更新 `self-use`、`<版本>-self` 和 `sha-<源码提交>` 标签；上一版本的 `<版本>-self` 标签保留在原镜像上，可用于回退。

产物检查覆盖服务端入口、数据库迁移、文件解析 worker 及同目录的网页转 Markdown、PDF 导出、无头编辑器 worker、SPA、全文搜索维护脚本、S3 孤儿文件清理脚本和系统 ffmpeg。

验证使用独立测试密钥及有效的测试存储配置，仅检查启动和上述接口，不执行对象存储上传或真实模型请求。数据库就绪检查使用 TCP，避开初始化期间仅提供 Unix socket 的临时进程。

Actions 摘要会提供 `ghcr.io/time-and-fate/lobehub@sha256:...`。部署时优先固定这个 digest；同一个源码提交重新构建，依赖或基础镜像变化仍可能导致镜像不同。

仅修改验证脚本或需要重试候选镜像时，可手动运行 **Verify existing self-use image**，填入已构建的完整 digest 引用。它重用该镜像执行相同检查，通过后再更新自用标签，标签中的源码 SHA 取自镜像本身。

合并前试用某个开发分支时，在 Actions 里对该分支手动运行 **Publish self-use image**。它同样构建并验证该提交，但只发布 `sha-<源码提交>` 和 `preview-<分支名>`（分支名里的 `/` 换成 `-`）两个标签，不改动 `self-use` 和 `<版本>-self`。

上游目前关闭 pnpm lockfile，基础镜像和部分依赖也未完全固定。本流程保留该基线行为，因此尚不保证重新构建产物可复现。正式长期维护时需要另行冻结并验证构建输入。

## 首次设置 GHCR 可见性

GitHub 新建的 container package 默认是私有的，公开源码仓库不会自动使镜像公开。首次发布后，进入该 package 的 **Package settings → Change visibility → Public**，即可让 NAS 匿名拉取。GitHub 目前不支持将已公开的 package 改回私有。

当前 `ghcr.io/time-and-fate/lobehub` 已可公开拉取，本次已用空的 Docker 登录配置验证完整下载。

## 自用产品改动：手动模式

自用分支从手动模式（`feat/manual-mode`）开始包含产品改动，与上游行为有三处不同：

- **手动模式**。只把用户显式打开的工具提供给模型：网页浏览、记忆、知识库、附件处理这几项能力工具，按需打开的图片和视频生成，以及用户启用的 MCP。它不自动发现或激活工具，不使用执行环境（不绑定设备，也不用沙箱），因此没有审批模式和工作目录。
- **搜索解耦**。“网页浏览”是 LobeHub 的工具；“模型内置搜索”是模型或服务商自带的联网搜索。两者在工具列表里各占一行，是独立的开关，可以同时打开；上游是二选一。
- **新助理默认手动模式**。界面新建的助理初始为手动模式，网页浏览默认关闭。市场安装的助理、副本、外部 CLI 代理和各类内置代理不受影响。

### 模式开关和工具开关在哪里

同一个“工具模式”开关（手动 | 智能）出现在四个位置，在哪里切换都对整个助理生效：

- **高级参数**：会话输入框的 `+` → 高级参数，“代理高级设置”的第一行是“运行模式”。2.3.9 的“智能 / 对话”开关就在这里。
- **工作面板的“工具”页**：会话输入框的 `+` → 工具，或会话右上角的工作面板按钮。顶部是模式开关和一句说明；手动模式下把已启用、已禁用的工具分两组列出，每一行的“…”菜单可以启用、禁用，并打开这个工具的设置。
- **助理设置的“工具与连接”页**：顶部是模式开关；手动模式下把所有可以打开的工具列成带开关的行。
- **首页输入框**：选中手动模式的助理后，`+` 旁边多一个工具按钮，弹层与工作面板的“工具”页内容相同。

会话页右侧的概览卡片在手动模式下写明“手动模式”，并带一个“工具”入口。

几点说明：

- 存量助理不变。2.3.9 及以前设为“对话模式”的助理按手动模式运行，不改数据库。
- 手动模式下，MCP 工具仍保留函数名、描述、参数和专用指令。模型不再收到只列连接器名称和工具数量的自动介绍。
- 手动模式下，图片、视频和音频附件按当前话题模型的原生输入能力检查。旧配置缺少的媒体能力会沿用同一服务商、同一模型的内置值。自定义模型可以在服务商的模型配置中勾选“支持音频识别”，前提是所用接口确实支持音频输入。
- 聊天中选择、粘贴或拖入文件时会提示哪些媒体无法添加，其他文件仍可上传。视频上传上限为每个文件 100 MiB。智能模式下直接引用本机路径的文件不经过上传流程。
- 手动模式下记忆默认只读，可以在记忆这一行的设置里改成读写。
- “模型内置搜索”一行只在模型或服务商自带搜索时出现。搜索关不掉的模型（搜索实现为 `internal`），这一行显示为打开且不能修改；网页浏览仍可以单独关闭。
- 模型不支持工具调用时，手动模式的“工具”页和首页弹层照常打开，并提示当前模型不支持工具调用。
- 手动模式没有子助手：高级参数里的“子助手模型”一行只在智能模式显示，`@` 提及其他助理也不会生效。用 `/` 选中的技能仍会作为提示词注入。
- 手动模式由助理配置里的 `toolMode: 'chat'` 和 `enableAgentMode: false` 标记，没有数据库结构变更。把助理切回“智能”即恢复上游行为；搜索解耦没有开关。
- 桌面版需要用同一分支重新构建才有这些界面。旧版桌面端连接新服务端时，读写对话模式标记的方式与手动模式一致。

## NAS 部署

NAS 的 Compose、`.env`、密钥和数据保存在源码仓库以外，不上传 GitHub，也不传入 CI。构建镜像无需 NAS 的密钥。

当前采用单文件方案：直接将原 Compose 中 `lobe`、`fts-search-reindex`、`fts-search-sync` 的 `image` 改成同一个已验证镜像，平时继续使用原来的 Compose 命令。用户已完成该切换并反馈初步可用。

```sh
docker compose pull lobe
docker compose up -d --no-deps lobe
```

例如使用 `ghcr.io/time-and-fate/lobehub:2.3.10-self` 可以跟进这个基线上的后续发布；使用完整 digest 可以固定到特定产物。

本地 workspace 的 `deploy/compose.self-use.yml` 仅覆盖应用镜像，可与原文件叠加，默认固定本次已验证 digest，也可用 `LOBE_IMAGE` 选择其他已验证镜像。启用全文搜索重建或同步时，相应服务也使用同一镜像。

将覆盖文件复制到 NAS 原部署目录后执行：

```sh
docker compose -f docker-compose.yml -f compose.self-use.yml config --quiet
docker compose -f docker-compose.yml -f compose.self-use.yml pull lobe
docker compose -f docker-compose.yml -f compose.self-use.yml up -d --no-deps lobe
```

切换前备份数据库和对象存储，并保留原密钥。启动器会自动迁移数据库；跨版本回退还需要匹配的数据备份。CI 的空数据库检查不替代 NAS 旧数据兼容性、上传、登录和真实模型请求验证。

从 `2.3.9-self` 升级到 `2.3.10-self` 时，首次启动会执行 0242 到 0249 共 8 个数据库迁移，并有一次助理文档的运行时迁移。上游在这一版移除了对话模式：原来是对话模式的助理会按智能模式运行，并在有在线设备时被路由到设备执行。

升级上游版本带来的产品行为变化以上游发布说明为准，自用分支自己的产品行为见上面“自用产品改动”一节。运行记录和镜像摘要作为发布验证依据。

## Linux 桌面自用构建

2026-12-13 已发布 Linux x64 基线桌面版 **2.3.9-self.desktop.4.1**，包含本机 Arch 重新打包所需的配方修正：

- [安装包、portable 包和 PKGBUILD](https://github.com/time-and-fate/lobehub/releases/tag/desktop-v2.3.9-self.desktop.4.1)
- [通过的构建、启动检查和发布记录](https://github.com/time-and-fate/lobehub/actions/runs/49123050687)
- 产物源码提交：`7795aa43aa3ae339546373d20ae1a10d0f644053`。

**Build self-use desktop Linux** 工作流独立于 NAS 镜像发布，仅手动触发，目标为 Arch 本机所用的 Linux x86-64。它不需要官方 Cloud 私有仓库、NAS 的配置或桌面账户信息。

2026-12-22 从 `feat/manual-mode`（`v2.3.10` 基线加手动模式改动，当时未合并进 `self-use`）构建了桌面预览版 **2.3.10-self.desktop.5.1**：

- [安装包、portable 包和 PKGBUILD](https://github.com/time-and-fate/lobehub/releases/tag/desktop-v2.3.10-self.desktop.5.1)
- [通过的构建、启动检查和发布记录](https://github.com/time-and-fate/lobehub/actions/runs/50963402294)
- 产物源码提交：`dd26e2ae80842b3d6f9a2d3d0b5cca7e41041ce5`。

2.3.10 的桌面构建比 2.3.9 多了原生依赖 `node-datachannel` 和两个额外的 Vite 构建。这次构建的内存峰值仍是 13 GiB 的上限，没有 OOM，但触发限额回收的次数是 2.3.9 那次的两倍，下次构建前宜调高上限。

这个工作流可以在任何带它的分支上手动运行，生成带 `self.desktop` 后缀的版本。合并前试用开发分支时直接对它运行：发布的标题带 `(preview)`，发布说明和 `build-info.json` 写明来源分支和提交。构建容器限制为 2 核、13 GiB 内存、内存加 swap 17 GiB；使用 Node 24.16.0、Bun 1.4.5，以及仓库声明的 pnpm。根项目和桌面独立 workspace 分别安装依赖，桌面安装使用已提交的 lockfile。

流程先构建 Linux x64 `.deb`，再在全新配置目录中启动打包后的程序，检查 `app://renderer` 页面、可见内容并截图。通过后才发布到本 fork 的 GitHub prerelease。发布资产包括：

- Linux x64 `.deb`，用于与现有 AUR 方式一致的重新打包。
- portable `.tar.gz`，可解压运行。
- 本地 `PKGBUILD`，已填入该版本的下载地址和 SHA-256。
- `SHA256SUMS`、`build-info.json`、许可证和图标。

Arch 配方使用 `lobehub-desktop-self-use-bin` 包名，与官方 AUR 包声明冲突；应用名称、安装路径和 profile 身份沿用基线。配方和 portable 包均移除 Debian 更新 marker，由包管理方式负责整包更新。Core OTA 未配置 feed 和公钥。本流程不向公共 AUR 提交，也不自动替换本机安装。

2.3.9 的包已在 Arch 本机用发布的原始 PKGBUILD 生成 `2.3.9_self.desktop.4.1-1` 安装包，归档路径、root 归属、程序与启动链接检查通过，并于 2026-12-14 安装。2026-12-22 的预览版同样生成了 `2.3.10_self.desktop.5.1-1` 安装包，检查通过，并在不联网、不读取现有配置目录的隔离环境里用全新配置目录试启动通过；该包尚未安装。

下载对应版本的 `PKGBUILD` 后，可在独立目录执行 `makepkg` 生成 Arch 包，再自行决定何时安装。初次验证或与已有程序并存运行时，应使用独立 profile；启动检查不代表 NAS 登录、旧桌面数据和真实模型请求已验证。跨版本升级前先备份桌面数据目录 `~/.config/LobeHub`：新版本第一次启动可能改写其中的本地数据，旧版本不一定还能读取。
