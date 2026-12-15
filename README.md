# rwmod-pattern-library

[RWMod Toolkit](https://github.com/RWMod-Toolkit/rwmod-toolkit) 的进阶配方库，收录 56 个《铁锈战争》模组示例。每项配方把入口单位、相关配置、依赖和运行场景放在一起，方便作者和 Agent 从一个可检验的机制开始改写。单个属性的分区和取值请查[基础知识库](https://github.com/RWMod-Toolkit/rwmod-knowledge-base)。

## 以经验随机技能为例

1. 在 [catalog.json](catalog.json) 的 `recipes` 中按 `id`、`tags` 或 `title` 找到 `experience-random-skill`。`entryUnits` 标明入口单位，`requires` 列出外部资源和场景能力。
2. 从[入口单位](recipes/experience-random-skill/mod/units/experience_core.ini)跟随 `copyFrom` 打开[经验模板](recipes/experience-random-skill/mod/components/experience.template)，核对分组、抽取条件和记忆值。
3. 阅读[配套场景](recipes/experience-random-skill/tests/simulator/experience-random-skill.rwsim.json)中的固定种子、前置操作和断言。移植配方时同时复核资源、引用名和依赖。建议在独立副本中试改。

在工具包根目录可静态查看已经安装的配方。

```powershell
$recipe = ".\knowledge\extensions\rwmod-pattern-library\recipes\experience-random-skill"
node .\rwmod.mjs project summary --project $recipe --json
node .\rwmod.mjs project effective --project $recipe --path units/experience_core.ini --json
```

## 随工具包使用

[工具包 Agent 包](https://github.com/RWMod-Toolkit/rwmod-toolkit/releases)已附带配方。自行安装时，将本仓库放到以下位置。

```text
<rwmod-toolkit>/knowledge/extensions/
```

通过 `knowledge/extensions/rwmod-pattern-library/catalog.json` 查找配方。安装后不会自动把配方写进模组。预构建包只包含运行所需的 catalog、CodeGraph 配置和 recipe，不包含来源模组、调查计划、日志、`.rwmod` 历史或本机数据库。

## 本地构建输入

本仓库随工具包分发，不单独发布下载包。

维护者在仓库根目录运行 `npm run release` 生成下列产物。

- `release/rwmod-pattern-library-<版本>-source.zip`：可审计源码与发布脚本。
- `release/rwmod-pattern-library-<版本>-prebuilt.zip`：可直接安装到 `knowledge/extensions` 的运行包。
- `release/SHA256SUMS.txt` 与 `release/release.json`：记录 artifact role、archiveRoot、catalog 入口、提交、dirty、能力和 SHA-256。

两个压缩包都带 `PACKAGE-README.md`。发布脚本会核对 catalog 中所有 recipe 文件和场景存在，并拒绝本机绝对路径进入包内。移植和分发时请核对 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
