# 小显存分支审阅与合并记录

审阅对象：

```text
D:\AI\Models\Qwen4-35B-ME-Launcher\Qwen4小显存改分支
```

分支来自一台 RTX 5060 Laptop 8 GB / 31 GB RAM 示例机器。主版本先建立了
Git 基线 `707dbc4`，随后只移植实现清楚的通用能力，没有整份覆盖主版本。

## 已采纳

### 1. 下划线帮助系统

新增：

```text
webui/public/help/help.js
webui/public/help/help.css
webui/public/help/terms.zh-CN.json
```

- 绿色虚线词悬停约 0.35 秒或点击打开说明
- 指针移开后保留约 3 秒
- 词条内可以继续嵌套打开其他词条
- 整条父子窗口链共享一个关闭计时器；进入任意一级都会取消关闭，
  只有完全移出所有帮助词和弹窗后才开始 3 秒倒计时
- 每条标明“官方文档 / 使用经验 / 推测”
- 当前含 53 个词条，覆盖显存、内存、KV、PLE、专家、投机、上下文、量化、权重路径与 AI 接管等

### 2. 可保存参数预设

“快速方案”顶部新增“保存当前参数为预设”。

- 保存完整运行参数和高级参数
- 最多保留 30 个本地预设
- 显示为虚线卡片，可一键应用或单独删除
- 使用 localStorage，不上传服务器

### 3. Basalt 高级参数

新增四组可折叠参数：

- 显存：`vram-reserve-mib`、`kv-resident`、`min-free-vram-mib`
- 内存：`ram-reserve-mib`、`resident-budget-gib`、检查点与挂起对话预算
- 磁盘/IO：`ple-io`、`ple-inflight`、`ple-row-cache`、磁盘队列、`stall-seconds`
- 吞吐：`drafter`、`spec`、`fit-max-tokens`

留空表示自动。高级覆盖在资源方案之后应用，因此同名参数以高级值为准。

示例机实测高级覆盖能进入最终命令并成功启动，测试后已恢复自动配置。

### 4. 推理档位与预算

采纳：

```text
off = 0
low = 16K
medium = 32K
high / xhigh / max = 64K
```

Basalt 同时传 `--reasoning-effort` 和 `--reasoning-budget-tokens`。
llama.cpp 和 Strata 不认识 `medium` / `max` 标签，会分别映射到它们支持的
`high` / `xhigh`，避免下拉框选项导致启动失败。

### 5. KV 选项

Basalt 增加：

- `nvfp4`
- `q4_0`
- `k8v5`（实验）

这些选项只允许 Basalt；Strata/llama.cpp 选择时会在前后端拒绝或退回 int8。

### 6. 8 GB 实机经验

- Basalt 8G 档默认改为 `--expert-cache auto`
- 固定 1024 槽在桌面已经占用部分显存时可能被拒绝；auto 能按当前空闲显存适配
- WebUI 仍可填 512、768、1024、1536、2048 等自定义硬限制
- 新增 `ISTA · 8G 显存 / 32G 内存`，使用 `--cpu-moe`，把路由专家留在内存

### 7. 启动可靠性

- 支持 `AI\Models\Qwen4-35B-ME-Launcher` 和
  `AI\Qwen4-35B-ME-Launcher` 两种目录布局
- Node 不在 PATH 时尝试常见安装目录
- 旧 WebUI 已经退出时，从 `webui/state.json` 恢复上次模型配置

### 8. 只显示可用

快速方案和权重区域可隐藏未安装项目，状态保存在 localStorage。

### 9. 可调刷新周期

遥测刷新可选 `0.5 / 1 / 2 / 5 / 10` 秒，默认 0.5 秒并存入 localStorage。
刷新采用“上次请求完成后再等待”的递归方式，不会重叠；正在编辑的参数不会被
周期状态回填覆盖。

## 未直接合并

- 不覆盖主版本的 `server.js` / `index.html`：主版本已有聊天器、30 题测试、
  性能追踪和更完整的路径配置，直接覆盖会丢功能。
- 不复制分支的日志、截图、权重副本和历史测试产物。
- 不把分支的 8 GB 实测数字当作 24 GB 主版本结论；只保留为小显存参数依据。
- 不默认固定 `expert-cache 1024`；真实 8 GB 桌面环境下 auto 更稳。
- 不把 `medium` / `max` 原样传给不支持这些标签的 llama.cpp/Strata。

## 分支中值得继续观察

- `bench-context.ps1` / `bench-deep-context.ps1` 的大海捞针方法
- `bench-modes.ps1` 对 standard、DFlash2、thinking、cpu-moe 的横向比较
- `LOCAL-SETUP.md` 记录的 8 GB 长上下文实测：128K/256K/512K/800K 均能起，
  预填充从约 4.6K 降到 624 tok/s
- 长输出任务给足 `max_tokens`，生成图片/SVG 时优先关闭或降低 thinking

这些脚本依赖分支自己的测试目录和历史产物，后续可按主版本测试接口重新实现，
不适合直接整目录搬入。
