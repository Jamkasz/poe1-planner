import pkgJson from '../../package.json';

type PackageInfo = { repository?: string | { url?: string } };

const pkg = pkgJson as unknown as PackageInfo;
const rawRepository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
const sourceUrl = rawRepository ? rawRepository.replace(/\.git$/, '') : null;

export default function Footer() {
  return (
    <footer>
      Game data from the{' '}
      <a href="https://pillarsofeternity.fandom.com" target="_blank" rel="noreferrer">
        Pillars of Eternity Wiki
      </a>
      , licensed CC BY-SA. Not affiliated with or endorsed by Obsidian Entertainment.{' '}
      {sourceUrl !== null && (
        <a href={sourceUrl} target="_blank" rel="noreferrer">
          Source
        </a>
      )}
    </footer>
  );
}
