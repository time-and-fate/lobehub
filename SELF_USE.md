# NAS 自用分支

本分支以官方 `v2.3.9` 为基线。`origin` 指向 `time-and-fate/lobehub`，`upstream` 指向官方仓库。自用开发和发布使用 `self-use` 分支；升级上游版本时先验证，再合并到此分支。

2026-12-13 已完成首个镜像的构建、隔离启动检查、标签发布和匿名 Docker 拉取验证。

- [通过的验证记录](https://github.com/time-and-fate/lobehub/actions/runs/49115373935)
- 镜像源码提交：`0ac6c8f0a1b48bed493a9c853fe9782a4851ce6f`，后续验证脚本与文档修改未重建此镜像。
- 固定镜像：`ghcr.io/time-and-fate/lobehub@sha256:f6f5a9ffa02404189c5833a8b01ccd8ed5738a0817935a6aac10a9f8b540881d`
- 当前自用标签：`self-use`、`2.3.9-self`，均指向上述 digest。

## 构建和发布

推送代码到 `self-use`，或在 Actions 中手动运行 **Publish self-use image**。流程只构建 `linux/amd64`，用自动生成的 `GITHUB_TOKEN` 发布到 `ghcr.io/time-and-fate/lobehub`，无需配置 Docker Hub 凭据。

构建容器限制为 2 核、14 GiB 内存，内存与 swap 总上限为 18 GiB，BuildKit 并发为 1，Rust 构建线程为 2；hosted runner 额外建立 4 GiB swap。构建开始前检查资源，完成后打印资源使用并停止构建器。中间层缓存使用同一镜像仓库的 `buildcache-amd64` 标签。

每次构建先发布独立候选标签，例如 `2.3.9-self.1.1`。检查镜像产物后，使用临时 ParadeDB 和 Redis 启动应用，验证空数据库迁移、HTTP 页面入口和匿名认证 API。只有通过检查的候选才更新 `self-use`、`2.3.9-self` 和 `sha-<源码提交>` 标签。

验证使用独立测试密钥及有效的测试存储配置，仅检查启动和上述接口，不执行对象存储上传或真实模型请求。数据库就绪检查使用 TCP，避开初始化期间仅提供 Unix socket 的临时进程。

Actions 摘要会提供 `ghcr.io/time-and-fate/lobehub@sha256:...`。部署时优先固定这个 digest；同一个源码提交重新构建，依赖或基础镜像变化仍可能导致镜像不同。

仅修改验证脚本或需要重试候选镜像时，可手动运行 **Verify existing self-use image**，填入已构建的完整 digest 引用。它重用该镜像执行相同检查，通过后再更新自用标签，标签中的源码 SHA 取自镜像本身。

上游目前关闭 pnpm lockfile，基础镜像和部分依赖也未完全固定。本流程保留该基线行为，因此尚不保证重新构建产物可复现。正式长期维护时需要另行冻结并验证构建输入。

## 首次设置 GHCR 可见性

GitHub 新建的 container package 默认是私有的，公开源码仓库不会自动使镜像公开。首次发布后，进入该 package 的 **Package settings → Change visibility → Public**，即可让 NAS 匿名拉取。GitHub 目前不支持将已公开的 package 改回私有。

当前 `ghcr.io/time-and-fate/lobehub` 已可公开拉取，本次已用空的 Docker 登录配置验证完整下载。

## NAS 部署

NAS 的 Compose、`.env`、密钥和数据保存在源码仓库以外，不上传 GitHub，也不传入 CI。运行时继续使用现有配置；构建镜像无需 NAS 的密钥。

本地 workspace 的 `deploy/compose.self-use.yml` 仅覆盖应用镜像，可与原文件叠加，默认固定本次已验证 digest，也可用 `LOBE_IMAGE` 选择其他已验证镜像。启用全文搜索重建或同步时，相应服务也使用同一镜像。

将覆盖文件复制到 NAS 原部署目录后执行：

```sh
docker compose -f docker-compose.yml -f compose.self-use.yml config --quiet
docker compose -f docker-compose.yml -f compose.self-use.yml pull lobe
docker compose -f docker-compose.yml -f compose.self-use.yml up -d --no-deps lobe
```

切换前备份数据库和对象存储，并保留原密钥。启动器会自动迁移数据库；跨版本回退还需要匹配的数据备份。CI 的空数据库检查不替代 NAS 旧数据兼容性、上传、登录和真实模型请求验证。

这次是构建与发布工具链变更，没有修改产品行为，因此不另行创建产品 acceptance 报告。运行记录和镜像摘要作为发布验证依据。
