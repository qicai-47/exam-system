# Docker 安装与下载加速教程

> 整理日期：2026-12-27
>
> 主要对象：这台 Windows 电脑，以及本仓库 `exam-system` 的 Docker Compose 环境。
>
> 主路线：**启用 WSL 2 → 安装 Docker Desktop → 配置镜像加速 → 启动项目**。
> 如果目标是 Linux 服务器，直接看[附录 A](#附录-alinux-服务器安装-docker-engine)。

这份教程只做整理，**没有替你安装软件、修改系统配置或启动容器**。文中命令需要你在本机执行；涉及管理员权限、重启和 BIOS 的地方已单独标注。

## 0. 先看结论：哪里慢，就用什么办法

| 卡在哪里 | 首选办法 | 说明 |
| --- | --- | --- |
| WSL 2 运行时下载慢 | `wsl --install --no-distribution`；慢时改用 `--web-download` 或官方 MSI | 只装 WSL 运行时，不下载 Ubuntu；不要用第三方重打包的 WSL |
| Docker Desktop 安装包下载慢 | 官方直链、Microsoft Store 或 `winget` | Docker Desktop 没有可靠的国内官方下载镜像；不要下载来路不明的“绿色版/汉化版” |
| `docker pull` 超时或很慢 | 在 Docker Desktop 配置 `registry-mirrors` | 只加速 Docker Hub（`docker.io`）；公共第三方源会限流或失效，不要一次塞十个地址 |
| 构建时 Maven / npm 下载慢 | 本项目已经配好阿里云 Maven 和 npmmirror | 不用重复配置；见第 5 节 |
| Linux 上装 Docker Engine 慢 | 把 `apt` 的 Docker 软件源换成阿里云或清华镜像 | 这是“安装包源”，不是“拉取镜像的仓库源”，见附录 A |
| Docker Compose 下载慢 | 不单独下载 | Docker Desktop 和 Linux 的 `docker-compose-plugin` 已自带 Compose v2 |

**这台电脑的只读探测结果（2026-12-27）：**

- 系统为 Windows NT 10.0.26300、AMD64；没有找到 `docker` 命令；`wsl.exe` 存在，但 WSL 运行时尚未安装。
- 官方 Docker Desktop 安装包直链可访问，`Content-Length` 约为 619.7 MB。
- `registry-1.docker.io` 直连超时或拒绝连接；下面列出的三个公共镜像加速端点都能快速响应，返回 `401`，这是要求鉴权的正常响应。
- 阿里云、清华的 Docker CE 软件源元数据可访问；中科大 Docker CE 的 GPG 地址本次返回 `403`，所以附录没有把它列为可用项。

网络可达性会随运营商、时段和校园网策略变化，以上只是整理时的快照，不代表长期可用或实际下载速度。

---

## 1. 先选路线，别重复安装

| 你要装在哪里 | 推荐装什么 | 说明 |
| --- | --- | --- |
| 这台 Windows 电脑 | **Docker Desktop for Windows + WSL 2 后端** | 本教程主路线；装好后有 `docker` 和 `docker compose` |
| Ubuntu 云服务器 | **Docker Engine + Compose 插件** | 不装桌面版，见附录 A；其他发行版参考 Docker 官方对应文档 |
| 想用 WSL 里的 Ubuntu 开发 | 仍然先装 Docker Desktop | 装完可在 Docker Desktop 中开启对应 WSL 发行版的集成；**不要再在 Ubuntu 里单独装一套 Docker Engine**，两者会冲突 |
| macOS | Docker Desktop 或其他兼容方案 | 镜像加速的配置思路相同，本文不展开安装 |

本项目用的是 Linux 容器。装好 Docker Desktop 后保持默认的 **Linux containers** 模式即可，不需要 Windows containers。

### 安装前检查

1. **Windows 版本**：按 `Win + R`，输入 `winver`。Docker 官方当前要求 Windows 11 23H2（内部版本 22631）或更高，或不低于 Windows 10 22H2（19045）的 Pro / Enterprise / Education；Windows Server 不在 Docker Desktop 支持范围内。这台机器的内部版本高于上述下限，若你用的是 Insider 预览版，以实际兼容性为准。
2. **内存**：Docker 官方最低要求 8 GB；本仓库首次构建要同时处理 Maven、Node 和数据库镜像，建议 16 GB，并给 C 盘留出至少约 10 GB 可用空间。
3. **硬件虚拟化**：打开“任务管理器 → 性能 → CPU”，确认“虚拟化”为“已启用”。若已禁用，重启进入 BIOS/UEFI，开启 Intel 的 **Intel Virtualization Technology（VT-x）** 或 AMD 的 **SVM Mode / AMD-V**。如果这台 Windows 本身运行在虚拟机里，还需宿主机开启嵌套虚拟化。

> 本次只读探测没有权限读取 `Win32_Processor`，因此虚拟化是否已开启需要你在任务管理器里确认。

---

## 2. 第一步：安装 WSL 2 运行时

WSL 2 是 Docker Desktop 默认且推荐的后端。**Docker Desktop 不要求安装 Ubuntu 等发行版**，所以这里只安装 WSL 运行时，不额外下载 Ubuntu。

### 2.1 正常安装

在开始菜单搜索 **PowerShell**，右键选择 **以管理员身份运行**，然后执行：

```powershell
wsl --install --no-distribution
```

按提示重启电脑。重启后，在**管理员 PowerShell** 中执行：

```powershell
wsl --update
wsl --version
```

要看到具体的 WSL 版本、内核版本等信息；Docker Desktop 要求 **WSL 2.1.5 或更高**，建议直接保持最新。`wsl --update` 如果提示已是最新版本即可。

### 2.2 下载慢或卡在 Store 时

WSL 的两条官方获取通道是 Microsoft Store 和 GitHub。哪条快就用哪条：

```powershell
# 还没装 WSL 时：从互联网下载最新 WSL，不走 Microsoft Store
wsl --install --no-distribution --web-download

# WSL 已经存在时：更新也改为从 GitHub 下载
wsl --update --web-download
```

若两条命令都长时间没进展，到微软官方的 [WSL GitHub Releases](https://github.com/microsoft/WSL/releases) 下载最新稳定版的 x64 `.msi`（这台电脑是 AMD64），双击安装，然后再执行 `wsl --update` 和 `wsl --version`。

> 对系统组件，没有值得默认信任的国内“WSL 镜像站”。GitHub 慢时请换网络、用合规代理或错峰重试，不建议使用来源不明的系统安装包。若使用其他渠道拿到了安装包，至少检查文件的数字签名和发布方。

### 2.3 备用：手动启用 Windows 功能

如果命令提示 WSL 或虚拟机平台未启用，管理员 PowerShell 可执行：

```powershell
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
```

**重启 Windows**，然后执行：

```powershell
wsl --update
wsl --set-default-version 2
wsl --version
```

如果报 `0x80370102` 或“虚拟机无法启动”，优先检查第 1 节的硬件虚拟化和嵌套虚拟化，而不是继续换镜像源。

---

## 3. 第二步：安装并启动 Docker Desktop

### 3.1 获取安装包

| 渠道 | 命令或地址 | 说明 |
| --- | --- | --- |
| 官方直链（推荐） | <https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe> | 本次探测约 619.7 MB；浏览器支持断点续传，网络差时可用支持续传的下载工具 |
| Microsoft Store | 在 Store 搜索 **Docker Desktop**，或打开[官方商店页面](https://apps.microsoft.com/detail/xp8cbj40xlbwkx) | 走 Microsoft 的分发通道，网络表现可能与直链不同；后续更新由 Store 管理 |
| `winget`（若可用） | `winget install --exact --id Docker.DockerDesktop --accept-source-agreements --accept-package-agreements` | 仍然从 Docker 官方地址下载；`winget` 不存在或命令失败就直接用前两种 |

**下载慢时的处理顺序：**先试官方直链 + 断点续传 → 再试 Microsoft Store 或 `winget` → 换时间段重试。Docker Desktop 安装包没有 Docker 官方维护的中国大陆镜像源；网上所谓“国内高速下载”多是第三方网盘或自建转存，不建议用于系统级软件。

下载后建议核对一下。当前下载目录中的文件名是 `Docker Desktop Installer.exe`：

```powershell
Get-FileHash '.\Docker Desktop Installer.exe' -Algorithm SHA256

Get-AuthenticodeSignature '.\Docker Desktop Installer.exe' |
  Select-Object Status, @{ n = 'Signer'; e = { $_.SignerCertificate.Subject } }
```

将 SHA-256 值与 [Docker Desktop Release Notes](https://docs.docker.com/desktop/release-notes/) 中对应 Windows 版本的 `checksum` 对比；数字签名状态应为 `Valid`，签名者应为 Docker 公司。对不上就不要运行。

### 3.2 装到哪个盘：WSL 运行时和数据盘分开看

WSL 有三部分，位置策略不同：

| 部分 | 默认位置 | 能否/是否应该换盘 |
| --- | --- | --- |
| WSL 运行时（MSIX 系统组件） | 系统盘 C: 的 Windows 应用目录 | 由 Windows 安装的系统组件，本身不大，**不需要为它单独选盘** |
| Docker Desktop 程序 | 当前用户安装：`%LOCALAPPDATA%\Programs\DockerDesktop` | 程序本体不大，C 盘够用就放默认位置 |
| Docker 的 WSL 2 数据盘（镜像、容器、构建缓存，**最占空间**） | `%LOCALAPPDATA%\Docker\wsl` | 可在首次安装时通过 `--wsl-default-data-root` 指到空间更大的盘 |

本机整理时的可用空间：**C: 约 89.6 GB，D: 约 506.6 GB**（均为 NTFS）。当前没有管理员权限读取物理磁盘介质类型，请你在“任务管理器 → 性能 → 磁盘”确认 D: 是 SSD 还是机械硬盘：

- **D: 是 SSD**（很多电脑的 C、D 只是同一块 SSD 的两个分区）：建议把 Docker 的 WSL 数据盘放到 `D:\Docker\wsl`，空间更充足。
- **D: 是机械硬盘**：数据库、镜像解压和构建都很吃随机 I/O，建议仍放在 C: 或另一块 SSD，别为了容量牺牲使用体验。

Docker Desktop 不需要额外安装 Ubuntu。如果以后还要装 Ubuntu 发行版，可在安装时用微软的 `--location` 参数指定目录，例如 `wsl --install -d Ubuntu --location D:\WSL\Ubuntu`；这与 Docker Desktop 的数据目录是两回事。

### 3.3 安装

1. 双击 `Docker Desktop Installer.exe`。
2. 安装模式选择 **per-user（仅为当前用户安装）**。这是 Docker 当前推荐的方式，不需要管理员权限，更新也无需管理员权限，对绝大多数本地开发足够。
3. 配置页选择 **WSL 2** 作为后端；新版安装器可能直接列出 `WSL 2` / `Docker VMM` 等选项，这里选 WSL 2。
4. 按向导完成；若要求注销或重启，按提示操作。

也可以用命令行完成**当前用户安装**（会表示你接受 Docker 订阅协议；不接受就回到图形界面自行阅读）。若按上一节把 Docker 数据盘放在 D:，用下面这条：

```powershell
New-Item -ItemType Directory -Force 'D:\Docker\wsl' | Out-Null
Start-Process '.\Docker Desktop Installer.exe' -Wait -ArgumentList 'install', '--user', '--accept-license', '--backend=wsl-2', '--wsl-default-data-root=D:\Docker\wsl'
```

如果决定放 C: 或 D: 是机械硬盘，去掉 `--wsl-default-data-root` 及上一行创建目录的命令即可。该参数只影响之后的 WSL 数据位置；如果 Docker Desktop 已经装好，不建议直接手动剪切它的虚拟磁盘，可在应用设置中修改位置，或备份数据后重新安装。当前这台机器还没安装，正好可以在首次安装时决定。

> 许可提醒：Docker Desktop 对个人使用、教育、非商业开源项目及符合规模条件的小企业通常免费；大型企业商业使用需要付费订阅。是否属于免费场景以 [Docker 官方条款](https://www.docker.com/legal/docker-subscription-service-agreement/)为准。

### 3.4 首次启动并确认引擎可用

从开始菜单启动 **Docker Desktop**，接受协议，按界面提示完成初始设置。登录账号是可选的；只拉取公共镜像通常可以先跳过登录。等待左下角或托盘提示 Engine 正在运行。

**新开一个 PowerShell 窗口**（安装前的旧终端可能没有刷新 PATH），执行：

```powershell
docker version
docker compose version
```

`docker version` 应同时显示 `Client` 和 `Server` 两部分；`docker compose version` 应显示 Docker Compose v2 的版本。只看到 Client、提示管道不存在或找不到命令时，先看第 6 节，不要急着装别的组件。

---

## 4. 第三步：配置镜像加速（`registry-mirrors`）

建议先配好加速，再执行 `hello-world`，否则第一次拉取可能直接超时。Docker Desktop 的仓库镜像配置位于 `C:\Users\<你的用户名>\.docker\daemon.json`。

### 4.1 在 Docker Desktop 中配置

1. 打开 Docker Desktop → **Settings**（新版在左侧栏，旧版是右上角齿轮）。
2. 进入 **Docker Engine**。
3. 在右侧 JSON 中**合并**下面这个顶层键，不要覆盖已有且不相关的配置：

```json
{
  "registry-mirrors": [
    "https://docker.1ms.run",
    "https://docker.m.daocloud.io"
  ]
}
```

4. 点击 **Apply & Restart**，等待 Docker 引擎重启完成。

JSON 不能有注释和尾随逗号。如果配置文件原本为空，直接使用上面的内容即可；如果已有 `builder`、`experimental` 等键，只加入 `"registry-mirrors": [...]` 这一项。**不要修改 `%APPDATA%\Docker\settings-store.json` 来配镜像源**，那是 Docker Desktop 应用设置，不是 Docker 引擎配置。

### 4.2 可选的公共加速源

下面的地址是**第三方社区/商业服务，不是 Docker 官方镜像**。它们只适合加速公共镜像的临时开发场景；服务条款、限流、白名单和可用性都可能随时变化。

| 地址 | 服务 | 使用前注意 |
| --- | --- | --- |
| `https://docker.1ms.run` | 毫秒镜像 | 有免费入口，也有付费服务；规则以 [1ms.run 配置说明](https://1ms.run/guide/desktop)为准 |
| `https://docker.m.daocloud.io` | DaoCloud 公共镜像服务 | 项目地址见 [DaoCloud/public-image-mirror](https://github.com/DaoCloud/public-image-mirror)；有白名单和限流，部分镜像可能未收录 |
| `https://docker.xuanyuan.me` | 轩辕镜像免费体验入口 | 只加速 Docker Hub，免费入口限流较严；适合临时试，不适合 CI、批量拉取或生产 |

**选择建议：**

- 上面 JSON 里放前两个作为互备即可，不要同时写很多；一个地址报错或很慢时，换另一个或调整顺序。
- 本机在整理时对三个地址的 `/v2/` 都收到了快速 `401` 响应；这只说明端点当前可达，不代表每个镜像都有缓存或下载一定快。
- **HTTPS 已经可用时，不要配置 `insecure-registries`，也不要使用明文 HTTP 地址。** 拉取私有镜像、公司镜像或敏感业务镜像时，应使用公司认可的镜像代理、云厂商付费/专属加速或自建代理缓存，不要经过来路不明的公共免费源。
- 对团队或长期项目，更稳的做法是把基础镜像同步到自己的私有仓库，或自建 Harbor 等代理缓存；公共免费源只当开发期的备选。

### 4.3 一份流传很广的旧清单：逐项核对（2026-12-27）

网上和聊天里常见的旧清单往往一次列十几个地址，但其中相当一部分早已停服、只对特定云内网开放，或者根本不是 Docker Hub 加速器。本机实测如下：

| 旧地址 | 本机探测结果 | 结论 |
| --- | --- | --- |
| `https://registry.docker-cn.com` | 超时 | 不用 |
| `http://hub-mirror.c.163.com` | 域名解析失败；同时是明文 HTTP | 不用 |
| `https://dockerhub.azk8s.cn` | HTTP 403 | 不用 |
| `https://mirror.ccs.tencentyun.com` | 本机域名解析失败；它面向腾讯云内网主机 | 家用/本机不配 |
| `https://registry.cn-hangzhou.aliyuncs.com` | 返回 401，但它是阿里云镜像仓库地址，不是 Docker Hub 代理 | 不放进 `registry-mirrors` |
| `https://docker.mirrors.ustc.edu.cn` | 域名解析失败 | 不用 |
| `https://docker.m.daocloud.io` | 401，正常鉴权挑战；端点可达 | **保留** |
| `https://noohub.ru` | 连接被拒绝 | 不用 |
| `https://huecker.io` | 超时 | 不用 |
| `https://dockerhub.timeweb.cloud` | 超时 | 不用 |
| 补充测试：`https://docker.1ms.run` | 401，正常鉴权挑战；端点可达 | **保留为第一项** |
| 补充测试：`https://docker.xuanyuan.me` | 401，正常鉴权挑战；端点可达 | 仅作临时备选，未写入默认配置 |

另外，旧清单里 `docker.m.daocloud.io` 后面带尾随逗号，直接粘贴会得到非法 JSON。上面任何 401 都只表示服务在要求令牌，不等于“能用且快”；最终以 Docker 安装后的真实 `docker pull` 为准。不要把这一整份旧清单原样塞进 `daemon.json`，失效地址只会增加等待和排错噪音。

### 4.4 验证是否生效

```powershell
# 应输出包含上面地址的 JSON 数组
docker info --format '{{json .RegistryConfig.Mirrors}}'

# 也可以看普通 docker info 输出中的 Registry Mirrors 一节
docker info | Select-String -Pattern 'Registry Mirrors' -Context 0,4
```

然后拉取并运行最小的测试镜像：

```powershell
docker pull hello-world
docker run --rm hello-world
```

看到 `Hello from Docker!` 就表示 Docker 引擎和镜像拉取都正常。第一次通过某个镜像源拉取时，镜像源自己也要回源下载，可能比后续命中缓存慢一些。

### 4.5 它不能解决什么

- `registry-mirrors` **只对 Docker Hub（`docker.io`）生效**，包括 `postgres:16-alpine` 这类官方镜像短名。它不会自动加速 `ghcr.io/...`、`quay.io/...`、`registry.k8s.io/...` 等带其他域名前缀的镜像。本仓库用到的五个基础镜像都在 Docker Hub 上，所以这项配置能覆盖它们。
- 如果不想用镜像源，或某个镜像源暂时没缓存，可以临时用该源的前缀拉取再改回标准标签。例如：

```powershell
docker pull docker.m.daocloud.io/library/hello-world:latest
docker tag docker.m.daocloud.io/library/hello-world:latest hello-world:latest
```

- 不要用 `docker search` 能否成功来判断加速是否生效；部分镜像源不支持搜索接口，直接以 `docker info` 和实际 `docker pull` 为准。

> 不想手改 JSON 的话，可使用[附录 B](#附录-b合并-daemonjson-的-powershell-脚本)中会备份、会保留其他键的脚本。

---

## 5. 第四步：用 Docker Compose 启动本仓库

做完上面几节，Docker 本身就已安装完成。下面用本项目做一次真实校验。项目里已有 [`docker-compose.yml`](../docker-compose.yml) 和 [`docs/deployment.md`](deployment.md)，这一节只是把与安装、网络相关的步骤串起来。

### 5.1 检查 `.env`

仓库根目录**已经有 `.env`**（它在 `.gitignore` 中），不要用模板覆盖它，也不要把内容发到聊天或提交到 Git。请自行确认至少这些项不是示例占位值：

```dotenv
DB_USERNAME=exam
DB_PASSWORD=换成你自己的强密码
APP_ADMIN_USERNAME=admin
APP_ADMIN_PASSWORD=换成你自己的强密码
FRONTEND_PORT=8080
```

数据库名默认 `exam`，`APP_SEED_DEMO` 默认 `false`，这些不影响首次启动。只有本地演示需要演示账号时，才把 `APP_SEED_DEMO` 改为 `true`，生产环境不要开启。

### 5.2 启动并验证

在项目根目录打开 **PowerShell**，执行：

```powershell
cd D:\Projects\exam-system

# 只校验 Compose 与环境变量替换，不启动容器、不打印密码
docker compose config --quiet

# 第一次会拉取基础镜像并构建前后端，耗时取决于网络和机器性能
docker compose up --build -d

# 查看状态；backend、frontend 等最终应显示 running / healthy
docker compose ps
```

等待后端完成数据库迁移和启动。若刚启动时暂时失败，等一会重试健康检查：

```powershell
Invoke-RestMethod http://localhost:8080/api/health | ConvertTo-Json -Compress
```

预期返回：

```json
{"status":"UP","db":"UP"}
```

然后浏览器访问 <http://localhost:8080>。管理员账号来自 `.env` 的 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD`。

### 5.3 首次构建的下载都走哪里

项目会用到五个 Docker Hub 基础镜像：

```text
maven:3.9-eclipse-temurin-21
eclipse-temurin:21-jre
node:22-alpine
nginx:1.27-alpine
postgres:16-alpine
```

它们走第 4 节的 `registry-mirrors`。构建阶段的依赖下载已经由项目自身处理，不需要再改 Dockerfile：

- 后端 Maven 使用 [`backend/docker-maven-settings.xml`](../backend/docker-maven-settings.xml) 中的阿里云公共仓库；
- 前端 npm 使用 [`frontend/Dockerfile`](../frontend/Dockerfile) 默认的 `https://registry.npmmirror.com`。

如果 Maven 或 npm 仍慢，先确认网络能访问对应镜像站、构建日志停在哪一步；这属于依赖源问题，不是换 Docker Hub 加速地址能解决的。

### 5.4 常用启停命令

```powershell
docker compose logs -f backend     # 跟踪后端日志，Ctrl+C 退出日志查看
docker compose stop                # 停止容器，保留容器和数据库卷
docker compose down                # 停止并删除容器/网络，保留数据库卷
docker compose down -v             # 连同数据库卷一起删除，会清空数据，慎用
docker compose up --build -d       # 改代码后重新构建并启动
```

---

## 6. 常见问题速查

| 现象 | 原因与处理 |
| --- | --- |
| `docker : 无法将“docker”项识别为...` | Docker Desktop 没启动，或当前终端还是安装前开的。先启动 Docker Desktop，等引擎就绪，再新开 PowerShell；仍不行就重启 Docker Desktop 或重新运行安装器 |
| `open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified` | Docker 引擎没运行或还在启动。启动 Docker Desktop 并等待状态变为 Running；确认托盘菜单是 **Switch to Linux containers**（当前是 Linux 容器） |
| WSL 报 `0x80370102` / “虚拟机无法启动” | BIOS/UEFI 没开 VT-x/AMD-V/SVM，或虚拟机里没开嵌套虚拟化；也可能是 Windows 功能没启用。按第 1、2 节检查 |
| `wsl --install` 长时间卡住、Store 下载失败 | 改用 `wsl --install --no-distribution --web-download`；已有 WSL 时用 `wsl --update --web-download`；都不行再试官方 MSI |
| `docker pull` 报 `Client.Timeout exceeded`、`TLS handshake timeout`、`context deadline exceeded` | 当前镜像源太慢或不可达。先确认 `docker info --format '{{json .RegistryConfig.Mirrors}}'` 里有你配置的地址；换另一个源、调整顺序，保存后 Apply & Restart 再试 |
| `429 Too Many Requests` 或 `toomanyrequests` | 被镜像源或 Docker Hub 限流。暂停连续重试，换一个源，或登录自己的 Docker Hub 账号（只对 Docker Hub 自身的限额可能有帮助）；不要靠反复并发拉取解决 |
| 直接访问某个源的 `/v2/` 得到 `401 Unauthorized` | 正常的匿名鉴权挑战，不等于镜像源坏了。以 `docker pull` 的实际结果为准，不要因此配置 HTTP 或 `insecure-registries` |
| `manifest unknown`、`no matching manifest for windows/amd64` | 前者多为标签写错或镜像源缓存不完整；后者要检查是否切到了 Windows containers。本项目的镜像都是 Linux 镜像，托盘菜单切回 Linux containers |
| Docker Engine 页保存时报 JSON 解析错误 | 多半是注释、尾随逗号或复制漏了括号。恢复备份或改成合法 JSON；`docker info` 不会在引擎未启动时给出帮助，先看 Docker Desktop 的 Apply 错误提示 |
| 启动 Compose 提示 `Set DB_PASSWORD in .env` | 环境变量缺失，不是 Docker 安装问题；补全根目录 `.env` 的必需字段 |
| `Bind for 0.0.0.0:8080 failed: port is already allocated` | 8080 被占用。在根目录 `.env` 把 `FRONTEND_PORT` 改为比如 `8081`，再执行 `docker compose up -d`，访问 <http://localhost:8081> |
| 打开页面是 502 或健康检查连不上 | 后端还在启动或迁移。运行 `docker compose ps` 和 `docker compose logs -f backend` 查看；等 `/api/health` 返回 `UP` 后再试 |

排查时最有用的两条命令：

```powershell
docker info --format '{{json .RegistryConfig.Mirrors}}'
docker compose ps
```

如果误改了 `daemon.json`，可以在 `%USERPROFILE%\.docker\` 中找到附录 B 脚本留下的 `daemon.json.bak-*`（或你自己手动做的备份）。退出 Docker Desktop 后把它复制回 `daemon.json`，再重启 Docker Desktop。

---

## 附录 A：Linux 服务器安装 Docker Engine

> 这一节只针对在 Ubuntu 服务器上安装原生 Docker Engine；这台 Windows 电脑不需要执行。下面以 Ubuntu 22.04 / 24.04 / 26.04 的 amd64 为例，使用 `apt` 软件源；命令会自动读取系统的版本代号。

如果服务器上曾装过 `docker.io`、旧版 `docker-compose`、`containerd`、`runc` 等冲突包，先按 [Docker 官方 Ubuntu 安装文档](https://docs.docker.com/engine/install/ubuntu/)的 “Uninstall old versions” 清理。不要轻信 `curl ... | sh` 一类一键脚本；生产环境优先用软件包仓库安装，便于审计和升级。

### A.1 添加阿里云 Docker CE 软件源

```bash
sudo apt update
sudo apt install -y ca-certificates curl gnupg

sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://mirrors.aliyun.com/docker-ce/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# 可选但推荐：核对 Docker 官方仓库的密钥指纹
gpg --show-keys --with-fingerprint /etc/apt/keyrings/docker.asc
# 应包含：9DC8 5822 9FC7 DD38 854A E2D8 8D81 803C 0EBF CD88
```

然后写入 Docker 官方当前使用的 DEB822 格式软件源：

```bash
sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://mirrors.aliyun.com/docker-ce/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

**换清华源：**把上面 GPG 下载地址和 `URIs` 中的 `mirrors.aliyun.com` 都换成 `mirrors.tuna.tsinghua.edu.cn`，其余不变。两处要一起换，不要只换一个。若服务器在海外或直连 Docker 官方很快，也可以使用官方 `download.docker.com/linux/ubuntu`。

> 注意区分：`mirrors.aliyun.com/docker-ce/...` 是**安装 Docker 引擎的软件包源**；`registry-mirrors` 才是加速**拉取容器镜像**的仓库源。两者不是一回事。

### A.2 让当前用户免 `sudo` 运行 Docker（可选）

```bash
sudo usermod -aG docker "$USER"
```

退出 SSH 再重新登录后生效（或者只在当前终端执行 `newgrp docker`）。`docker` 组等同于 root 级别的主机权限，只把可信用户加入。

### A.3 给 Linux 的 Docker 配置镜像加速

先查看 `/etc/docker/daemon.json` 是否已有内容。**已有内容就必须合并，不能直接覆盖。** 如果是新文件，可以写成：

```json
{
  "registry-mirrors": [
    "https://docker.1ms.run",
    "https://docker.m.daocloud.io"
  ]
}
```

例如先确保文件存在，再用 `sudoedit` 编辑：

```bash
sudo mkdir -p /etc/docker
sudo touch /etc/docker/daemon.json
sudoedit /etc/docker/daemon.json
```

保存后重启并验证（如果还没做 A.2，下面的 `docker` 命令前也要加 `sudo`）：

```bash
sudo systemctl restart docker
docker info --format '{{json .RegistryConfig.Mirrors}}'
docker pull hello-world
docker run --rm hello-world
```

与 Windows 一样，公共免费加速地址只建议作为备选。云厂商的加速器通常有范围限制：例如腾讯云内网地址、阿里云 ACR 镜像加速器只适合对应的云内网/ECS，且阿里云官方已说明其 ACR 镜像加速停止同步最新镜像，非阿里云 ECS 访问会返回 403，不能当作本机通用加速源。生产环境应使用自己的镜像仓库/代理缓存，或把基础镜像同步进云厂商私有仓库。

### A.4 在 Linux 上启动项目

进入项目根目录，确认 `.env` 中的密码已换成强密码，然后执行与 Windows 相同的命令，不需要 `sudo`（若没做 A.2 则前面加 `sudo`）：

```bash
docker compose up --build -d
docker compose ps
curl -fsS http://localhost:8080/api/health
```

Docker Engine 的 `registry-mirrors` 与此处相同的 JSON 键同样只对 Docker Hub 生效。

---

## 附录 B：合并 `daemon.json` 的 PowerShell 脚本

如果你已经改过 `daemon.json`，或担心手改 JSON 破坏已有键，可使用下面这段。它会先备份，再只添加/覆盖顶层的 `registry-mirrors`，保留其它配置，并输出不带 BOM 的 UTF-8 JSON。

**使用时机：**先从托盘退出 Docker Desktop，然后把下面整段粘贴到 Windows PowerShell 5.1 或 PowerShell 7 运行；运行完重新启动 Docker Desktop。服务器上的 `/etc/docker/daemon.json` 不要用这个 Windows 路径的脚本。

```powershell
$ErrorActionPreference = 'Stop'
$path = Join-Path $env:USERPROFILE '.docker\daemon.json'
$dir = Split-Path -Parent $path
New-Item -ItemType Directory -Force -Path $dir | Out-Null

if (Test-Path -LiteralPath $path) {
    $raw = [System.IO.File]::ReadAllText($path).TrimStart([char]0xFEFF)
    $backup = "$path.bak-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    Copy-Item -LiteralPath $path -Destination $backup
    Write-Host "Backed up to: $backup"
} else {
    $raw = '{}'
}

if ([string]::IsNullOrWhiteSpace($raw)) { $raw = '{}' }
$config = $raw | ConvertFrom-Json
$config | Add-Member -NotePropertyName 'registry-mirrors' -NotePropertyValue @(
    'https://docker.1ms.run',
    'https://docker.m.daocloud.io'
) -Force

$json = ($config | ConvertTo-Json -Depth 100) + [Environment]::NewLine
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($path, $json, $utf8NoBom)
Write-Host "Updated: $path"
Get-Content -Raw -Encoding UTF8 $path
```

脚本假设原文件是合法的 JSON 对象。若 `ConvertFrom-Json` 报错，脚本会在写入前停止，原文件不会被覆盖；此时先修好原 JSON，或复制备份恢复。运行完先重新启动 Docker Desktop，再用第 4.4 节的命令验证。

---

## 附录 C：参考资料

以下链接的访问与核对日期为 2026-12-27。官方文档优先；第三方加速服务的状态和规则以其站点为准。

- Docker：[Install Docker Desktop on Windows](https://docs.docker.com/desktop/setup/install/windows-install/)（系统要求、安装模式、命令行参数、许可证提示）
- Docker：[Docker Desktop WSL 2 backend on Windows](https://docs.docker.com/desktop/features/wsl/)（不要求特定 Linux 发行版、WSL 版本要求）
- Docker：[Change your Docker Desktop settings](https://docs.docker.com/desktop/settings-and-maintenance/settings/)（Docker Engine 标签页和 `daemon.json` 路径）
- Docker：[Mirror the Docker Hub library](https://docs.docker.com/docker-hub/image-library/mirror/)（`registry-mirrors` 的含义与代理缓存背景）
- Docker：[Install Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- Microsoft：[如何使用 WSL 在 Windows 上安装 Linux](https://learn.microsoft.com/zh-cn/windows/wsl/install)、[WSL 的基本命令](https://learn.microsoft.com/zh-cn/windows/wsl/basic-commands)、[旧版 WSL 的手动安装步骤](https://learn.microsoft.com/zh-cn/windows/wsl/install-manual)
- 阿里云：[配置 ACR 镜像加速器加速 Docker 官方镜像拉取](https://help.aliyun.com/zh/acr/user-guide/accelerate-the-pulls-of-docker-official-images)（已停止同步最新镜像、仅限个人开发、非 ECS 返回 403 的说明）
- 第三方公共服务：[毫秒镜像 Docker Desktop 配置说明](https://1ms.run/guide/desktop)、[DaoCloud public-image-mirror](https://github.com/DaoCloud/public-image-mirror)、[轩辕镜像说明](https://blog.xuanyuan.me/archives/2499)
- 本仓库：[Docker Compose 配置](../docker-compose.yml)、[部署与运行说明](deployment.md)、[后端 Dockerfile](../backend/Dockerfile)、[前端 Dockerfile](../frontend/Dockerfile)
