import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, opendir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const metadata = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const releaseRoot = join(root, "release");
const tempRoot = await mkdtemp(join(tmpdir(), "rwmod-pattern-library-release-"));
const prefix = `rwmod-pattern-library-${metadata.version}`;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    env: { ...process.env, ...options.env },
    encoding: options.encoding ?? "utf8",
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} 失败：${result.stderr || result.stdout}`);
  return result.stdout;
}

function createZip(artifact, parent, entry) {
  if (process.platform === "win32") run("tar", ["-a", "-cf", artifact, "-C", parent, entry]);
  else run("zip", ["-q", "-r", artifact, entry], { cwd: parent });
}

function extractZip(artifact, destination) {
  if (process.platform === "win32") run("tar", ["-xf", artifact, "-C", destination]);
  else run("unzip", ["-q", artifact, "-d", destination]);
}

async function filesUnder(directory) {
  if (!existsSync(directory)) return [];
  const result = [];
  const handle = await opendir(directory);
  for await (const entry of handle) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await filesUnder(path));
    else if (entry.isFile()) result.push(path);
  }
  return result;
}

async function copyTracked(destination, sourceMode) {
  const output = run("git", ["-c", "core.quotepath=false", "ls-files", "-z"], { encoding: "buffer" })
    .toString("utf8").split("\0").filter(Boolean);
  const runtime = (path) => path === "LICENSE" || path === "README.md" || path === "catalog.json"
    || path === "codegraph.json" || path.startsWith("recipes/");
  const source = (path) => runtime(path) || path === "package.json" || path.startsWith("scripts/")
    || path === ".editorconfig" || path === ".gitattributes" || path === ".gitignore";
  for (const path of output.filter(sourceMode === "source" ? source : runtime)) {
    const destinationPath = join(destination, path);
    await mkdir(dirname(destinationPath), { recursive: true });
    await copyFile(join(root, path), destinationPath);
  }
}

function packageDescription(kind) {
  if (kind === "prebuilt") {
    return `# rwmod-pattern-library ${metadata.version} 预构建包

此目录就是可运行的 RWMod 扩展。将压缩包内的 'rwmod-pattern-library/' 目录直接解压到：

\`.../rwmod-toolkit/knowledge/extensions/\`

即可被工具包发现。包内只包含 catalog、CodeGraph 配置和已验证的原创 recipe，不包含来源模组、调查计划、仿真日志或本机索引数据库。

使用工具包重新扫描后，可按 'catalog.json' 的 'files/scenario' 路径读取配方。`.trimStart();
  }
  return `# rwmod-pattern-library ${metadata.version} 源码包

这是模式库的可审计源码包，包含 recipe、catalog、CodeGraph 配置和发布脚本。运行 'npm run release' 可重新生成源码包与预构建包。

预构建包的安装位置是 '.../rwmod-toolkit/knowledge/extensions/'。发布包不会携带来源模组、计划账本、日志、.rwmod 历史或本机绝对路径。`.trimStart();
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function rejectMachinePaths(directory) {
  const candidates = [root, dirname(root), homedir(), process.env.USERPROFILE]
    .filter((value) => typeof value === "string" && value.length > 3);
  for (const path of await filesUnder(directory)) {
    const text = (await readFile(path)).toString("latin1").toLocaleLowerCase("en");
    for (const candidate of candidates) {
      if (text.includes(candidate.toLocaleLowerCase("en"))
        || text.includes(candidate.replaceAll("\\", "/").toLocaleLowerCase("en"))) {
        throw new Error(`发布包包含本机路径：${relative(directory, path)}`);
      }
    }
  }
}

async function makeArtifact(kind) {
  const stageRoot = join(tempRoot, `${kind}/rwmod-pattern-library`);
  await mkdir(stageRoot, { recursive: true });
  await copyTracked(stageRoot, kind);
  await writeFile(join(stageRoot, "PACKAGE-README.md"), `${packageDescription(kind)}\n`, "utf8");
  await rejectMachinePaths(stageRoot);
  const artifact = join(releaseRoot, `${prefix}-${kind}.zip`);
  await rm(artifact, { force: true });
  createZip(artifact, join(tempRoot, kind), "rwmod-pattern-library");
  const extracted = join(tempRoot, `check-${kind}`);
  await mkdir(extracted, { recursive: true });
  extractZip(artifact, extracted);
  const catalog = JSON.parse(await readFile(join(extracted, "rwmod-pattern-library", "catalog.json"), "utf8"));
  for (const recipe of catalog.recipes) {
    for (const path of [...recipe.files, recipe.scenario]) {
      if (!existsSync(join(extracted, "rwmod-pattern-library", path))) throw new Error(`包缺少 ${path}`);
    }
  }
  const bytes = await readFile(artifact);
  return {
    role: kind === "source" ? "source-audit" : "install-ready",
    artifact: basename(artifact),
    mediaType: "application/zip",
    bytes: bytes.length,
    sha256: sha256(bytes),
    recipes: catalog.recipes.length,
  };
}

try {
  await mkdir(releaseRoot, { recursive: true });
  const artifacts = [await makeArtifact("source"), await makeArtifact("prebuilt")];
  const commit = String(run("git", ["rev-parse", "HEAD"])).trim();
  const dirty = String(run("git", ["status", "--porcelain=v1"])).trim().length > 0;
  const manifest = {
    schemaVersion: "1.0.0",
    name: metadata.name,
    version: metadata.version,
    archiveRoot: "rwmod-pattern-library",
    entrypoints: { catalog: "catalog.json" },
    commit,
    dirty,
    capabilities: ["rwmod-recipes", "catalog", "offline-data"],
    artifacts,
    install: "解压 rwmod-pattern-library-*-prebuilt.zip 到 rwmod-toolkit/knowledge/extensions/",
  };
  await writeFile(join(releaseRoot, "release.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await writeFile(join(releaseRoot, "SHA256SUMS.txt"), `${artifacts.map((item) => `${item.sha256}  ${item.artifact}`).join("\n")}\n`, "ascii");
  process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
} finally {
  await rm(tempRoot, { recursive: true, force: true, maxRetries: 3 });
}
