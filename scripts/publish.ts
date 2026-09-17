import path from 'node:path';
import { buildProject } from './build';
import { __DEV__, green, log, projects, yellow } from './utils';

const pkgs = projects.filter((e) => e.root === 'packages');
const should_skip = async (pkg: (typeof pkgs)[0]) => {
  // get package name and version
  // NOTE: version from pkgJson, not lockJson — the lockfile may be stale
  const { name, version } = pkg.pkgJson;

  // fetch published version
  const view = (await (
    await fetch(`https://registry.npmjs.org/${name}`, {
      headers: { Accept: 'application/vnd.npm.install-v1+json' },
    })
  ).json()) as Record<string, any>;
  const publishedVersion =
    view.error === 'Not found' ? 'none' : view['dist-tags'].latest;

  // skip logic
  if (!publishedVersion)
    throw new Error(`Failed to fetch published version for ${name}`);
  if (publishedVersion === version) {
    log(yellow('Skipping ') + `${name} (${publishedVersion} == ${version})`);
    return true;
  }
  log(green('Publishing ') + `${name} (${publishedVersion} -> ${version})`);
};

for (const pkg of pkgs) {
  // guard: workspace: ranges (`^`/`~`/`*`) are rewritten at publish time from
  // bun.lock's recorded versions, not from package.json. A stale lockfile ships
  // wrong ranges — fail loudly instead.
  if (pkg.lockJson.version !== pkg.pkgJson.version)
    throw Error(
      `${pkg.name}: package.json version ${pkg.pkgJson.version} != bun.lock ${pkg.lockJson.version} — run \`bun install\` and commit bun.lock before publishing`,
    );
  if (await should_skip(pkg)) continue;
  await buildProject(pkg, true);

  if (__DEV__) {
    // pack
    const packpath = (
      await Bun.$`bun pm pack --cwd=${pkg.path} --destination=dist --quiet`.text()
    ).trim();
    const unpackpath = path.dirname(packpath);
    await Bun.$`mkdir -p ${unpackpath}`;
    await Bun.$`tar -xzf ${packpath} -C ${unpackpath}`;
  } else {
    // publish
    await Bun.$`FORCE_COLOR=1 bun publish --cwd=${pkg.path} --access public`;
  }
}
