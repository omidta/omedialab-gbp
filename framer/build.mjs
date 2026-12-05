// Builds each Review Spotlight entry into one self-contained file for a Framer code file.
// react, react/jsx-runtime and framer stay external: Framer supplies them at run time.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));

const ENTRIES = [
  { name: 'ReviewSpotlightFree', title: 'Review Spotlight Free' },
  { name: 'ReviewSpotlightPro', title: 'Review Spotlight Pro' },
];

// Framer reads these from the comment directly above the default export.
const ANNOTATIONS = ['@framerSupportedLayoutWidth any-prefer-fixed', '@framerSupportedLayoutHeight auto'];

mkdirSync(join(here, 'dist'), { recursive: true });

for (const { name, title } of ENTRIES) {
  const result = await build({
    entryPoints: [join(here, 'src', `${name}.tsx`)],
    bundle: true,
    format: 'esm',
    jsx: 'automatic',
    target: 'es2022',
    external: ['react', 'react/jsx-runtime', 'framer'],
    minify: false,
    treeShaking: true,
    legalComments: 'none',
    write: false,
    logLevel: 'silent',
  });
  const code = toFramerDefaultExport(result.outputFiles[0].text, name);
  const header = `// ${title} ${version}, for Google reviews. Built from O'Media Lab's source; edit the source, not this file.\n`;
  writeFileSync(join(here, 'dist', `${name}.tsx`), header + code);
}

/** Turns `function X(` … `export { X as default }` into an annotated `export default function X(`. */
function toFramerDefaultExport(code, name) {
  const decl = `function ${name}(`;
  const exportLine = new RegExp(`\\nexport \\{\\s*${name} as default\\s*\\};?\\s*$`);
  if (!code.includes(decl) || !exportLine.test(code)) {
    throw new Error(`${name}: unexpected esbuild output shape`);
  }
  const doc = `/**\n${ANNOTATIONS.map((a) => ` * ${a}`).join('\n')}\n */\n`;
  return code.replace(exportLine, '\n').replace(decl, `${doc}export default ${decl}`);
}
