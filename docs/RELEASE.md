# Qwen4-35B-ME-Launcher 发布流程

当前版本：`1.1.2`

## 发布包边界

GitHub Release 的控制面包只包含运行管理界面所需的小文件：

- WebUI、本机请求边界模块与帮助词条
- 启动、停止、快捷方式与路径脚本
- 使用文档、快速构建指南、许可证与署名
- 单元测试和小型诊断脚本

发布包明确排除：

- `.gguf`、`.strata`、`.basalt`、`.safetensors` 等权重
- LoRA、视觉投影和用户自行下载的模型
- 运行日志、`state.json`、`settings.json`、PID、测试截图和 benchmark 结果
- 根目录的 `WEIGHT-ORDER.txt` 预约订单
- `.env`、令牌、密钥、配置备份和使用记录
- llama.cpp、Basalt、Strata、CUDA、Python 或 Node.js 安装目录

发布 ZIP 不下载或捆绑模型、推理引擎及其安装器。环境要求和安装入口见
[REQUIREMENTS.md](./REQUIREMENTS.md) 与 [QUICK-BUILD.md](./QUICK-BUILD.md)。

## 推荐目录

```text
D:\AI\
  Models\
    Qwen4-35B-ME-Launcher\       <- 控制面或源码解压到这里
      Qwen4-35B-ME-Launcher.cmd
      README.md / AGENTS.md / LICENSE.md
      config\
      docs\
      scripts\
      tools\
      webui\
  Strata\
  Basalt\
  Unsloth\
```

脚本根据自身目录寻找同级环境，因此整个 `AI` 目录可以换盘符或移动。布局不同
时使用 `QWEN_AI_ROOT`、`STRATA_ROOT`、`BASALT_ROOT` 等环境变量，完整列表见
[LAUNCHER.md](./LAUNCHER.md)。

## 提交前检查

在干净克隆中检查，不要把真实模型目录、日志或私有配置放进仓库：

```powershell
git status --short
git diff --check

Set-Location .\webui
npm test
node --check .\server.js
node --check .\security.js
Set-Location ..

powershell -NoProfile -ExecutionPolicy Bypass `
  -File .\scripts\start-control.ps1 -ValidateOnly
```

确认目标是新项目或已配置好的 GitHub remote，再提交：

```powershell
git remote -v
git status --short
git add <逐项确认过的文件>
git diff --cached --check
git diff --cached --stat
git commit -m "release: v1.1.2"
```

不要使用 `git add -A` 代替发布审查。尤其不要暂存 `.env`、密钥、PID、日志、
浏览器状态、模型目录、`dist/` 或私人笔记。`.gitignore` 只是最后一道防护，
不是检查凭据是否存在的替代品。

## 构建发布包

构建脚本只从干净的 `HEAD` 生成源码归档，并在发现权重、运行产物、密钥类文件
或私有配置被跟踪时停止：

```powershell
git status --short
powershell -NoProfile -ExecutionPolicy Bypass `
  -File .\tools\build-release.ps1
```

输出位于被忽略的 `dist\`：

```text
dist\
  Qwen4-35B-ME-Launcher-1.1.2.zip
  Qwen4-35B-ME-Launcher-1.1.2.zip.sha256.txt
  release-manifest.json
```

核对归档、清单中的提交号和 SHA-256：

```powershell
Get-Content .\dist\release-manifest.json -Raw
Get-FileHash -Algorithm SHA256 .\dist\Qwen4-35B-ME-Launcher-1.1.2.zip
Get-Content .\dist\Qwen4-35B-ME-Launcher-1.1.2.zip.sha256.txt
```

再次检查 ZIP 内没有权重、日志、状态、密钥或临时文件。若对外修改过已发布的
1.1.2，应提升 `config/VERSION`、`webui/package.json` 和发布说明中的版本号后重新构建。

## 发布到 GitHub

1. 创建 GitHub 仓库并设置 `origin`；推送前再次核对作者、remote 和提交内容。
2. 推送 `main`，不要顺手推送私人检查点或实验分支。
3. 创建与版本一致的 `v1.1.2` 标签。
4. 在 GitHub Release 中附加 ZIP、`.sha256.txt` 和
   `release-manifest.json`。`dist\` 被 `.gitignore` 忽略是有意设计，不要为了
   上传附件而把整个构建目录提交进源码。
5. Release 说明应写明这是 Windows x64 控制面技术预览，不包含模型权重或引擎，
   并列出已验证示例机和已知限制。

## 新机器安装顺序

1. 按 `REQUIREMENTS.md` 安装系统依赖。
2. 解压控制面到 `AI\Models\Qwen4-35B-ME-Launcher`。
3. 按 `QUICK-BUILD.md` 安装选定引擎并单独下载模型。
4. 运行 `scripts\create-shortcuts.ps1` 或直接运行
   `Qwen4-35B-ME-Launcher.cmd`。
5. 打开 `http://127.0.0.1:8890/`，检查方案、自检与性能指示器。

默认管理地址只允许本机回环访问。不要把 `QWEN_WEBUI_HOST` 改为 `0.0.0.0`
或局域网地址；需要远程使用时，请自行增加经过认证的安全隧道或反向代理。
Host / Origin 严格校验与 12 位 API Key 均可在 WebUI 的可选安全设置中调整，
具体行为见 [SECURITY.md](./SECURITY.md)。
