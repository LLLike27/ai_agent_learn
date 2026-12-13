# Redis 核心数据类型学习手册

> 从基础命令到业务实践，理解 Redis 的数据结构、使用场景和设计思想。

## 一、Redis 基础认知

Redis（Remote Dictionary Server）是一个基于内存的高性能键值数据库，常用于缓存、会话管理、消息队列、排行榜、分布式锁等场景。

### 1.1 Redis 的核心特点

| 特点 | 说明 |
| --- | --- |
| 内存存储 | 主要数据存储在内存中，读写速度快 |
| Key-Value | 通过 Key 查找 Value |
| 丰富的数据结构 | 支持 String、Hash、List、Set、ZSet 等 |
| 原子操作 | 单条命令执行具有原子性 |
| 持久化 | 支持 RDB 和 AOF |
| 过期机制 | 可以为 Key 设置过期时间 |
| 高并发 | 支持高并发读写和多种部署模式 |

### 1.2 Redis 数据类型总览

Redis 不只是简单的字符串键值存储，而是提供了多种数据结构。

| 数据类型 | 核心特点 | 典型场景 |
| --- | --- | --- |
| String | 字符串、整数、二进制数据 | 缓存、Token、计数器、分布式锁 |
| Hash | 字段和值组成的哈希表 | 用户信息、商品信息、购物车 |
| List | 有序、可重复的列表 | 消息队列、任务列表、操作记录 |
| Set | 无序、不重复的集合 | 去重、签到、共同好友 |
| ZSet | 有序、不重复的集合，支持分数排序 | 排行榜、热度排序、优先级队列 |
| Bitmap | 按位存储布尔状态 | 用户签到、在线状态 |
| HyperLogLog | 概率统计基数 | UV 统计、独立用户数量 |
| Geo | 地理位置索引 | 附近门店、距离计算 |
| Stream | 持久化消息流 | 消息队列、事件驱动、异步任务 |

注意：Bitmap、HyperLogLog 和 Geo 是基于 Redis 基础数据结构提供的特殊功能，并非与 String、Hash 完全独立的底层存储类型。

---

## 二、String 字符串

### 2.1 核心概念

String 是 Redis 最基础、使用最广泛的数据类型。

一个 Key 对应一个字符串值，最大可以存储 512 MB 数据。

除了普通文本，还可以存储整数、浮点数、JSON 字符串和二进制数据。

**适用场景：**

- 验证码、Token、登录会话
- 普通缓存、配置项
- 阅读量、访问量等计数器
- 分布式锁
- AI Agent 短期记忆、文本摘要

### 2.2 核心命令

| 命令 | 作用 | 示例 |
| --- | --- | --- |
| SET | 设置值 | `SET name "张三"` |
| GET | 获取值 | `GET name` |
| MSET | 批量设置 | `MSET name 张三 age 28` |
| MGET | 批量获取 | `MGET name age` |
| SETEX | 设置值并指定过期时间 | `SETEX code 300 666888` |
| SET NX EX | 不存在时设置，并指定过期时间 | `SET lock value NX EX 10` |
| DEL | 删除 Key | `DEL name` |
| EXISTS | 判断 Key 是否存在 | `EXISTS name` |
| INCR | 自增 1 | `INCR counter` |
| DECR | 自减 1 | `DECR counter` |
| INCRBY | 按指定步长增加 | `INCRBY counter 10` |
| DECRBY | 按指定步长减少 | `DECRBY counter 10` |
| APPEND | 追加字符串 | `APPEND name "先生"` |
| STRLEN | 获取字符串长度 | `STRLEN name` |

推荐优先掌握 `SET key value EX seconds`，它可以替代传统的 SETEX 写法。

### 2.3 真实业务示例

**场景一：手机验证码**

验证码有效期 5 分钟。

```redis
SET verification:mobile:13800138000 "666888" EX 300
```

查询验证码：

```redis
GET verification:mobile:13800138000
```

**场景二：用户登录 Token**

登录 Token 有效期 24 小时。

