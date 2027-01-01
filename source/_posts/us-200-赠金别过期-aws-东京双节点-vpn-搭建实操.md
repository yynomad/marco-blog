---
title: "US$200 赠金别过期：AWS 东京双节点 VPN 搭建实操"
permalink: "aws-ec2-xray-reality-vpn-guide"
date: 2026-12-28
notion_id: 444f66ff-04f8-81f0-ad0a-f8040e3abb5b
notion_hash: 1da784f7ea0493370eef29fdf48fe701
tags:
categories:
---

<!-- more -->

US$200 赠金，换了半年东京双节点。AWS 开 VPN 的账，我算给你看。

账号里有 US$200 credits、Free plan 还剩半年，不用就过期了。我在东京开了两台 EC2 搭成 Xray 节点，和 Oracle、GCP 的节点放进同一份订阅。两台合计约 US$24/月，credits 刚好覆盖到 Free plan 结束，一分钱不自付。

这篇记录完整过程和几个实际踩到的坑：最便宜的规格开不了、区域被锁、公网 IP 单独收费。方案和我之前那篇 Oracle 教程一致：Xray + VLESS / REALITY + Vision，客户端用 FlClash / 小火箭。

## 一、先算账：AWS 这边不是免费，是 credits 抵扣

先说清一个容易误解的点：AWS 新账号的 Free plan 不是永久免费层。我的账号情况是：

- Free plan 到约 2027-06-24，之后不升级付费计划账号会被关闭
- 账上有 US$200 credits（2027-12-24 过期），做完 Explore AWS 任务攒的
- 两台 t4g.micro 合计约 US$24/月，credits 够覆盖到 Free plan 结束
也就是说，这两台机器是「用 credits 换半年节点」，不是白嫖永久服务器。开之前先设好预算告警（我设的是 US$10/月），避免 credits 用完或计划到期后被真实扣费。

## 二、选规格：nano 开不了，micro 是下限

最初想开更便宜的 t4g.nano（2 核 0.5GB，跑代理绰绰有余），结果控制台里 nano 是灰的，提示不符合免费套餐条件、要升级账户套餐。

Free plan 能开的 ARM 最小规格就是 t4g.micro（2 核 1GB）。算账：

- t4g.micro 东京约 US$7.9/月，加上公网 IPv4 约 US$3.65/月和磁盘，一台约 US$12/月
- 开 1 台：半年约 US$73，credits 用不完
- 开 2 台：半年约 US$146，credits 基本用满，还能双节点互备
- 开 3 台：约 US$219，超出 credits 要自付
所以选了 2 台。代理服务本身内存占用只有几十 MB，1GB 完全够，瓶颈在带宽不在内存。

## 三、选区域：Free plan 有区域锁

本来想东京、大阪各一台，结果大阪开不了：Free plan 把项目锁在开账号时选的区域（我的在东京 ap-northeast-1），去其他区域要先升级套餐。

最后两台都开在东京。节点同区域、不同 IP，互备效果打折，但胜在不用升级付费。开机器前先确认自己的 Free plan 锁在哪个区域，别像我一样开到一半才发现。

## 四、创建实例

EC2 控制台 → 启动实例，两台配置相同：

- 镜像：Amazon Linux 2023 ARM64（t4g 是 ARM 架构，镜像必须选 ARM64 版）
- 规格：t4g.micro
- 存储：8 GiB gp3 就够
- 密钥对：新建一个，两台共用，.pem 私钥下载后妥善保管，不要传到公开的地方
- 安全组：入站放行 TCP 22（SSH）、TCP 443（Xray）。UDP 51820 是我预留给 WireGuard 的，不用可以不开
- 公网 IPv4：分配。注意公网 IPv4 本身收费，约 US$3.65/月/个，这是成本里容易漏算的一项
第一台跑通再开第二台，避免两台同时出问题不知道从哪排查。

## 五、登录服务器

Amazon Linux 的默认用户是 ec2-user，不是 ubuntu：

```bash
chmod 600 ~/Downloads/your-key.pem
ssh -i ~/Downloads/your-key.pem ec2-user@203.0.113.10
```

IP 换成自己实例的公网 IPv4。连不上先查：安全组 22 端口、实例是否 Running、IP 有没有抄错。

也可以用控制台的 EC2 Instance Connect 浏览器终端登录，不用本地 SSH，临时操作很方便。

## 六、安装 Xray

版本说明：我装的是 v26.7.28，不是最新版。原因是客户端兼容——小火箭 2.2.80 不能用 26.9.8 以上的服务端版本，我其他节点也统一在这个版本。装之前先确认你的客户端支持哪个版本，别盲目追新。

用官方安装脚本（服务器上执行）：

```bash
sudo dnf install -y curl unzip
bash -c "$(curl -L https://github.com/XTLS/Xray-install/raw/main/install-release.sh)" @ install --version 26.7.28
/usr/local/bin/xray version
```

