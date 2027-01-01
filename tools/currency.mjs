// This project has one currency, the credits earned by playing. The filter that keeps everything else out of the converted windows is
// not published for now (README.md, "Credits only"). Without it the windows are not built at all, rather than built unfiltered.
const filter = await import('./local/credits-only.mjs').catch((e) => {
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  console.error('tools/local/credits-only.mjs is missing, so the windows cannot be built. See README.md, "Credits only".'); process.exit(1);
});
export const { repaint, trim, words } = filter;