```redis
SET session:token:adf245kjndsa3 "userid:1001" EX 86400
```

**场景三：文章阅读量**

```redis
INCR counter:article:1024
```

每次访问文章，阅读量自动增加 1。

**场景四：分布式锁**

```redis
SET lock:order:2001 "unique-lock-token" NX EX 10
```

参数含义：

- `NX`：只有 Key 不存在时才设置成功。
- `EX 10`：锁的过期时间为 10 秒。

释放锁时，不能直接无条件执行 DEL，否则可能误删其他线程后来获取的锁。

生产环境应当使用 Lua 脚本，先验证锁的 Value 是否与当前持有者的唯一 Token 一致，再删除。

**场景五：AI Agent 短期记忆**

```redis
SET agent:memory:user:1001 "用户正在学习 PostgreSQL 向量检索" EX 3600
```

适合存储短期文本摘要或临时上下文。

### 2.4 学习重点

- String 不只是存储文本，也可以存储数字。
- INCR、DECR 等操作具有原子性。
- EX、PX 可以控制 Key 的生命周期。
- SET NX EX 是实现基础分布式锁的重要命令。
- Redis String 可以存储 JSON，但不适合频繁修改 JSON 内部字段的场景。

---

## 三、Hash 哈希

### 3.1 核心概念

Hash 是一个 Key 对应多个 Field-Value 的数据结构。

可以把它理解成一个轻量级对象：

```json
{
  "name": "张三",
  "age": 28,
  "phone": "13800138000"
}
```

在 Redis 中，一个 Hash 可以包含多个字段，每个字段独立读写。

**适用场景：**

- 用户基础信息
- 商品信息
- 电商购物车
- 游戏角色属性
- 结构化业务数据

### 3.2 核心命令

| 命令 | 作用 |
| --- | --- |
| HSET | 设置一个或多个字段 |
| HGET | 获取指定字段 |
| HMGET | 批量获取多个字段 |
| HGETALL | 获取所有字段和值 |
| HKEYS | 获取所有字段 |
| HVALS | 获取所有值 |
| HDEL | 删除指定字段 |
| HEXISTS | 判断字段是否存在 |
| HLEN | 获取字段数量 |
| HINCRBY | 指定字段整数自增 |
| HINCRBYFLOAT | 指定字段浮点数自增 |

说明：HMSET 是旧版批量设置命令，现在推荐直接使用支持多个字段参数的 HSET。

### 3.3 真实业务示例

**场景一：存储用户基础信息**

```redis
HSET user:info:1001 name "张三" age 28 phone "13800138000"
```

获取用户名称：

```redis
HGET user:info:1001 name
```

获取用户全部信息：

```redis
HGETALL user:info:1001
```

修改用户年龄：

```redis
HSET user:info:1001 age 29
```

**场景二：电商购物车**

Key 表示用户购物车，Field 表示商品 ID，Value 表示购买数量。

```redis
HSET cart:user:1001 product:10086 2 product:10087 1
```

商品数量增加：

```redis
HINCRBY cart:user:1001 product:10086 1
```

删除购物车商品：

```redis
HDEL cart:user:1001 product:10087
```

**场景三：AI Agent 会话信息**

```redis
HSET agent:session:1001 summary "用户正在学习 Redis" last_active "2026-11-17" message_count 10
```

查询消息数量：

```redis
HGET agent:session:1001 message_count
```

### 3.4 学习重点

- Hash 适合存储一个对象的多个字段。
- 可以单独修改某个字段，不需要重新写入整个对象。
- HINCRBY 可以原子性地修改指定字段的整数值。
- HGETALL 不适合无节制地读取超大 Hash。
- Hash 字段不支持像 Key 一样单独设置过期时间（Redis 7.4 起支持 Hash 字段过期命令）。

---

## 四、List 列表

### 4.1 核心概念

List 是一个有序、允许重复元素的列表。

可以从左侧或者右侧插入和删除元素，适合实现简单的队列和历史记录。

**适用场景：**

