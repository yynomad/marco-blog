---
title: "MacBook 合盖远程挂机全踩坑：锁 80% 充电 + 防合盖休眠 + RustDesk Tailscale 直连"
permalink: "macbook-clamshell-remote-batt-rustdesk-guide"
date: 2026-12-30
notion_id: 446f66ff-04f8-81bd-90a3-dc818ef5a0d0
notion_hash: 2c66fe25f08104c3e04603eeb7aacaa8
tags:
categories:
---

<!-- more -->

想把一台 Apple Silicon MacBook 合盖插电当远程主机用（Tailscale + RustDesk 随时连入），同时把电池上限锁在 80% 避免长期满电鼓包。听起来很简单，但实操中连踩了四个坑：Amphetamine 沙盒拦不住合盖、AlDente 免费版后台强行触发休眠、RustDesk 连入 15 秒反手休眠、Tailscale 直连报 10061 错误。

这篇把完整排查过程、底层日志证据和最终稳定方案整理出来，省得下次再踩。

## 一、最终稳定方案（先看结论）

如果你也是 Apple Silicon（M 系列）MacBook + 无外接显示器 + 长期插电合盖远程：

- 锁 80% 充电：用开源免费的 batt 替代 AlDente 免费版（走 macOS 原生充电限制，完全不干涉系统睡眠）
- 合盖绝对不休眠：直接用系统底层硬开关 sudo pmset -a disablesleep 1（出门装包前务必改回 0）
- RustDesk 走 Tailscale 纯直连：Mac 端开启「允许直接 IP 访问」（监听 21118），客户端直接连 100.x.x.x:21118
## 二、坑 1：开了 Amphetamine，为什么合盖还是休眠？

最开始用 App Store 版 Amphetamine 挂着会话，结果一合盖还是秒睡。用终端查电源状态：

```bash
pmset -g
pmset -g assertions
```

输出里立刻看出问题：

- 系统底层 SleepDisabled 是 0
- Amphetamine 默认只持有 PreventUserIdleSystemSleep（仅防开盖时的空闲休眠），对合盖无效
另外两个容易误判的点：

1. 老版 Amphetamine Enhancer 在 Apple Silicon 上没有合盖模块：网上很多旧教程让装 Amphetamine Enhancer 并开启 Closed-Display Mode Fail-Safe，但那个组件是给以前 Intel Mac 用的，v1.0 里在 M 系列芯片上只有进程监控一项。
1. 改完默认设置必须重开会话：在 Amphetamine 的 Settings → Session Defaults 里取消勾选 Allow system sleep when display is closed 后，不会影响已经在跑的旧会话，必须先点 End Current Session 再开新会话，才会把 IOKit 的硬件标志 AppleClamshellCausesSleep 改成 No。
## 三、坑 2：真凶竟是 AlDente 免费版强行发 Software Sleep

改完防休眠后，合盖还是会莫名其妙睡掉。翻系统电源日志抓到了铁证：

```bash
pmset -g log | grep -iE "Entering Sleep|Wake from" | tail -n 15
```

日志里清清楚楚写着：

```plain text
Entering Sleep state due to 'Software Sleep pid=57103':TCPKeepAlive=active Using AC (Charge:80%)
```

顺着 pid=57103 查进程，发现正是 AlDente 的 root 特权后台进程（com.apphousekitchen.aldente-pro.helper）。

原因在于：AlDente 免费版把 Sleep Behavior 里的睡眠控制全锁在 Pro 里了。它的后台 Helper 拥有 root 权限，检测到合盖后会把 SleepDisabled 改回 0 并主动发起 Software Sleep，直接和防休眠设置打架。

> 顺带一提：如果 AlDente 弹窗提示 Charge Limit Too High: To use Discharge, set your charge limit below the current battery percentage，不是故障，而是当前电量已经降到或低于你设定的上限（比如 80%），没法再放电了。

## 四、用开源免费的 batt 替代 AlDente 锁 80%

直接退出 AlDente 会让系统恢复充到 100%。最干净的替代方案是开源免费的 batt，它专门给 Apple Silicon Mac 锁充电上限，走 macOS 原生充电限制，且完全不碰系统睡眠钩子。

先彻底退出 AlDente（并关掉它的开机自启），然后在终端安装：

```bash
brew install batt
sudo brew services start batt
sudo batt limit 80
```

> 如果刚执行完 brew services start batt 就立刻敲 batt limit 80，可能会报 daemon not running，等 1 秒等后台服务就绪再查就行（batt 默认上限本来就是 80%）。

### 如何确认真的锁在 80%？

1. 看 batt status：确认 Control mode: native macOS charge limit、Upper limit: 80%、State: not charging、Charge rate: +0.0 W。
1. 查底层电池传感器（最硬核）：
```bash
ioreg -rn AppleSmartBattery | grep -E '"CurrentCapacity"|"IsCharging"|"ExternalConnected"|"Amperage"'
```

看到下面三个值就 100% 稳了（实测插电过夜 8 小时纹丝不动停在 80%）：

