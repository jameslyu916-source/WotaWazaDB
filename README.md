# WazaDB

公開技總數 · 公開技数 · Total waza **<!-- public-count -->853<!-- /public-count -->**

技庫最後更新 · 技アーカイブ最終更新 · Archive last updated **2026-11-29**

**中文**　面向各地打师的 WOTA 艺技档案。可以按技名或作成者检索，点开条目查看演示和署名出处。页面右上角可以切换语言。

**日本語**　ヲタ芸の技を、技名・別名・読み・作者から探せるアーカイブです。各項目に参考動画と作者表記の出典を掲載しています。右上で表示言語を切り替えられます。

**English**　A Wotagei waza archive for performers worldwide. Search by waza name, alias, reading or creator, then open an entry for demonstrations and attribution sources. Use the language selector at the top right. Waza names and performer credits retain their original spelling.

WOTA 艺技档案。打开 `review.html` 可按技名、读音、别名或作成者搜索待审条目，展开一行即可查看署名来源和视频定位。`index.html` 只展示通过审核的条目，可单独部署。

## 维护

### QQ bot 和 Agent 的只读接口

固定入口为 [api/v1/version.json](https://raw.githubusercontent.com/jameslyu916-source/WotaWazaDB/main/docs/api/v1/version.json)。使用 HTTP GET，无需密钥。每次运行下方构建命令都会从已公开条目和辞典生成 `docs/api/v1/`，发布时一起提交。

1. 首次查询时读取 `version.json`，之后在距上次成功检查满 24 小时后的首次查询时再检查。仅当 `version` 变化时读取同目录的 `index.json`。版本是索引文件字节的 SHA-256。
2. 查技用 `skills` 的 ID、原名、读音和别名；重名时返回所有匹配 ID。查人用 `people` 的人名或已确认别名，按 `honke / creator / performer` 区分本家、作成者与演示者。查人列表可直接从索引生成。
3. 查单技时按 ID 取 `entries/{id}.json`。每项的 `revision` 是详情文件的 SHA-256；可复用版本相同的缓存，清除已从索引移除的 ID。若请求过程中发布了新版而校验失败，稍后重新读取版本和索引。
4. 详情提供别名、读音、作成者、本家、参考视频、定位及出处。空署名表示未知。视频 `startSeconds` 的单位为秒，缺失时为 null；`locator` 可标注站位或顺序。群回复可直接按字段排版。审核备注不进入接口。

[Python 接入示例](examples/wazadb_bot.py) 只用标准库。在 bot 启动时创建一个 `db = WazaDB()`，收到消息时调用 `db.reply("查技", "味坂こうじ")` 或 `db.reply("查人", "こうじお兄さん")`。异步 bot 可在线程中调用。Agent 可直接将 `search_skill`、`search_person` 和 `get_skill` 注册为只读工具。命令行体验：

```sh
python examples/wazadb_bot.py 查技 こうじ
python examples/wazadb_bot.py 查人 やまかず
```

### 构建

每个技在 `entries/` 有一个固定编号。文件采用兼容 YAML 1.2 的 JSON 写法，使用 Node.js 24 即可构建，无需安装依赖。新条目设为 pending。已有条目的更新建议在独立分支编辑，经维护者审阅后合并。GitHub 的纠错 Issue 模板位于 `.github/ISSUE_TEMPLATE/`。

```sh
node tools/build.mjs
# 维护者确认某一条后，在本地批准并重新生成两个页面
node tools/build.mjs approve w0001
```

视频对象的可选 published 指视频投稿日期。条目的 updated 指本档案最近一次编辑或通过审核的日期，手动修订时一并更新。作成日期仅在来源明确说明时填写 creation，包含 date、source 和 evidence（日期、已列出的来源网址、支持这项判断的说明）。本家待考可在 note 中写明。未知读音或译名留空。

## 旧库核对

本次读取 [Wotagei-bot 的 SQLite 快照](https://github.com/jameslyu916-source/Wotagei-bot/blob/main/wotagei.db)，Git blob 为 `1e74f70e5630b8838f4de66eb7f5fd51453a0709`。可在项目根目录运行 `node tools/audit.mjs <旧库路径>` 重新生成 legacy-audit.json。脚本只读数据库，按标题或灰机模板的原名提供跨来源候选。名称的大小写与全半角统一仅用于检索。报告中的署名保留旧库写法，模板名、复合字段以及同名记录均需复核。

灰机的「作成者」与タイムズ的 creator 对应档案的 creators。「本家」单独保留，有些填的是打师模板或“同上”。灰机「时间」、辞典 pub_date / upd_date 和抓取脚本 updated_at 均不自动填入档案日期。