- 简单消息队列
- 任务队列
- 用户浏览历史
- 操作日志
- 聊天消息列表

### 4.2 核心命令

| 命令 | 作用 |
| --- | --- |
| LPUSH | 从左侧插入元素 |
| RPUSH | 从右侧插入元素 |
| LPOP | 从左侧弹出元素 |
| RPOP | 从右侧弹出元素 |
| LRANGE | 获取指定范围元素 |
| LLEN | 获取列表长度 |
| LINDEX | 根据索引获取元素 |
| LSET | 修改指定索引元素 |
| LREM | 删除指定元素 |
| LTRIM | 保留指定范围元素 |
| BLPOP | 阻塞式左侧弹出 |
| BRPOP | 阻塞式右侧弹出 |

### 4.3 真实业务示例

**场景一：订单消息队列**

右侧入队，左侧出队。

```redis
RPUSH queue:order order_1001 order_1002 order_1003
```

消费一条消息：

```redis
LPOP queue:order
```

**场景二：用户浏览历史**

```redis
LPUSH user:history:1001 "Redis 教程" "AI Agent 开发"
```

获取最近 10 条浏览记录：

```redis
LRANGE user:history:1001 0 9
```

限制只保留最近 100 条：

```redis
LTRIM user:history:1001 0 99
```

**场景三：阻塞式任务队列**

消费者没有获取到任务时，可以等待新任务到来。

```redis
BRPOP queue:task 30
```

最多阻塞等待 30 秒。

### 4.4 学习重点

- List 允许重复元素。
- LPUSH 和 RPUSH 决定插入方向。
- LPOP 和 RPOP 决定消费方向。
- LRANGE 的结束索引是包含在结果中的。
- `LRANGE key 0 -1` 表示获取全部元素。
- List 实现的简单队列不具备完整的消息确认和可靠消费机制。

注意：如果业务需要消息确认、消费者组、消息重试等能力，优先学习 Redis Stream。

---

## 五、Set 集合

### 5.1 核心概念

Set 是一个无序、不允许重复元素的集合。

Redis 会自动保证集合中的元素唯一。

**适用场景：**

- 数据去重
- 用户签到
- IP 黑名单
- 共同好友
- 用户兴趣标签
- 权限集合

### 5.2 核心命令

| 命令 | 作用 |
| --- | --- |
| SADD | 添加元素 |
| SMEMBERS | 获取所有元素 |
| SISMEMBER | 判断元素是否存在 |
| SREM | 删除元素 |
| SCARD | 获取集合元素数量 |
| SINTER | 求交集 |
| SUNION | 求并集 |
| SDIFF | 求差集 |
| SRANDMEMBER | 随机获取元素 |
| SPOP | 随机弹出元素 |
| SSCAN | 渐进式遍历集合 |

### 5.3 真实业务示例

**场景一：用户每日签到**

```redis
SADD sign:20261117:user 1001 1002 1003
```

判断用户是否签到：

```redis
SISMEMBER sign:20261117:user 1001
```

统计当天签到人数：

```redis
SCARD sign:20261117:user
```

**场景二：IP 黑名单**

```redis
SADD blacklist:ip 192.168.1.100 192.168.1.101
```

检查 IP 是否在黑名单中：

```redis
SISMEMBER blacklist:ip 192.168.1.100
```

**场景三：查询共同好友**

用户 1001 的好友：

```redis
SADD user:friend:1001 1002 1003 1004
```

用户 1002 的好友：

```redis
SADD user:friend:1002 1003 1004 1005
```

查询共同好友：

```redis
SINTER user:friend:1001 user:friend:1002
```

结果：

```text
1003
1004
```

### 5.4 学习重点

- Set 自动去重。
- Set 不保证元素顺序。
- SINTER、SUNION、SDIFF 是集合运算的核心。
- SISMEMBER 适合快速判断成员是否存在。
- 大集合尽量使用 SSCAN，避免一次性获取全部数据。

---

## 六、ZSet 有序集合

### 6.1 核心概念

