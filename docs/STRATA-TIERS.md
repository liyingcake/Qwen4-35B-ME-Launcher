# Strata Qwen4 档位说明

来源：
https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata

## 一张表看懂

| 档位 | 下载大小 | 官方目标显卡 | 平均专家精度 | 与原版同词率 | 原版高置信词被改变 | 推荐用途 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Compact | 11.49 GB | 12 GB | 2.13 bit | 89.288% | 3.69% | 小显存、极限压缩 |
| Balanced | 22.64 GB | 24 GB | 4.85 bit | 96.788% | 0.13% | 24 GB 显卡的质量/速度平衡 |
| Ultra | 28.08 GB | 32 GB | 6.21 bit | 97.622% | 0.04% | 32 GB 以上，尽量接近原版 |

这不是普通 uniform GGUF。每个 `.strata` pack 里已经包含模型主干和 10,240 个专家，
Strata 会根据显存容量把常用专家放在 GPU，把其余专家留在内存或 SSD。
“目标显卡”是达到最佳性能所需的显存，不是最低启动门槛；所有档位都能从 6 GB
显卡开始，空间越少越依赖 CPU/SSD，速度越慢。

## 必须额外准备的 lookup 表

三个 pack 都不能单独运行，必须选一个：

| 文件 | 大小 | 显存占用 | 说明 |
| --- | ---: | ---: | --- |
| `Qwen4-35B-A3B-PLE-Q4.gguf` | 11.52 GB | 不占 | 更省内存/硬盘 |
| `Qwen4-35B-A3B-PLE-Q8_0.gguf` | 21.76 GB | 不占 | 示例机 64 GB 内存，优先此版 |

这个表是 Qwen4 的 per-layer n-gram lookup 表，放在内存或 SSD，不进入显存。

## 可选文件

| 文件 | 大小 | 作用 |
| --- | ---: | --- |
| `Qwen4-35B-A3B-MTP.strata` | 0.38 GB | 草稿解码，提高生成速度 |
| `Qwen4-35B-A3B-Vision.strata` | 0.89 GB | 读图片 |
| `Qwen4-35B-A3B-Loop.safetensors` | 0.15 GB | 第二轮推理扩展；会让速度下降，默认不启用 |

## 示例机建议

RTX 5090 Laptop 24 GB：

1. 示例机实测首选是 Strata 固定 KV 的 IQ3_XXS 方案：`--kv int8`、
   `--kv-resident 20480`、11.5 GiB Pinned RAM、DFlash2 与 CPU 视觉。
   512K 每槽、2 并行实测可同时解码，Pelican SVG 解码约 386–408 tok/s。
2. Balanced + K8V4 是原厂 pack 的平衡路线，适合格式保真和原厂参数对照；
   示例机长上下文实测约 17.7 tok/s，明显慢于上面的固定 KV 方案。当前
   `--kv-resident` 与 K8V4 不兼容，因此不要把两者硬拼在一起。
3. 每槽 512K、2 并行时，K8V4 的 KV 缓存按每槽 8,160 bytes/token
   粗略计算约每槽 4.0 GiB。Balanced 加上视觉等文件时，应预留专家换入换出
   的空间。
4. Ultra 质量更高，但 28.08 GB 本身已大于 24 GB，会增加专家换入换出，
   更适合追求质量而不是最低延迟的场景。
5. Compact 只有在需要把大部分专家常驻 12 GB 显卡时才有意义；示例机没有必要
   默认使用。

K8V4 是 Strata 原生支持的 KV 格式：K 使用 int8，V 使用旋转 4-bit；
官方测得每 token 8,160 bytes。它不是 llama.cpp 的 `--cache-type-k q8_0`
别名，在 Strata 启动参数中可以直接使用：

```text
--kv k8v4
```
