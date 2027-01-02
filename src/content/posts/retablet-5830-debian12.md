---
title: 把 2013 年的老平板刷成 Debian 12：Dell Venue 8 Pro 5830 复活记（附 ReTablet 工具）
date: 2027-01-02
category: notes
description: 一台吃灰的 Win10 平板，32 位 UEFI、缺固件的 Wi-Fi、随机死机的 Bay Trail——把每个坑修好刷成 Debian 12，再做了一套中文触摸工具 ReTablet 开源。
tags: [Debian, Linux, 老设备复活, Bay Trail, ReTablet]
draft: false
---

![封面：小平板、企鹅和 U 盘](/images/retablet/cover.png)

抽屉里有一台 **Dell Venue 8 Pro 5830**——2013 年的 Windows 平板，Atom Z3740D、2GB 内存、32GB eMMC，当年出厂 Win 8.1，后来升到 Win10，再后来就一直在抽屉里吃灰。与其让它烂在里面，不如刷成一台能用的轻量 Linux 小电脑：火车上改表格、看 PDF、SSH 回家里的机器。

刷完的效果：

![Dell Venue 8 Pro 5830 上的 Debian XFCE 深色桌面](/images/retablet/venue-5830.webp)

*实机截图 · ReTablet 深色主题 + 底部应用栏*

整个过程最难的不是装系统，而是 **Bay Trail 这一代平板的硬件适配**。这台机器上的坑，我按顺序列一遍。

## 先认清这台机器（决定成败）

| 项目 | 情况 |
| --- | --- |
| CPU | 64 位 Atom Z3740D，4 核（Bay Trail-T） |
| **UEFI** | **只有 32 位 UEFI** → 普通 64 位 ISO 直接黑屏 |
| Wi-Fi | Atheros AR6004 hw3.0，**Debian 官方固件包里没有它的固件**，要手动补 + 调参，否则约 37 分钟断线一次 |
| 蓝牙 | AR3002，芯片内置 ROM，需要补 SSDT 表才能正常上电 |
| 音频 | Bay Trail SST，新内核 + UCM 可用，但要折腾 |
| 已知死机 | 深层 C-state 随机死机 → 内核参数 `intel_idle.max_cstate=1` |
| microSD | 不能启动，只能当数据盘 |

关键结论：**Debian 12.15 的 amd64 netinst ISO 还带着 `bootia32.efi`（32 位 UEFI 引导器）**，安装器会自动装 `grub-efi-ia32`。别用更新的 ISO，那些已经删掉这个文件了，选了 U 盘只会黑屏回到 Boot Menu。

## 刷机六步

![六步流程图](/images/retablet/flow.png)

**① 在 Windows 里做准备**：备份数据、关 BitLocker、关快速启动、把 BIOS 升到 A16（Dell 官网 `5830A16.EXE`，报错就先复制到本地再管理员运行）。

**② 做启动 U 盘**：下载 `debian-12.15.0-amd64-netinst.iso`，`dd` 或 Etcher 写入。

**③ 硬件**：micro-USB OTG 转接头 + USB Hub + 键盘 + U 盘 + 2A 充电器。

![需要准备的东西：平板、OTG 转接头、Hub、键盘、U 盘、充电器](/images/retablet/kit.png)

**④ 进 BIOS / 启动菜单**：先关机，再按组合键开机。

![开机按键：音量下+电源进 BIOS，音量上+电源进启动菜单](/images/retablet/keys.png)

BIOS 里把 **Secure Boot 设为 Disabled**；启动菜单选 `UEFI: 你的U盘`。

**⑤ 安装**：图形安装器全程中文。分区只要两块：

![分区示意：EFI 512MB + ext4 约 28GB，不建 swap](/images/retablet/partition.png)

`EFI` 512MB（FAT32）+ `/` ext4 剩余全部。**不建 swap 分区**，2GB 内存用 zram 顶。tasksel 里取消 GNOME、勾 **XFCE** + SSH server。

**⑥ 收尾**：重启拔 U 盘，进入系统。

## 修硬件（这台机器的大头）

### Wi-Fi：补固件 + 治断线