ZSet（Sorted Set）是一个有序、不允许重复 Member 的集合。

每个元素都有一个 Score（分数），Redis 根据 Score 自动排序。

可以把它理解成：

```text
Member             Score
PostgreSQL         98
AI Agent           95
Redis              92
```

**适用场景：**

- 排行榜
- 课程热度排序
- 用户积分排名
- 商品销量排名
- 定时任务优先级
- 延迟任务调度

### 6.2 核心命令

| 命令 | 作用 |
| --- | --- |
| ZADD | 添加元素及分数 |
| ZSCORE | 获取元素分数 |
| ZRANK | 获取升序排名 |
| ZREVRANK | 获取降序排名 |
| ZRANGE | 按升序获取元素 |
| ZREVRANGE | 按降序获取元素 |
| ZRANGEBYSCORE | 按分数范围查询（旧式命令） |
| ZRANGE ... BYSCORE | 按分数范围查询 |
| ZREM | 删除元素 |
| ZINCRBY | 增加指定元素的分数 |
| ZCARD | 获取元素总数 |
| ZCOUNT | 统计指定分数范围内的元素数量 |
| ZPOPMIN | 弹出最低分元素 |
| ZPOPMAX | 弹出最高分元素 |

### 6.3 真实业务示例

**场景一：课程热度排行榜**

```redis
ZADD rank:course 98 "PostgreSQL 实战" 95 "AI Agent 开发" 92 "Redis 从入门到精通"
```

获取排行榜：

```redis
ZREVRANGE rank:course 0 9 WITHSCORES
```

获取某门课程的热度：

```redis
ZSCORE rank:course "AI Agent 开发"
```

**场景二：用户积分排行榜**

```redis
ZADD rank:user:points 1000 "张三" 850 "李四" 1200 "王五"
```

用户积分增加：

```redis
ZINCRBY rank:user:points 100 "张三"
```

查询用户排名：

```redis
ZREVRANK rank:user:points "张三"
```

注意：ZRANK 和 ZREVRANK 返回的排名从 0 开始。

**场景三：文章热度排序**

```redis
ZADD rank:article:hot 1200 "article:1024" 980 "article:1025"
```

文章被访问时增加热度：

```redis
ZINCRBY rank:article:hot 1 "article:1024"
```

### 6.4 学习重点

- ZSet 的 Member 唯一，Score 可以重复。
- ZRANGE 默认升序，ZREVRANGE 默认降序。
- ZREVRANK 可以查询用户的倒序排名。
- ZINCRBY 适合实时更新排行榜分数。
- Score 使用 Double 类型，涉及精确金额时不要直接用浮点数表示。

---

## 七、Bitmap 位图

### 7.1 核心概念

Bitmap 并不是独立的复杂数据结构，而是基于 String 实现的位操作功能。

每个偏移量对应一个二进制位，可以设置为 0 或 1。

例如：

```text
偏移量： 0 1 2 3 4 5 6 7
数值：   0 1 0 1 0 1 0 0
```

非常适合存储大量布尔状态。

**适用场景：**

- 用户签到
- 用户在线状态
- 活跃用户统计
- 是否完成某项任务
- 海量布尔状态存储

### 7.2 核心命令

| 命令 | 作用 |
| --- | --- |
| SETBIT | 设置指定偏移量的值 |
| GETBIT | 获取指定偏移量的值 |
| BITCOUNT | 统计值为 1 的位数 |
| BITOP | 对多个 Bitmap 执行位运算 |
| BITPOS | 查找第一个指定值的位置 |

### 7.3 真实业务示例

**场景：记录用户每月签到情况**

以用户 1001 在 2026 年 11 月的签到为例。

使用日期减 1 作为偏移量：

- 11 月 1 日：偏移量 0
- 11 月 5 日：偏移量 4
- 11 月 10 日：偏移量 9

记录签到：

```redis
SETBIT user:sign:1001:202611 4 1
SETBIT user:sign:1001:202611 9 1
```

查询 11 月 5 日是否签到：