看到版本号输出说明装好了。

## 七、生成每台独立的参数

每台机器独立生成 UUID、REALITY 密钥和 Short ID，不要两台共用一套：

```bash
/usr/local/bin/xray uuid
/usr/local/bin/xray x25519
openssl rand -hex 8
```

分别记下：UUID、PrivateKey（只放服务端）、PublicKey（给客户端）、Short ID。私钥不要发到任何公开的地方。

## 八、写配置

编辑 /usr/local/etc/xray/config.json，把占位符换成上一步生成的值：

```json
{
  "log": { "access": "none", "loglevel": "warning" },
  "inbounds": [{
    "listen": "0.0.0.0",
    "port": 443,
    "protocol": "vless",
    "settings": {
      "clients": [{ "id": "你的UUID", "flow": "xtls-rprx-vision" }],
      "decryption": "none"
    },
    "streamSettings": {
      "network": "raw",
      "security": "reality",
      "realitySettings": {
        "show": false,
        "target": "dl.google.com:443",
        "xver": 0,
        "serverNames": ["dl.google.com"],
        "privateKey": "你的PrivateKey",
        "shortIds": ["你的ShortID"]
      }
    }
  }],
  "outbounds": [
    { "tag": "direct", "protocol": "freedom" },
    { "tag": "blocked", "protocol": "blackhole" }
  ],
  "routing": {
    "domainStrategy": "IPIfNonMatch",
    "rules": [{
      "type": "field",
      "ip": ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8", "169.254.0.0/16"],
      "outboundTag": "blocked"
    }]
  }
}
```

几个要点：

- dl.google.com 是 REALITY 握手用的目标名称，不需要你购买或解析这个域名，流量也不会绕到 Google
- routing 里把内网段指向 blackhole，防止节点被当跳板扫内网，这一步不要省
- 改配置前先备份，改完先测试再重启：
```bash
sudo /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json
```

输出 Configuration OK 再继续。

## 九、加固：专用用户运行

默认安装可能以 root 运行。建一个专用系统用户，让 xray 以最小权限跑，就算被攻破也拿不到 root：

```bash
id xray >/dev/null 2>&1 || sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin xray
sudo mkdir -p /etc/systemd/system/xray.service.d
sudo tee /etc/systemd/system/xray.service.d/override.conf >/dev/null <<'UNIT'
[Service]
User=xray
Group=xray
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
AmbientCapabilities=CAP_NET_BIND_SERVICE
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now xray
sudo systemctl is-active xray
```

CAP_NET_BIND_SERVICE 是让非 root 用户能绑定 443 端口。is-active 输出 active 说明服务起来了。再确认监听：

```bash
sudo ss -lntp | grep ':443'
```

顺手开 BBR 优化网络：

```bash
echo "net.core.default_qdisc=fq" | sudo tee -a /etc/sysctl.conf
echo "net.ipv4.tcp_congestion_control=bbr" | sudo tee -a /etc/sysctl.conf
sudo sysctl -p
```

## 十、客户端导入

把参数拼成 vless 链接，导入小火箭或 FlClash 单测：

```plain text
vless://你的UUID@服务器公网IP:443?encryption=none&flow=xtls-rprx-vision&security=reality&sni=dl.google.com&fp=chrome&pbk=你的PublicKey&sid=你的ShortID&type=tcp#日本东京AWS1
```

两台分别生成、分别测通，再加进自己的订阅文件统一管理。订阅只是让客户端从一个地址下载节点配置，不会加速；节点参数变了改服务端订阅文件，客户端点更新就行。

## 十一、费用和到期管理

最后把账算清楚，这也是 AWS 方案和 Oracle 免费方案最大的区别：

- 两台约 US$24/月，US$200 credits 覆盖到 Free plan 结束（约 2027-06-24）绰绰有余
- Free plan 到期不升级，账号关闭、机器回收，节点会直接消失——提前把节点从订阅里摘掉，或决定是否升级付费计划（升级后 credits 还能继续用到 2027-12-24）
- 预算告警一定要开，我设的 US$10/月，超了邮件提醒
- 公网 IPv4、磁盘、出站流量都单独计费，credits 期间无所谓，付费后要盯
适合人群：手里有 AWS credits、想多两个日本节点互备的人。不适合：想要永久免费——那是 Oracle Always Free 的活，我另一篇写了。

## 踩坑总结

1. t4g.nano 在 Free plan 下开不了，micro 是下限
1. Free plan 锁区域，开机器前先确认锁在哪
1. t4g 是 ARM，镜像要选 ARM64，Xray 也要装 ARM64 版
1. Amazon Linux 默认用户是 ec2-user
1. Xray 版本要和客户端兼容，不是越新越好
1. 公网 IPv4 收费，算成本别漏
1. 每台独立 UUID / 密钥 / Short ID，不要共用