`firmware-atheros` 只有 hw1.2/hw1.3，没有这台机器要的 **hw3.0**。手动放两个文件进 `/lib/firmware/ath6k/AR6004/hw3.0/`（`fw-5.bin` + `bdata.bin`，后者从 Dell Windows 驱动包里解出来最稳），然后：

```bash
# 驱动自愈 + 正确 regdom + 关 MAC 随机化（AR6004 不支持）
echo 'options ath6kl_core recovery_enable=1 heart_beat_poll=2000' | sudo tee /etc/modprobe.d/ath6kl.conf
echo 'options cfg80211 ieee80211_regdom=CN' | sudo tee /etc/modprobe.d/cfg80211-regdom.conf
printf '[device]\nwifi.scan-rand-mac-address=no\n' | sudo tee /etc/NetworkManager/conf.d/30-no-mac-rand.conf
```

再装社区调参脚本，把 `disconnect_timeout` 从 10 改到 60、关掉固件背景扫描——37 分钟断线一次的问题就消失了（仓库 [ramonvanraaij/dell-venue-8-pro](https://github.com/ramonvanraaij/dell-venue-8-pro) 有验证过的整套脚本）。

### 防死机 + 2GB 内存

```bash
# GRUB_CMDLINE_LINUX_DEFAULT="quiet intel_idle.max_cstate=1 panic=10 zswap.enabled=0"
sudo apt install zram-tools   # zstd、75%、优先级 100
```

`intel_idle.max_cstate=1` 是 Bay Trail 随机死机的关键修复；zram 是 2GB 内存的救星。

### 蓝牙 / 声音 / 旋转

- 蓝牙 AR3002：编译 SSDT 表作为早期启动镜像加载（会改 GRUB，先备救援盘）
- 声音：ALSA UCM + `firmware-intel-sound`（在 non-free-firmware 里）
- 旋转：`iio-sensor-proxy` + 自己的小工具（见下面 ReTablet）

## ReTablet：修好之后，让它更像一台"平板"

硬件都修好后，触摸操作还是别扭：没有下拉亮度条、蓝牙键盘隔三差五断连、横屏了触摸方向不对、想分黑白天两套主题……于是把这些散活收拢成了一个开源项目 **[ReTablet](https://github.com/Brian-dr/ReTablet)**（当前 v0.4.0 预览版）：

| 模块 | 干什么 |
| --- | --- |
| 控制中心 | 亮度/音量滑块、Wi-Fi/蓝牙开关、熄屏、屏幕键盘 |
| 运维助手 | SSH/SFTP 设备管理、NAS 共享、网络测试 |
| 自动旋转 | 重力传感器 → 屏幕方向，触摸坐标跟着转 |
| 蓝牙重连 | 键盘断连 45 秒内自动重试 |
| 深浅主题 | 每天 07:00/19:00 自动切换，含图标和壁纸 |
| 硬件安装器 | 5830 专用：Wi-Fi 固件、蓝牙 SSDT、UCM 声音一键装/回退 |

图形安装器 `bash setup.sh`，选项 1–15 覆盖安装、外观、硬件、备份、回退、卸载全流程；也有 CLI 版本（`install.sh` / `hardware/venue.sh`）。改坏了有快照和回退，救援方案写在 [docs/hardware.md](https://github.com/Brian-dr/ReTablet/blob/main/docs/hardware.md) 里。

![长期在线的小平板](/images/retablet/success.png)

## 值不值？

2GB 内存跑 XFCE 谈不上快，但改表格、看 PDF、终端、SSH 都够。这类 Bay Trail 平板闲鱼上也就几十块一台，适合当第一个 Linux 折腾项目——坑密集但每一个都有现成答案，修完的成就感是真的。

- 仓库：**[Brian-dr/ReTablet](https://github.com/Brian-dr/ReTablet)**（中文界面，欢迎 issue）
- 5830 从零安装教程：[docs/hardware.md](https://github.com/Brian-dr/ReTablet/blob/main/docs/hardware.md)
- 下载：[v0.4.0 Release](https://github.com/Brian-dr/ReTablet/releases/tag/v0.4.0)

*这篇的图文随手版也发在小红书了：[小破平板复活计划 · 拾贰号仓库](https://xhslink.com/o/9fkcUANwzYo)。完整的 15 页刷机手册 PDF（全部命令 + 检查点）想要的话，博客留言吱一声。*