```redis
GETBIT user:sign:1001:202611 4
```

统计当月签到次数：

```redis
BITCOUNT user:sign:1001:202611
```

统计用户连续签到或某段时间内的签到情况，还需要结合业务逻辑进行处理。

### 7.4 学习重点

- Bitmap 适合存储 0/1 状态。
- 1 个 bit 只占用 1 位空间。
- 适合海量用户的签到、活跃状态统计。
- 偏移量从 0 开始，不要直接使用日期作为偏移量。
- BITCOUNT 可以直接统计所有值为 1 的位数。

---

## 八、HyperLogLog 基数统计

### 8.1 核心概念

HyperLogLog 是 Redis 提供的一种概率性数据结构，主要用于统计集合中不重复元素的数量。

例如：统计网站每天有多少独立访客（UV）。

它不保存每个具体用户，而是通过概率算法估算基数，因此内存占用非常小。

标准误差率约为 0.81%。

**适用场景：**

- 网站 UV 统计
- 独立访客数量统计
- 独立 IP 数量统计
- 大规模去重计数

### 8.2 核心命令

| 命令 | 作用 |
| --- | --- |
| PFADD | 添加统计元素 |
| PFCOUNT | 获取估算基数 |
| PFMERGE | 合并多个 HyperLogLog |

### 8.3 真实业务示例

**场景：统计网站每日 UV**

记录用户访问：

```redis
PFADD uv:20261117 user:1001 user:1002 user:1003
```

即使同一个用户重复访问，也不会重复增加基数估算值。

查询当天 UV：

```redis
PFCOUNT uv:20261117
```

合并多个日期的数据：

```redis
PFMERGE uv:20261117:all uv:20261117 uv:20261116
```

查询合并后的 UV：

```redis
PFCOUNT uv:20261117:all
```

### 8.4 学习重点

- HyperLogLog 统计的是去重后的数量。
- 统计结果是近似值，不是精确值。
- 不支持查询具体有哪些用户。
- 标准实现的每个 HyperLogLog 通常最多占用约 12 KB。
- 适合大规模 UV 统计，不适合精确计费或精确人数结算。

---

## 九、Geo 地理位置

### 9.1 核心概念

Geo 是 Redis 提供的地理位置功能，底层基于 Sorted Set 实现。

可以存储经纬度，并执行距离计算和附近位置搜索。

**适用场景：**

- 附近门店
- 附近的人
- 外卖配送范围
- 两地距离计算
- 地理位置检索

### 9.2 核心命令

| 命令 | 作用 |
| --- | --- |
| GEOADD | 添加地理位置 |
| GEOPOS | 获取地理位置坐标 |
| GEODIST | 计算两地距离 |
| GEOSEARCH | 根据坐标或成员搜索附近位置 |
| GEOSEARCHSTORE | 将搜索结果保存到另一个 Key |

### 9.3 真实业务示例

**场景一：添加线下门店**

```redis
GEOADD shop:location 116.481028 39.921983 "北京总店"
GEOADD shop:location 121.473701 31.230416 "上海分店"
```

**场景二：计算两家门店的距离**

```redis
GEODIST shop:location "北京总店" "上海分店" km
```

**场景三：查询附近 5 公里内的门店**

以北京总店坐标为中心：

```redis
GEOSEARCH shop:location FROMMEMBER "北京总店" BYRADIUS 5 km ASC WITHDIST WITHCOORD
```

也可以直接使用指定经纬度作为搜索中心：

```redis
GEOSEARCH shop:location FROMLONLAT 116.481028 39.921983 BYRADIUS 5 km ASC WITHDIST
```

### 9.4 学习重点

- GEOADD 参数顺序是经度、纬度、成员名称。
- GEODIST 可以计算两点之间的距离。
- GEOSEARCH 支持按指定中心点搜索附近位置。
- Redis Geo 计算的是地理距离，不等于实际道路行驶距离。
- 复杂地理围栏和多边形空间检索需要结合专业地理信息系统。

---

## 十、Stream 消息流