- "ExternalConnected" = Yes
- "CurrentCapacity" = 80
- "IsCharging" = No、"Amperage" = 0（充放电电流严格为 0，纯电源适配器直供）
## 五、坑 3：Amphetamine 挂了一整晚没事，早上 RustDesk 一连 15 秒反手休眠

换成 batt 并重开 Amphetamine 会话后，合盖挂了整整 8 小时没睡；结果早上用 RustDesk 远程连进去看了几秒，电脑反而直接休眠断连了。

逐秒翻 pmset -g log 还原了整个过程：

1. 06:55:47：Amphetamine 会话其实一直在跑（已连续运行近 8 小时），此时 RustDesk 远程连入，唤醒了内置屏显示（WindowServer 开启 10 秒保护 DMGrace）。
1. 06:55:57（正好 10 秒后）：系统发现盖子是合着的、内置屏不该亮，强行执行 Display is turned off。
1. 06:56:02（关屏后 5 秒）：就在这次“合盖被远程亮屏 → 系统强行关屏”的状态切换里，macOS 绕过了 Amphetamine 的 AppleClamshellCausesSleep = No，直接触发了 Clamshell Sleep。
### 彻底解法

既然这台 Mac 放桌上当远程主机、不装包带走，直接用系统最底层的硬开关最省心：

```bash
# 彻底禁用休眠（合盖 + RustDesk 反复亮屏/熄屏也绝对不睡）
sudo pmset -a disablesleep 1

# 验证输出 SleepDisabled 1
pmset -g | grep SleepDisabled
```

> 💡 准备把 MacBook 装进包里带出门之前，务必先执行 sudo pmset -a disablesleep 0 恢复正常休眠，否则合盖放包里会一直运行导致发烫和耗电。

## 六、坑 4：RustDesk 连 Tailscale 的 100.x IP 报 rs-ny.rustdesk.com:21116 (os error 10061)

用 Windows 端 RustDesk 连 Mac 的 Tailscale IP（100.x.x.x）时，报错：

```plain text
Failed to connect to rs-ny.rustdesk.com:21116: 由于目标计算机积极拒绝，无法连接。 (os error 10061)
```

两个原因叠在一起：

1. Mac 端没开「允许直接 IP 访问」：用 lsof -nP -iTCP:21118 -sTCP:LISTEN 检查发现 21118 端口根本没监听，RustDesk2.toml 里也没有 direct-server。
1. 客户端走到了公共中继服务器：没走直连时，客户端尝试去连官方服务器 rs-ny.rustdesk.com:21116，又被本地代理/防火墙拒绝连接（Windows os error 10061）。
### 解决步骤（走 Tailscale 纯直连）

1. Mac 端 RustDesk：打开 设置 → 安全 → 解锁安全设置 → 勾选「允许直接 IP 访问（Enable direct IP access）」（默认端口 21118）。
1. Windows 端 RustDesk：远程 ID 输入框里直接填 100.x.x.x:21118（显式带上 :21118 强制走直连，不碰公共服务器）。
1. 代理软件避坑：如果两边开了 Clash / Surge 等 TUN 或 Fake-IP 代理，记得把 Tailscale 网段 100.64.0.0/10 加入直连/绕过列表。
## 七、附：macOS 排查休眠与电池的常用日志命令

macOS 虽然不会记录你的按键和具体操作内容，但所有电源、硬件、系统服务事件都有完整日志，排坑非常管用：

```bash
# 1. 查历史休眠与唤醒原因（抓真凶主力）
pmset -g log | grep -iE "Entering Sleep|Wake from" | tail -n 20

# 2. 查当前实时睡眠开关、防休眠锁、电量状态
pmset -g
pmset -g assertions
pmset -g batt

# 3. 查硬件传感器：电池实时电流 & 盖子开关状态
ioreg -rn AppleSmartBattery | grep -E '"CurrentCapacity"|"IsCharging"|"Amperage"'
ioreg -r -k AppleClamshellState -d 4 | grep -i AppleClamshell

# 4. 查 batt 限电状态与日志
batt status
tail -n 30 /opt/homebrew/var/log/batt.log

# 5. 查系统统一日志（最近 10 分钟）
log show --last 10m
```

## 踩坑总结

1. 排查 macOS 休眠问题别靠猜，直接看 pmset -g log 里的 Entering Sleep state due to ...，能精准定位到具体进程 PID。
1. AlDente 免费版会把睡眠控制锁在 Pro 里，其特权 Helper 会强行发 Software Sleep，需要合盖挂机时建议直接换成开源的 batt。
1. batt 在 Apple Silicon 上走 macOS 原生充电限制，锁 80% 后电流归零、不干涉睡眠，重启也保持。
1. App Store 沙盒版 Amphetamine 在无外接屏时只改 AppleClamshellCausesSleep = No，遇到 RustDesk 远程唤醒亮屏再关屏仍有概率触发 Clamshell Sleep；长期固定合盖远程最稳的是 sudo pmset -a disablesleep 1。
1. RustDesk 走 Tailscale 直连必须先在被控端开启「允许直接 IP 访问」（21118），连接时显式带上 :21118，并让代理绕过 100.64.0.0/10。
1. 只要用过 disablesleep 1，出门装包前一定记得改回 disablesleep 0。