### 10.1 核心概念

Stream 是 Redis 5.0 引入的消息流数据结构。

相比使用 List 实现简单队列，Stream 提供了更完整的消息消费机制。

支持：

- 消息 ID
- 消费者组
- 消费者
- 消息确认
- 未确认消息管理
- 消息读取和重放

**适用场景：**

- 异步任务队列
- 订单处理
- 事件驱动架构
- 多消费者消息处理
- AI Agent 后台任务调度

### 10.2 核心命令

| 命令 | 作用 |
| --- | --- |
| XADD | 添加消息 |
| XREAD | 读取消息 |
| XLEN | 获取消息数量 |
| XRANGE | 按 ID 范围读取消息 |
| XREVRANGE | 倒序读取消息 |
| XGROUP CREATE | 创建消费者组 |
| XREADGROUP | 消费者组读取消息 |
| XACK | 确认消息 |
| XPENDING | 查询待确认消息 |
| XCLAIM | 转移待处理消息 |
| XAUTOCLAIM | 自动认领超时消息 |
| XTRIM | 裁剪消息流 |

### 10.3 真实业务示例

**场景：订单异步处理**

生产者创建订单消息：

```redis
XADD stream:order * order_id 1001 user_id 2001 amount 99.9
```

返回的消息 ID 类似：

```text
1731840000000-0
```

创建消费者组：

```redis
XGROUP CREATE stream:order order-group 0 MKSTREAM
```

消费者读取消息：

```redis
XREADGROUP GROUP order-group consumer-1 COUNT 10 BLOCK 5000 STREAMS stream:order >
```

消费者处理完成后确认消息：

```redis
XACK stream:order order-group 1731840000000-0
```

查询待确认消息：

```redis
XPENDING stream:order order-group
```

### 10.4 学习重点

- Stream 可以保存消息历史。
- 消费者组允许多个消费者共同处理消息。
- XACK 用于确认消息处理完成。
- XPENDING 用于查看尚未确认的消息。
- 消费者异常退出后，可以通过 XAUTOCLAIM 等机制重新分配超时消息。
- Stream 不会自动保证业务逻辑只执行一次，消费者仍然需要考虑幂等性。
- 需要合理使用 XTRIM 控制消息流的内存占用。

---

## 十一、Redis 通用命令

除了不同数据类型的专属命令，还需要掌握一批通用命令。

| 命令 | 作用 |
| --- | --- |
| KEYS | 按模式查找 Key |
| SCAN | 渐进式遍历 Key |
| TYPE | 查看 Key 的数据类型 |
| TTL | 查看剩余过期时间（秒） |
| PTTL | 查看剩余过期时间（毫秒） |
| EXPIRE | 设置过期时间（秒） |
| PEXPIRE | 设置过期时间（毫秒） |
| EXPIREAT | 指定时间戳过期 |
| PERSIST | 移除过期时间 |
| RENAME | 修改 Key 名称 |
| UNLINK | 异步删除 Key |
| MEMORY USAGE | 查看 Key 的内存占用 |
| DBSIZE | 查看当前数据库 Key 数量 |
| FLUSHDB | 清空当前数据库 |
| FLUSHALL | 清空所有数据库 |

### 11.1 过期时间示例

设置 60 秒过期：

```redis
SET cache:user:1001 "张三"
EXPIRE cache:user:1001 60
```

也可以在设置时直接指定过期时间：

```redis
SET cache:user:1001 "张三" EX 60
```

查看剩余过期时间：

```redis
TTL cache:user:1001
```

返回值含义：

- 正整数：剩余过期时间。
- -1：Key 存在，但没有设置过期时间。
- -2：Key 不存在。

### 11.2 SCAN 和 KEYS 的区别

```redis
KEYS user:*
```

KEYS 会一次性遍历匹配的 Key，在生产环境的大数据量场景下可能阻塞 Redis。

推荐使用：

```redis
SCAN 0 MATCH user:* COUNT 100
```

SCAN 是渐进式遍历，返回游标，需要根据返回的游标继续查询，直到游标返回 0。

注意：SCAN 可能返回重复元素，业务代码需要自行处理去重。

---

## 十二、Redis 数据类型场景速查表

| 业务需求 | 推荐类型 | 选择原因 |
| --- | --- | --- |
| 手机验证码 | String | 简单键值存储，支持过期 |
| 登录 Token | String | 查询简单，生命周期可控 |
| 文章阅读量 | String | INCR 原子计数 |
| 分布式锁 | String | SET NX EX |
| 用户信息 | Hash | 字段独立读写 |
| 电商购物车 | Hash | 商品 ID 对应购买数量 |
| 简单任务队列 | List | 左右两端操作方便 |
| 消息历史 | List / Stream | 根据是否需要消息确认选择 |
| 用户签到 | Set / Bitmap | Set 适合成员管理，Bitmap 更节省空间 |
| IP 黑名单 | Set | 快速判断成员是否存在 |
| 共同好友 | Set | 支持交集运算 |
| 用户积分榜 | ZSet | 根据分数自动排序 |
| 定时任务 | ZSet | 根据时间戳排序 |
| 网站 UV | HyperLogLog | 低内存近似去重统计 |
| 附近门店 | Geo | 地理位置检索 |
| 订单消息处理 | Stream | 支持消费者组和消息确认 |

---

## 十三、Redis 实战中必须掌握的知识

学会数据类型和命令只是第一步，真正进入业务开发，还需要理解下面这些知识。

### 13.1 Key 命名规范

建议使用统一的命名格式：

```text
业务模块:业务对象:唯一标识:属性
```

示例：

```text
user:info:1001
user:session:1001
user:cart:1001
article:views:1024
agent:memory:1001
agent:session:1001
queue:order
lock:order:2001
```

命名原则：

- 使用冒号分隔不同层级。
- 名称尽量表达业务含义。
- 避免过长、无意义的 Key。
- 同一业务模块保持命名一致。

### 13.2 过期时间与缓存设计

缓存不能只考虑写入和读取，还需要考虑数据生命周期。

常见策略：

- 热点数据：设置合理的过期时间。
- 临时数据：设置较短的过期时间。
- 永久数据：明确是否需要持久化。
- 用户会话：根据登录有效期设置过期时间。

还需要理解：

- 缓存穿透
- 缓存击穿
- 缓存雪崩
- 缓存一致性
- 缓存预热

### 13.3 原子性与并发安全

Redis 单条命令具有原子性，但多条独立命令组合起来不一定具有原子性。

例如：

```redis
GET counter
SET counter 100
```

如果多个客户端同时执行，可能出现数据覆盖。

需要进一步学习：

- INCR 等原子命令
- MULTI / EXEC 事务
- WATCH 乐观锁
- Lua 脚本
- 分布式锁
- 幂等性设计

### 13.4 内存优化

Redis 是以内存为主要存储介质的数据库，内存使用效率非常重要。

重点了解：

- String、Hash、List、Set、ZSet 的内存特点。
- 大 Key 和热 Key。
- 合理设置 TTL。
- 使用 SCAN 渐进式遍历。
- 使用 UNLINK 删除大型 Key。
- maxmemory 和淘汰策略。
- Ziplist/Listpack 等底层编码的演进。

### 13.5 持久化与高可用

继续学习 Redis 的运行机制：

| 知识点 | 作用 |
| --- | --- |
| RDB | 定时生成数据快照 |
| AOF | 记录写操作日志 |
| 主从复制 | 实现数据副本 |
| Sentinel | 实现自动故障转移 |
| Redis Cluster | 实现数据分片和集群扩展 |
| Pipeline | 减少网络往返次数 |
| Pub/Sub | 发布订阅消息机制 |

---

## 十四、Redis 学习路线

建议按照下面的顺序学习，不要一开始就直接研究集群和源码。

### 第一阶段：基础操作

- [ ] 理解 Redis 的基本概念和工作方式
- [ ] 掌握 String 的常用命令
- [ ] 掌握 Hash 的常用命令
- [ ] 掌握 List 的常用命令
- [ ] 掌握 Set 的常用命令
- [ ] 掌握 ZSet 的常用命令
- [ ] 理解 Key、TTL 和过期机制

目标：能够独立使用 Redis 完成基本的数据读写。

### 第二阶段：进阶数据结构

- [ ] 掌握 Bitmap
- [ ] 掌握 HyperLogLog
- [ ] 掌握 Geo
- [ ] 掌握 Stream
- [ ] 理解不同数据结构的底层实现

目标：根据业务需求选择合适的数据结构。

### 第三阶段：核心机制

- [ ] 理解 Redis 单线程命令执行模型
- [ ] 理解 I/O 多路复用
- [ ] 理解 RDB 和 AOF
- [ ] 理解过期删除策略
- [ ] 理解内存淘汰策略
- [ ] 理解事务和 Lua 脚本
- [ ] 理解 Pipeline

目标：理解 Redis 为什么快，以及如何保证数据操作的正确性。

### 第四阶段：生产实践

- [ ] 缓存穿透、击穿、雪崩
- [ ] 缓存与数据库一致性
- [ ] 分布式锁
- [ ] 大 Key 与热 Key
- [ ] 主从复制
- [ ] Sentinel 哨兵
- [ ] Redis Cluster 集群

目标：具备在实际项目中设计和维护 Redis 的能力。

### 第五阶段：项目实战

建议完成以下项目：

1. 用户登录系统：Token 存储与过期管理。
2. 商品缓存系统：Hash 存储商品信息。
3. 文章排行榜：ZSet 实现热度排名。
4. 用户签到系统：Bitmap 实现签到统计。
5. 订单任务队列：Stream 实现消息消费。
6. AI Agent 短期记忆：String / Hash 实现上下文缓存。

---

## 十五、动手练习

学习 Redis 最重要的是自己执行命令，而不是只看文档。

建议先使用 Redis CLI 完成下面的练习。

### 练习一：String

1. 创建一个用户 Token，有效期 60 秒。
2. 查询 Token。
3. 查询 Token 剩余过期时间。
4. 创建一个文章阅读量计数器。
5. 连续执行 5 次 INCR。

### 练习二：Hash

1. 创建用户信息 Hash。
2. 修改用户年龄。
3. 增加一个积分字段。
4. 删除用户手机号。
5. 查询全部用户信息。

### 练习三：List

1. 创建一个任务队列。
2. 添加 5 个任务。
3. 从左侧消费任务。
4. 查询剩余任务。
5. 只保留最近 3 条记录。

### 练习四：Set

1. 创建两个用户的好友集合。
2. 查询共同好友。
3. 查询两个用户的全部好友。
4. 查询用户 A 独有的好友。
5. 判断某个用户是否在好友集合中。

### 练习五：ZSet

1. 创建一个课程排行榜。
2. 添加 5 门课程和对应分数。
3. 查询前三名。
4. 修改其中一门课程的分数。
5. 查询指定课程的排名。

### 练习六：综合业务

设计一个简单的 AI Agent 会话缓存系统：

要求：

1. 使用 String 存储用户的短期记忆摘要。
2. 使用 Hash 存储会话的结构化信息。
3. 使用 List 保存最近 10 条对话记录。
4. 使用 ZSet 管理用户任务优先级。
5. 使用 Stream 处理后台异步任务。
6. 所有临时数据都需要合理设置过期时间。

---

## 十六、官方学习资料

建议以官方文档为主要参考资料：

- Redis 官方文档：https://redis.io/docs/latest/
- Redis 命令手册：https://redis.io/docs/latest/commands/
- Redis 数据类型：https://redis.io/docs/latest/develop/data-types/
- Redis 教程：https://redis.io/tutorials/

> 学习建议：先掌握每种数据类型的核心命令，再理解它们的底层实现，最后结合业务场景完成项目。不要追求一次记住所有命令，重点是理解什么时候应该使用哪一种数据结构。